"""The language model's self-play loop (roadmap 5, step 8): play, label, train, arena, promote, repeat.

Each cycle:

1. **Play.** The champion language model plays seeded heads-up hands against itself, the Grandmaster network
   (league-v2) and the rule bots, many tables at once, its moves answered in batches on the GPU. Every hand is saved
   (hands.jsonl): the seed, who sat where, and each move, with the model's answer.
2. **Label.** For each of the model's decisions, poker_ml.llm_values works out the other player's range from their
   moves, the win chance against it, how often they fold to a bet, and what every legal move is worth when played
   out many times. The training answer is the best move, but only when it is clearly better than the model's own
   (by at least two standard errors and MIN_GAIN chips); otherwise the model's own move stays. Its reason comes
   from those numbers and its table talk from the usual lines.
3. **Train.** ml/llm/train_cycle.py trains a LoRA on the labels, with the explanation, coach and chat examples of
   the newest data version mixed in so those jobs are not forgotten, optionally followed by reward training (GRPO)
   whose reward is the value of the move it picks. The result is merged into a full 16-bit candidate.
4. **Arena.** The candidate plays the champion head-to-head, and both play each reference opponent, on the same
   deals from both seats (duplicate deals, so the cards even out). It is promoted only if it answers legally almost
   always, beats the champion head-to-head on average, and is not clearly worse than the champion against any
   reference opponent.
5. A promoted candidate joins the hall of fame (hall.json) and is the next cycle's champion.

Everything is written under --work (on the GPU machine): models/<name>/ (merged weights), cycles/<n>/ (hands,
labels, training and arena records) and hall.json. The summaries are small and are copied into the repository's
ml/runs/; the hands and weights stay on that machine. Nothing is uploaded, committed or pushed.

    python ml/llm/loop.py --work ~/poker-llm/loop --start ~/poker-llm/scratch/poker-lfm3-v2 --cycles 3
"""

from __future__ import annotations

import argparse
import json
import multiprocessing
import os
import shutil
import subprocess
import sys
import time
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

ML = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML))

from poker_ml import engine  # noqa: E402
from poker_ml.bots import BOTS, as_policy  # noqa: E402
from poker_ml.llm_prompt import (  # noqa: E402
    SYSTEM_PROMPT, TALK_PREFIX, describe_seat, fallback_action, history_line, move_words, parse_move, talk_line, talk_move,
)
from poker_ml.llm_values import (  # noqa: E402
    Net, apply_and_deal, equity, fold_equity, made_hand, move_values, opponent_range, reason,
)
from poker_ml.observation import encode_observation, legal_action_mask  # noqa: E402

NETWORK = ML / "models" / "league-v2.json"
PLAY_SEED = 300_000_000    # apart from the data (190M), the gate (195M) and everything older
ARENA_SEED = 400_000_000   # the arena's deals, the same every cycle so results compare
REFERENCES = ("league-v2", "champion", "probability")  # what the arena measures against besides the champion
PLAY_OPPONENTS = ("self", "league-v2", "champion", "probability", "aggressive", "conservative")
MOVE_TOKENS = 8            # the move's line; the reason is not needed to play
MIN_GAIN = 0.25            # chips: a better move must gain at least this much to replace the model's own
LEGAL_SHARE = 0.99


def code_version() -> dict:
    """The git commit the run uses, and whether files were changed but not committed (then the commit alone
    does not describe the code)."""
    def git(*args):
        result = subprocess.run(["git", *args], cwd=ML.parent, capture_output=True, text=True)
        return result.stdout.strip() if result.returncode == 0 else None
    status = git("status", "--porcelain")
    return {"commit": git("rev-parse", "HEAD"), "uncommittedChanges": bool(status) if status is not None else None}


def checked_code_version(allow_uncommitted: bool) -> dict:
    """The code version for a run's record. An official run must come from a git checkout with nothing left
    uncommitted, so its commit describes its code exactly; --allow-uncommitted lets an experiment run anyway and
    says so in the record."""
    version = code_version()
    problem = ("not a git checkout, so the code version cannot be recorded" if version["commit"] is None else
               "files are changed but not committed, so the commit does not describe the code"
               if version["uncommittedChanges"] else None)
    if problem and not allow_uncommitted:
        raise SystemExit(f"Refusing to start: {problem}. Commit (or check out a clean copy) first, "
                         "or pass --allow-uncommitted for an experiment.")
    version["allowedUncommitted"] = bool(problem)
    return version


