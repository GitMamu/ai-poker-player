"""League training (roadmap 4.3): the champion trains against a league built to find and fix its weaknesses.

The main agent starts as the current champion (the newest member of ml/models/hall-of-fame.json, which must be a
network). Each round has three steps, in order:

1. Find: exploiters start as copies of the main agent and train with PPO only against it, heads-up. Their job is to
   find a weakness.
2. Fix: the exploiters join the league, and the main agent trains against all of it:
   - the rule-based bots,
   - the hall of fame's networks, imitation-v1 (a copy of the Thinker, which is not ported to Python) and three
     style agents (the champion shifted to play tight, loose or bluffer),
   - itself and every exploiter so far, including this round's.
3. Check: every new exploiter plays the main agent from before and after step 2, on fresh mirrored deals. If it
   clearly won before, it found a weakness; if it no longer clearly wins after, the main agent closed it. The main
   agent is also measured against the starting champion (heads-up and at 6 seats), the rule-based champion and the
   style agents.

Every random choice comes from --seed, so a run can be repeated.

    ml/.venv/bin/python ml/train_league.py [--rounds 6] [--seed 1] [--out ml/models/league-v2.json]

Writes the main agent (by default to ml/models/league-v2.json) with every round's results. It ships only through the promotion
gate: npm run network:gate -- ml/models/league-v2.json.
"""

from __future__ import annotations

import argparse
import copy
import json
import multiprocessing
import time
from pathlib import Path

import numpy as np
import torch

from evolve_networks import play_match, player, policy_from_state
from poker_ml.bots import BOTS, as_policy
from poker_ml.league import STYLES, eval_seed, last_train_seed, LEAGUE_EVAL_SEED, train_seed, weakness_closed
from train_selfplay import Trainer, export, load_policy

ROOT = Path(__file__).resolve().parent
MODELS = ROOT / "models"
HALL = MODELS / "hall-of-fame.json"


def hall_members() -> list[dict]:
    return json.loads(HALL.read_text())["members"]


def hall_networks(start: str | None) -> list[str]:
    """The hall of fame's networks up to the starting model, oldest first; the last is the model to start from. By
    default that is the newest member, the champion, as in the promotion gate; it must be a network."""
    members = hall_members()
    if start is not None:
        names = [m["name"] for m in members]
        if start not in names:
            raise SystemExit(f"--start {start} is not in the hall of fame")
        members = members[:names.index(start) + 1]
    if not members or members[-1]["kind"] != "network":
        raise SystemExit("league training must start from a network in the hall of fame")
    return [m["name"] for m in members if m["kind"] == "network"]


# --- Training ----------------------------------------------------------------------------------------------


def train_agent(job: dict) -> dict:
    """Trains the main agent or one exploiter for one round and returns its new state. Runs in its own process."""
    torch.set_num_threads(1)
    torch.manual_seed(job["seed"])
    rng = np.random.default_rng(job["seed"])
    shape = job["shape"]
    policy = policy_from_state(job["policy"], shape)
    trainer = Trainer(policy, lr=job["lr"], entropy=job["entropy"], warmup=job["warmup"])
    if job.get("trainer"):
        # A deep copy, as in evolve_networks: loaded optimizer tensors are updated in place.
        state = copy.deepcopy(job["trainer"])
        trainer.value.load_state_dict(state["value"])
        trainer.policy_opt.load_state_dict(state["policy_opt"])
        trainer.value_opt.load_state_dict(state["value_opt"])
        trainer.iteration = state["iteration"]
    if job.get("critique"):
        path, version, weight = job["critique"]
        observations, masks, targets, _ = load_critique(Path(path), version)
        if targets:
            trainer.set_critique(observations, masks, targets, weight)

    if job["role"] == "exploiter":
        # Only the main agent, heads-up, playing its best move as it does in the app.
        groups = [[("main", player(("net", job["target"]), shape, greedy=True))]]
        weights = np.asarray([1.0])
        league, seat_choices = None, (2,)
    else:
        bots = [(name, as_policy(bot)) for name, bot in BOTS.items()]
        fixed = [(name, player(spec, shape, greedy=False)) for name, spec in job["fixed"]]
        # The league group: the learner itself (train_iteration fills slot 0), then every exploiter so far, this
        # round's included.
        league = [("self", None)] + [(name, player(("net", state), shape, greedy=False)) for name, state in job["exploiters"]]
        groups = [bots, fixed, league]
        weights = np.asarray(job["mix"], dtype=float)
        weights = weights / weights.sum()
        seat_choices = None

    history = []
    for k in range(job["iterations"]):
        first_seed = job["first_seed"] + k * job["hands"]
        if seat_choices is None:
            record = trainer.train_iteration(groups, weights, league, job["hands"], first_seed, rng)
        else:
            record = trainer.train_iteration(groups, weights, league, job["hands"], first_seed, rng, seat_choices)
        history.append(record)
    return {
        "id": job["id"],
        "policy": {k: v.clone() for k, v in policy.state_dict().items()},
        "trainer": {"value": trainer.value.state_dict(), "policy_opt": trainer.policy_opt.state_dict(),
                    "value_opt": trainer.value_opt.state_dict(), "iteration": trainer.iteration},
        "history": history,
    }