def add_code_option(parser):
    parser.add_argument("--allow-uncommitted", action="store_true",
                        help="run although the code is not a clean git checkout (recorded in the run's files)")


# --- Agents --------------------------------------------------------------------------------------------------


class LlmAgent:
    """A language model from a merged 16-bit folder, answering many questions per batch on the GPU.

    Plain transformers, not Unsloth's inference mode: on the RTX 4070 Ti it answered 50 moves a second at batch 64,
    Unsloth's compiled path 19 (it recompiles for every new padded length). Left padding is safe for this model:
    batch_check() compares batched answers with one-at-a-time answers, and the loop records the result."""

    def __init__(self, path: Path | str, batch: int = 64):
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer

        self.tok = AutoTokenizer.from_pretrained(str(path), trust_remote_code=True)
        self.tok.padding_side = "left"
        if self.tok.pad_token is None:
            self.tok.pad_token = self.tok.eos_token
        self.model = AutoModelForCausalLM.from_pretrained(str(path), dtype=torch.bfloat16, trust_remote_code=True).cuda().eval()
        self.batch, self.torch = batch, torch

    def chat(self, conversations: list[list[dict]], max_new_tokens: int) -> list[str]:
        texts = [self.tok.apply_chat_template(c, add_generation_prompt=True, tokenize=False, enable_thinking=False)
                 for c in conversations]
        answers = []
        for start in range(0, len(texts), self.batch):
            inputs = self.tok(texts[start:start + self.batch], return_tensors="pt", padding=True,
                              add_special_tokens=False).to("cuda")
            with self.torch.no_grad():
                out = self.model.generate(**inputs, max_new_tokens=max_new_tokens, do_sample=False,
                                          pad_token_id=self.tok.pad_token_id)
            answers += self.tok.batch_decode(out[:, inputs["input_ids"].shape[1]:], skip_special_tokens=True)
        return [answer.strip() for answer in answers]

    def moves(self, prompts: list[str]) -> list[str]:
        return self.chat([[{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": p}] for p in prompts],
                         MOVE_TOKENS)

    def batch_check(self, prompts: list[str]) -> dict:
        """Do batched answers equal one-at-a-time answers? Padding must not change a move."""
        batched = self.moves(prompts)
        size, self.batch = self.batch, 1
        single = self.moves(prompts)
        self.batch = size
        first = lambda text: text.split("\n")[0].strip().lower()
        return {"checked": len(prompts), "same": sum(first(a) == first(b) for a, b in zip(batched, single))}

    def close(self):
        del self.model
        self.torch.cuda.empty_cache()


def network_agent(net: Net):
    """The Grandmaster as the game plays it: its most likely move."""
    def choose(state, seat, mask, random):
        shares = net.probabilities(np.asarray([encode_observation(state, seat)]), np.asarray([mask]))[0]
        return int(np.argmax(shares))
    return choose


def rule_agents(net: Net) -> dict:
    agents = {name: as_policy(BOTS[name]) for name in ("champion", "probability", "aggressive", "conservative")}
    agents["league-v2"] = network_agent(net)
    return agents


# --- Playing ---------------------------------------------------------------------------------------------------


@dataclass
class Table:
    seed: int
    names: tuple
    state: dict
    history: list = field(default_factory=list)
    moves: list = field(default_factory=list)
    randoms: dict = field(default_factory=dict)

    @property
    def done(self) -> bool:
        return self.state["street"] == "showdown"

    def record(self) -> dict:
        payouts = engine.settle_hand(self.state)
        net = [p["stack"] + payouts[i] - engine.DEFAULT_STACK for i, p in enumerate(self.state["players"])]
        return {"seed": self.seed, "agents": list(self.names), "moves": self.moves, "net": net}


def _apply(table: Table, seat: int, action: dict, entry: dict):
    table.history.append(history_line(table.state, seat, action))
    table.moves.append({"seat": seat, "action": action, **entry})
    table.state = apply_and_deal(table.state, action)


def _advance(table: Table, agents: dict, llms: dict):
    """Plays the non-language-model seats until a language model must answer or the hand is over."""
    while not table.done:
        if engine.is_betting_round_complete(table.state):
            table.state = engine.deal_next_street(table.state)
            continue
        seat = table.state["currentPlayer"]
        name = table.names[seat]
        if name in llms:
            return
        index = agents[name](table.state, seat, legal_action_mask(table.state, seat), table.randoms[seat])
        wanted = {0: ("fold",), 1: ("check", "call"), 2: ("raise",)}[index]
        action = next(a for a in engine.legal_actions(table.state, seat) if a["type"] in wanted)
        _apply(table, seat, action, {"by": name})


def play(pairings: list[tuple[int, tuple]], agents: dict, llms: dict) -> list[dict]:
    """Plays every (seed, (seat-0 name, seat-1 name)) hand at once; language models answer in batches."""
    tables = []
    for seed, names in pairings:
        randoms = {seat: engine.mulberry32(engine.hash_seed(seed, f"seat-{seat}")) for seat in (0, 1)}
        tables.append(Table(seed, tuple(names), engine.create_multiway_game(seed, 2), randoms=randoms))
    while True:
        waiting = defaultdict(list)
        for table in tables:
            _advance(table, agents, llms)
            if not table.done:
                waiting[table.names[table.state["currentPlayer"]]].append(table)
        if not waiting:
            break
        for name, group in waiting.items():
            prompts = [describe_seat(t.state, t.state["currentPlayer"], t.history) for t in group]
            for table, answer in zip(group, llms[name].moves(prompts)):
                seat = table.state["currentPlayer"]
                legal = engine.legal_actions(table.state, seat)
                parsed = parse_move(answer, legal)
                _apply(table, seat, parsed or fallback_action(legal), {"by": name, "answer": answer, "legal": parsed is not None})
    return [table.record() for table in tables]


def replay(record: dict):
    """Each move of a saved hand with what its seat saw: (state before, seat, history, the other player's moves
    as (state, action) pairs, the saved move)."""
    state, history, moves_by_seat = engine.create_multiway_game(record["seed"], 2), [], {0: [], 1: []}
    for move in record["moves"]:
        while engine.is_betting_round_complete(state):
            state = engine.deal_next_street(state)
        seat = move["seat"]
        yield state, seat, list(history), list(moves_by_seat[1 - seat]), move
        moves_by_seat[seat].append((state, move["action"]))
        history.append(history_line(state, seat, move["action"]))
        state = apply_and_deal(state, move["action"])


# --- Labeling --------------------------------------------------------------------------------------------------

_NET: Net | None = None


def _net() -> Net:
    global _NET
    if _NET is None:
        _NET = Net(NETWORK)
    return _NET


def label_hand(job: dict) -> list[dict]:
    """Training examples for the learners' decisions in one saved hand (run in worker processes)."""
    record, learners, samples = job["record"], set(job["learners"]), job["samples"]
    net, examples = _net(), []
    for index, (state, seat, history, other_moves, move) in enumerate(replay(record)):
        if move["by"] not in learners:
            continue
        pick = record["seed"] * 31 + index
        hand_range = opponent_range(state, seat, other_moves, net)
        win = equity(state, seat, hand_range, 300, np.random.default_rng(pick))
        folds = fold_equity(state, seat, hand_range, net)
        # Two views of how the hand goes on: the other player continues like league-v2, or like the Champion rule
        # bot. Cycle 0 labelled with league-v2 alone, and its model lost clearly to the rule bots: the better move
        # must now be clearly better in both views, and the values the reward uses are their average.
        # The second run added the Calculator as a third view: with two, the model still lost chips to the rule bots
        # (it folded and bet more against them), so a change must now hold against all three styles. Folding when
        # checking is free is never a target: it only appeared from play-out noise.
        # Run 4: in each view the other player's range is also read from their moves as that style would have made
        # them (run 3 read every opponent's moves like league-v2, and still lost to the Calculator, which raises
        # only strong hands).
        views = [move_values(state, seat, hand_range if bot is None else opponent_range(state, seat, other_moves, net, bot),
                             net, samples, pick, opponent=bot)
                 for bot in (None, BOTS["champion"], BOTS["probability"])]
        legal = engine.legal_actions(state, seat)
        kinds = [k for k in views[0].mean if not (k == "fold" and any(a["type"] == "check" for a in legal))]
        mean = {kind: sum(view.mean[kind] for view in views) / len(views) for kind in views[0].mean}
        own = move["action"]["type"] if move.get("legal", True) else None
        best = max(kinds, key=mean.get)
        target, gain, error = best, 0.0, 0.0
        if own is not None and own != best:
            gains = [view.gain(best, own) for view in views]
            gain, error = min(g for g, _ in gains), max(e for _, e in gains)
            if not all(g > max(2 * e, MIN_GAIN) for g, e in gains):
                target = own
        elif own == best:
            target = own
        action = next(a for a in legal if a["type"] == target)
        words = move_words(action, state)
        to_call = max(0, state["currentBet"] - state["players"][seat]["streetCommitted"])
        answer = (f"{words[0].upper()}{words[1:]}\n"
                  f"{reason(words.split(' ')[0], made_hand(state, seat), win, state['pot'], to_call, folds, target == best)}\n"
                  f"{TALK_PREFIX}{talk_line(talk_move(action, state), pick)}")
        examples.append({
            "messages": [{"role": "system", "content": SYSTEM_PROMPT},
                         {"role": "user", "content": describe_seat(state, seat, history)},
                         {"role": "assistant", "content": answer}],
            "values": {kind: round(value, 4) for kind, value in mean.items()},
            "own": own, "target": target, "changed": own is not None and target != own,
            "gain": round(gain, 4), "error": round(error, 4), "equity": round(win, 4),
            "folds": None if folds is None else round(folds, 4),
            "regret": round(mean[best] - mean.get(own, min(mean.values())), 4),
        })
    return examples


def label(records: list[dict], learners: list[str], samples: int, workers: int) -> list[dict]:
    jobs = [{"record": record, "learners": learners, "samples": samples} for record in records]
    with multiprocessing.get_context("spawn").Pool(workers) as pool:
        return [example for examples in pool.imap(label_hand, jobs, chunksize=8) for example in examples]


def label_summary(examples: list[dict]) -> dict:
    if not examples:
        return {"decisions": 0}
    return {
        "decisions": len(examples),
        "changed": sum(e["changed"] for e in examples),
        "illegalOwn": sum(e["own"] is None for e in examples),
        "meanRegret": round(float(np.mean([e["regret"] for e in examples])), 4),
        "targets": {kind: sum(e["target"] == kind for e in examples) for kind in ("fold", "check", "call", "raise")},
        "reasonsByValues": sum("Played out many times" in e["messages"][2]["content"] for e in examples),
    }


# --- Arena -----------------------------------------------------------------------------------------------------


def duplicate(hero: str, villain: str, deals: int, seed: int) -> list[tuple[int, tuple]]:
    return [pairing for s in range(seed, seed + deals) for pairing in ((s, (hero, villain)), (s, (villain, hero)))]


def per_deal(records: list[dict], hero: str) -> np.ndarray:
    """The hero's average chips per hand for each deal, over its two seats."""
    totals = defaultdict(list)
    for record in records:
        totals[record["seed"]].append(sum(net for net, name in zip(record["net"], record["agents"]) if name == hero))
    return np.asarray([np.mean(values) for _, values in sorted(totals.items())])


def interval(values: np.ndarray, z: float = 1.96) -> list[float]:
    """Mean with a normal-approximation range: 95% by default, 90% with z=1.645."""
    mean = float(values.mean())
    half = float(z * values.std(ddof=1) / np.sqrt(len(values))) if len(values) > 1 else 0.0
    return [round(mean, 4), round(mean - half, 4), round(mean + half, 4)]


def legal_share(records: list[dict], name: str) -> tuple[int, int]:
    moves = [m for r in records for m in r["moves"] if m["by"] == name and "legal" in m]
    return sum(m["legal"] for m in moves), len(moves)


def arena(candidate: str, champion: str, deals: int, agents: dict, llms: dict, cache: dict, seed: int = ARENA_SEED) -> dict:
    """Candidate against champion, and both against each reference, on the same deals. `cache` holds the
    champion's results against the references from earlier cycles (the same deals, played the same way)."""
    report = {"deals": deals, "seed": seed}
    head = play(duplicate(candidate, champion, deals, seed), agents, llms)
    report["headToHead"] = interval(per_deal(head, candidate))
    legal, total = legal_share(head, candidate)
    report["references"] = {}
    gains = [per_deal(head, candidate)]
    for reference in REFERENCES:
        mine = play(duplicate(candidate, reference, deals, seed), agents, llms)
        key = f"{champion}:{reference}:{deals}" + ("" if seed == ARENA_SEED else f":{seed}")
        if key not in cache:
            cache[key] = per_deal(play(duplicate(champion, reference, deals, seed), agents, llms), champion).tolist()
        theirs = np.asarray(cache[key])
        ours = per_deal(mine, candidate)
        gains.append(ours - theirs)
        good, count = legal_share(mine, candidate)
        legal, total = legal + good, total + count
        report["references"][reference] = {"candidate": interval(ours), "champion": interval(theirs),
                                           "difference": interval(ours - theirs)}
    report["legal"] = [legal, total]
    # One number for "better": the head-to-head result and the three differences against the references, deal by
    # deal, side by side. Its 90% range must lie above zero, so twenty lucky deals no longer promote a model.
    report["pooledGain"] = pooled = interval(np.concatenate(gains), z=1.645)
    checks = [{"rule": f"at least {LEGAL_SHARE:.0%} legal answers ({legal}/{total})", "passed": total > 0 and legal / total >= LEGAL_SHARE},
              {"rule": f"beats the champion head-to-head on average ({report['headToHead'][0]:+.3f} chips per hand)",
               "passed": report["headToHead"][0] > 0},
              {"rule": f"better overall: head-to-head and against the references together {pooled[0]:+.3f}, 90% range {pooled[1]:+.3f} to {pooled[2]:+.3f}, above zero",
               "passed": pooled[1] > 0}]
    for reference, result in report["references"].items():
        low, high = result["difference"][1], result["difference"][2]
        checks.append({"rule": f"not clearly worse than the champion against {reference} ({result['difference'][0]:+.3f}, 95% range {low:+.3f} to {high:+.3f})",
                       "passed": high >= 0})
    report["checks"], report["promoted"] = checks, all(check["passed"] for check in checks)
    return report


# --- The loop --------------------------------------------------------------------------------------------------


def play_pairings(cycle: int, hands: int, champion: str) -> list[tuple[int, tuple]]:
    seed = PLAY_SEED + cycle * 1_000_000
    pairings = []
    for hand in range(hands):
        opponent = PLAY_OPPONENTS[hand % len(PLAY_OPPONENTS)]
        other = champion if opponent == "self" else opponent
        seats = (champion, other) if (hand // len(PLAY_OPPONENTS)) % 2 == 0 else (other, champion)
        pairings.append((seed + hand, seats))
    return pairings


def write_jsonl(path: Path, rows):
    with path.open("w") as out:
        for row in rows:
            out.write(json.dumps(row) + "\n")


def read_jsonl(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.read_text().splitlines() if line.strip()]


def load_hall(work: Path, start: Path) -> dict:
    path = work / "hall.json"
    if path.exists():
        return json.loads(path.read_text())
    return {"members": [{"name": "lfm3-v2", "path": str(start), "joined": time.strftime("%Y-%m-%d"), "note": "the starting model"}],
            "cache": {}}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--work", type=Path, required=True)
    parser.add_argument("--start", type=Path, required=True, help="merged 16-bit folder of the first champion")
    parser.add_argument("--replay", type=Path, required=True, help="a data folder whose explain, coach and chat examples are mixed in")
    parser.add_argument("--cycles", type=int, default=1)
    parser.add_argument("--hands", type=int, default=4000)
    parser.add_argument("--samples", type=int, default=96, help="play-outs per move value")
    parser.add_argument("--deals", type=int, default=600, help="arena deals per pairing, each played from both seats")
    parser.add_argument("--workers", type=int, default=max(1, (os.cpu_count() or 2) - 2))
    parser.add_argument("--grpo-steps", type=int, default=0,
                        help="reward-training steps after the supervised step; off by default, it made the rule-bot results worse")
    parser.add_argument("--replay-examples", type=int, default=6000)
    parser.add_argument("--label-window", type=int, default=3,
                        help="train on the labels of this many latest cycles, so a cycle that was not promoted still counts")
    add_code_option(parser)
    args = parser.parse_args()
    code = checked_code_version(args.allow_uncommitted)
    work = args.work.expanduser()
    (work / "models").mkdir(parents=True, exist_ok=True)
    hall = load_hall(work, args.start.expanduser())
    net = Net(NETWORK)
    agents = rule_agents(net)
    first = len(list((work / "cycles").glob("*"))) if (work / "cycles").exists() else 0
    for cycle in range(first, first + args.cycles):
        champion = hall["members"][-1]
        folder = work / "cycles" / f"{cycle:02d}"
        folder.mkdir(parents=True, exist_ok=True)
        log = {"cycle": cycle, "champion": champion["name"], "code": code, "started": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
               "settings": {k: v for k, v in vars(args).items() if k not in ("work", "start", "replay")}}
        clock = time.time()
        # 1. Play
        llm = LlmAgent(champion["path"])
        sample = [describe_seat(engine.create_multiway_game(PLAY_SEED - 1 - i, 2), 0, []) for i in range(16)]
        log["batching"] = llm.batch_check(sample)
        records = play(play_pairings(cycle, args.hands, champion["name"]), agents, {champion["name"]: llm})
        write_jsonl(folder / "hands.jsonl", records)
        good, total = legal_share(records, champion["name"])
        log["play"] = {"hands": len(records), "decisions": total, "legal": good, "seconds": round(time.time() - clock)}
        llm.close()
        print("play:", log["play"], flush=True)
        # 2. Label
        clock = time.time()
        examples = label(records, [champion["name"]], args.samples, args.workers)
        write_jsonl(folder / "labels.jsonl", examples)
        log["label"] = {**label_summary(examples), "seconds": round(time.time() - clock)}
        print("label:", log["label"], flush=True)
        # 3. Train
        clock = time.time()
        name = f"lfm3-loop-{cycle:02d}"
        out = work / "models" / name
        # The labels of the latest cycles together: their best moves do not depend on which model played the hand.
        window = sorted(p for p in (work / "cycles").glob("*/labels.jsonl"))[-args.label_window:]
        with (folder / "train-labels.jsonl").open("w") as joined:
            for path in window:
                joined.write(path.read_text())
        log["trainLabels"] = [path.parent.name for path in window]
        command = [sys.executable, str(ML / "llm" / "train_cycle.py"), "--base", champion["path"],
                   "--labels", str(folder / "train-labels.jsonl"), "--replay", str(args.replay),
                   "--replay-examples", str(args.replay_examples), "--out", str(out),
                   "--record", str(folder / "train.json"), "--grpo-steps", str(args.grpo_steps)]
        subprocess.run(command, check=True)
        log["train"] = {**json.loads((folder / "train.json").read_text()), "seconds": round(time.time() - clock)}
        # 4. Arena
        clock = time.time()
        llms = {champion["name"]: LlmAgent(champion["path"]), name: LlmAgent(out)}
        report = arena(name, champion["name"], args.deals, agents, llms, hall.setdefault("cache", {}))
        for model in llms.values():
            model.close()
        report["seconds"] = round(time.time() - clock)
        log["arena"] = report
        (folder / "arena.json").write_text(json.dumps(report, indent=1) + "\n")
        print("arena:", json.dumps(report["checks"], indent=1), flush=True)
        # 5. Promote
        if report["promoted"]:
            hall["members"].append({"name": name, "path": str(out), "joined": time.strftime("%Y-%m-%d"), "cycle": cycle,
                                    "headToHead": report["headToHead"]})
        else:
            shutil.rmtree(out, ignore_errors=True)  # its records stay in the cycle's folder
        log["promoted"] = report["promoted"]
        log["finished"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        (folder / "cycle.json").write_text(json.dumps(log, indent=1) + "\n")
        (work / "hall.json").write_text(json.dumps(hall, indent=1) + "\n")
        print(f"cycle {cycle}: {'promoted ' + name if report['promoted'] else 'kept ' + champion['name']}", flush=True)


if __name__ == "__main__":
    main()