# --- The run -----------------------------------------------------------------------------------------------


# The critique's better move as the network's action index: 0 fold, 1 check or call (roadmap 4.5).
CRITIQUE_TARGET = {"fold": 0, "check": 1, "call": 1}


def load_critique(path: Path, observation_version: int) -> tuple[list, list, list, int]:
    """Flagged mistakes from npm run critique:data: the network's view, its legal moves and the better move, and how
    many records had no view to learn from."""
    observations, masks, targets, skipped = [], [], [], 0
    for line in path.read_text().splitlines():
        if not line.strip():
            continue
        record = json.loads(line)
        if "observation" not in record:
            skipped += 1
            continue
        if record.get("observationVersion") != observation_version:
            raise SystemExit(f"{path}: an observation is version {record.get('observationVersion')}, not {observation_version}")
        target = CRITIQUE_TARGET[record["better"]]
        if not record["mask"][target]:
            raise SystemExit(f"{path}: a record's better move is not legal in its position")
        observations.append(record["observation"])
        masks.append([bool(x) for x in record["mask"]])
        targets.append(target)
    return observations, masks, targets, skipped


def check_settings(args, mix, exploiter_lrs, hands_per_round):
    """Refuses settings that would fail later in a worker or quietly give a wrong result."""
    if len(mix) != 3 or min(mix) < 0 or sum(mix) <= 0:
        raise SystemExit("--mix needs three shares, none negative, not all zero")
    if args.rounds < 1 or args.iterations < 1 or args.exploiter_iterations < 1 or args.hands < 1:
        raise SystemExit("--rounds, --iterations, --exploiter-iterations and --hands must be at least 1")
    if not 1 <= len(exploiter_lrs) <= 100:
        raise SystemExit("--exploiter-lrs needs 1 to 100 values (the per-agent random seeds assume at most 100)")
    if args.lr <= 0 or min(exploiter_lrs) <= 0:
        raise SystemExit("learning rates must be above zero")
    if args.deals < 2:
        raise SystemExit("--deals must be at least 2, to give a 95% range")
    if args.warmup >= min(args.iterations, args.exploiter_iterations):
        raise SystemExit("--warmup must be below --iterations and --exploiter-iterations, or a new agent never trains its policy")
    # Training must never reach the measuring deals, or agents would be scored on hands they trained on.
    if last_train_seed(args.rounds, 1 + len(exploiter_lrs), hands_per_round) > LEAGUE_EVAL_SEED:
        raise SystemExit("this run would train on more hands than its seed range holds; lower --rounds, --iterations or --hands")


def range_of(result: dict) -> list[float]:
    return [round(result["mean"], 4), round(result["half"], 4)]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--start", default=None, help="the hall-of-fame network to start from; the champion by default")
    parser.add_argument("--anchors", default="imitation-v1",
                        help="more fixed networks for the pool; imitation-v1 copies the Thinker, which is not ported to Python")
    parser.add_argument("--out", default=str(MODELS / "league-v2.json"), help="must not be a hall-of-fame model")
    parser.add_argument("--rounds", type=int, default=6)
    parser.add_argument("--iterations", type=int, default=12, help="the main agent's PPO iterations per round")
    parser.add_argument("--exploiter-iterations", type=int, default=24, help="each exploiter's PPO iterations")
    parser.add_argument("--hands", type=int, default=4000, help="hands per iteration")
    parser.add_argument("--warmup", type=int, default=3, help="first iterations of a new agent train only its value network")
    parser.add_argument("--deals", type=int, default=2000, help="deals per measuring match")
    parser.add_argument("--lr", type=float, default=1e-4, help="the main agent's learning rate (the champion's own)")
    parser.add_argument("--entropy", type=float, default=0.002, help="the main agent's entropy bonus (the champion's own)")
    parser.add_argument("--exploiter-lrs", default="1e-4,3e-4", help="one exploiter per value, each round")
    parser.add_argument("--exploiter-entropy", type=float, default=0.005)
    parser.add_argument("--mix", default="0.3,0.35,0.35",
                        help="shares of the main agent's opponent seats: rule-based bots, hall of fame and styles, itself and exploiters")
    parser.add_argument("--critique", default=None, help="JSON Lines of flagged mistakes (npm run critique:data) the main agent also learns from")
    parser.add_argument("--critique-weight", type=float, default=0.2, help="how strongly the critique pulls, against the PPO loss")
    parser.add_argument("--workers", type=int, default=0, help="processes; 0 means as many as useful, at most the cores less one")
    parser.add_argument("--seed", type=int, default=1)
    args = parser.parse_args()

    try:
        mix = [float(x) for x in args.mix.split(",") if x.strip()]
        exploiter_lrs = [float(x) for x in args.exploiter_lrs.split(",") if x.strip()]
    except ValueError:
        raise SystemExit("--mix and --exploiter-lrs take numbers separated by commas")
    # A model in the hall of fame is pinned by its SHA-256; writing over it would lose the shipped file.
    if Path(args.out).resolve().parent == MODELS.resolve() and Path(args.out).stem in {m["name"] for m in hall_members()}:
        raise SystemExit(f"{args.out} is in the hall of fame; choose another --out")
    hands_per_round = max(args.iterations, args.exploiter_iterations) * args.hands
    agents_per_round = 1 + len(exploiter_lrs)
    check_settings(args, mix, exploiter_lrs, hands_per_round)

    networks = hall_networks(args.start)
    champion_name = networks[-1]
    start_model, start_info = load_policy(MODELS / f"{champion_name}.json")
    shape = (start_model.net[0].out_features, sum(isinstance(m, torch.nn.Linear) for m in start_model.net) - 1)
    champion = start_model.state_dict()
    fixed = []
    anchors = [name for name in args.anchors.split(",") if name.strip() and name not in networks]
    for name in networks + anchors:
        model, info = load_policy(MODELS / f"{name}.json")
        same_shape = all(a.shape == b.shape for a, b in zip(model.state_dict().values(), champion.values())) \
            and len(model.state_dict()) == len(champion)
        if not same_shape or info["observationVersion"] != start_info["observationVersion"]:
            raise SystemExit(f"{name} has a different layer shape or observation version than {champion_name}")
        fixed.append((name, ("net", model.state_dict())))
    fixed += [(f"{champion_name}-{style}", ("styled", (champion, style))) for style in STYLES]

    critique, critique_count = None, 0
    if args.critique:
        if args.critique_weight <= 0:
            raise SystemExit("--critique-weight must be above zero")
        # Checked here; each round's worker loads the file itself rather than receiving the whole list.
        _, _, targets, skipped = load_critique(Path(args.critique), start_info["observationVersion"])
        critique_count = len(targets)
        critique = (str(Path(args.critique).resolve()), start_info["observationVersion"], args.critique_weight) if targets else None
        print(f"critique: {len(targets)} flagged mistakes from {args.critique}" + (f" ({skipped} without a view)" if skipped else ""), flush=True)

    main_state, main_trainer = champion, None
    exploiters: list[tuple[str, dict]] = []
    workers = args.workers or max(1, min(8, (multiprocessing.cpu_count() or 2) - 1))
    records = []
    start = time.time()

    with multiprocessing.get_context("spawn").Pool(workers) as pool:
        for round_ in range(args.rounds):
            base = {"shape": shape, "warmup": args.warmup, "hands": args.hands}
            agent_seed = args.seed * 1_000_003 + round_ * 101
            # 1. Find: the exploiters train in parallel against the main agent as it is now.
            jobs = [{**base, "id": f"r{round_}-x{k}", "role": "exploiter", "policy": main_state, "trainer": None,
                     "target": main_state, "lr": lr, "entropy": args.exploiter_entropy,
                     "iterations": args.exploiter_iterations,
                     "first_seed": train_seed(round_, 1 + k, agents_per_round, hands_per_round),
                     "seed": agent_seed + 1 + k} for k, lr in enumerate(exploiter_lrs)]
            found = {r["id"]: r for r in pool.map(train_agent, jobs)}
            new = [(job["id"], found[job["id"]]["policy"]) for job in jobs]
            exploiters.extend(new)
            # 2. Fix: the main agent trains against the whole league, this round's exploiters included.
            fixed_up = pool.map(train_agent, [{**base, "id": "main", "role": "main", "policy": main_state, "trainer": main_trainer,
                                    "lr": args.lr, "entropy": args.entropy, "mix": mix, "fixed": fixed,
                                    "exploiters": list(exploiters), "iterations": args.iterations, "critique": critique,
                                    "first_seed": train_seed(round_, 0, agents_per_round, hands_per_round),
                                    "seed": agent_seed}])[0]
            trained = {**found, "main": fixed_up}
            before = main_state
            main_state, main_trainer = fixed_up["policy"], fixed_up["trainer"]

            # 3. Check, on fresh deals.
            seed = eval_seed(round_, args.deals)
            matches = []
            for name, state in new:
                matches.append({"key": ("before", name), "hero": state, "field": [("net", before)]})
                matches.append({"key": ("after", name), "hero": state, "field": [("net", main_state)]})
            matches.append({"key": ("champion-2",), "hero": main_state, "field": [("net", champion)]})
            matches.append({"key": ("champion-6",), "hero": main_state, "field": [("net", champion)] * 5})
            matches.append({"key": ("rule-champion-2",), "hero": main_state, "field": [("bot", "champion")]})
            for style in STYLES:
                matches.append({"key": ("style", style), "hero": main_state, "field": [("styled", (champion, style))]})
            for match in matches:
                match.update(seed=seed, deals=args.deals, shape=shape)
            results = {r["key"]: r for r in pool.map(play_match, matches)}

            record = {
                "round": round_, "measureSeed": seed, "deals": args.deals,
                "exploiters": [{
                    "id": name,
                    "lr": exploiter_lrs[k],
                    "vsMainBefore": range_of(results[("before", name)]),
                    "vsMainAfter": range_of(results[("after", name)]),
                    "weakness": weakness_closed(*(tuple(range_of(results[(when, name)])) for when in ("before", "after"))),
                    "lastIteration": trained[name]["history"][-1],
                } for k, (name, _) in enumerate(new)],
                "main": {
                    "vsChampion2": range_of(results[("champion-2",)]),
                    "vsChampion6": range_of(results[("champion-6",)]),
                    "vsRuleChampion2": range_of(results[("rule-champion-2",)]),
                    "vsStyles2": {style: range_of(results[("style", style)]) for style in STYLES},
                    "lastIteration": trained["main"]["history"][-1],
                },
                "seconds": round(time.time() - start),
            }
            records.append(record)
            print(json.dumps({"round": round_, "exploiters": [(x["id"], x["vsMainBefore"], x["vsMainAfter"], x["weakness"])
                                                                for x in record["exploiters"]],
                              "vsChampion2": record["main"]["vsChampion2"], "vsChampion6": record["main"]["vsChampion6"]}),
                  f"{record['seconds']}s", flush=True)

    info = {
        "observationVersion": start_info["observationVersion"],
        "startedFrom": f"{champion_name}.json",
        "league": {
            "settings": {k: v for k, v in vars(args).items() if k not in ("out", "workers")},
            "critiqueMistakes": critique_count,
            "pool": {"bots": list(BOTS), "hallOfFame": networks, "anchors": anchors, "styles": list(STYLES),
                     "exploiters": [name for name, _ in exploiters]},
            "torch": torch.__version__, "seconds": round(time.time() - start),
            "rounds": records,
        },
    }
    export(policy_from_state(main_state, shape), Path(args.out), info)
    print(f"wrote {args.out}")


if __name__ == "__main__":
    main()
