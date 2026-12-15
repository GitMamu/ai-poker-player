"""Learning curve: how strong does the model get with more training examples?

From the untrained base model (LFM3-1.7B), a fresh LoRA learns the first N move examples of the training data, for
several N (nested: a bigger set contains every smaller one, from one fixed shuffle). Each model is then measured
two ways:

1. **Same move as the teacher** on held-out positions it never trained on (and how often its answer is legal).
2. **Chips per hand** against league-v2 (the teacher), the Champion bot and the Calculator, on duplicate deals that no
   training or earlier test used (seed 420,000,000). The teacher's own chips against the same bots on the same deals
   are the line to reach.

N = 0 is the base model as it is. Settings as v1 (ml/llm/finetune.py): rank 16, effective batch 16, one epoch,
learning rate 2e-4. Finished sizes are skipped, so the script can be run again after a stop:

    python ml/llm/learning_curve.py --work ~/poker-llm/curve --base <LFM3-1.7B folder> --data ml/llm/data/v3
"""

from __future__ import annotations

import argparse
import json
import random
import subprocess
import sys
import time
from pathlib import Path

import numpy as np

ML = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML))

from llm.loop import NETWORK, REFERENCES, LlmAgent, add_code_option, checked_code_version, duplicate, interval, legal_share, per_deal, play, rule_agents  # noqa: E402
from llm.train_cycle import answer_move  # noqa: E402
from poker_ml.llm_values import Net  # noqa: E402

CURVE_SEED = 420_000_000
SIZES = (0, 250, 500, 1000, 2000, 4000, 9595)


def read_jsonl(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.read_text().splitlines() if line.strip()]


def move_rows(path: Path) -> list[dict]:
    return [row for row in read_jsonl(path) if "Legal moves:" in row["messages"][-2]["content"]]


def agreement(prompts: list[str], teacher: list[str], answers: list[str]) -> dict:
    """How often the model's move is legal, and the teacher's move, on held-out positions."""
    picked = [answer_move(answer, prompt) for answer, prompt in zip(answers, prompts)]
    wanted = [answer_move(answer, prompt) for answer, prompt in zip(teacher, prompts)]
    return {"positions": len(prompts), "legal": sum(p is not None for p in picked),
            "sameMove": sum(p is not None and p == w for p, w in zip(picked, wanted))}


def against_bots(name: str, agents: dict, llms: dict, deals: int, seed: int) -> dict:
    """Chips per hand against each reference on duplicate deals, and their average deal by deal."""
    report, rows, legal, total = {}, [], 0, 0
    for reference in REFERENCES:
        records = play(duplicate(name, reference, deals, seed), agents, llms)
        gains = per_deal(records, name)
        rows.append(gains)
        report[reference] = interval(gains)
        if llms:
            good, count = legal_share(records, name)
            legal, total = legal + good, total + count
    report["average"] = interval(np.mean(rows, axis=0))
    if llms:
        report["legal"] = [legal, total]
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--work", type=Path, required=True)
    parser.add_argument("--base", type=Path, required=True)
    parser.add_argument("--data", type=Path, required=True)
    parser.add_argument("--sizes", type=int, nargs="*", default=list(SIZES))
    parser.add_argument("--heldout", type=int, default=600)
    parser.add_argument("--deals", type=int, default=500)
    parser.add_argument("--seed", type=int, default=CURVE_SEED)
    add_code_option(parser)
    args = parser.parse_args()
    code = checked_code_version(args.allow_uncommitted)
    args.work.mkdir(parents=True, exist_ok=True)
    rng = random.Random(3407)
    train = move_rows(args.data / "train.jsonl")
    rng.shuffle(train)
    held = move_rows(args.data / "heldout.jsonl")
    rng.shuffle(held)
    held = held[:args.heldout]
    prompts = [row["messages"][-2]["content"] for row in held]
    teacher = [row["messages"][-1]["content"] for row in held]
    agents = rule_agents(Net(NETWORK))

    summary_path = args.work / "curve.json"
    summary = json.loads(summary_path.read_text()) if summary_path.exists() else {"seed": args.seed, "deals": args.deals}
    if "teacher" not in summary:
        summary["teacher"] = against_bots("league-v2", agents, {}, args.deals, args.seed)
        summary_path.write_text(json.dumps(summary, indent=1) + "\n")
        print("teacher:", summary["teacher"], flush=True)
    points = {p["examples"]: p for p in summary.get("points", [])}

    for size in args.sizes:
        size = min(size, len(train))
        if size in points:
            continue
        folder = args.work / f"{size:05d}"
        folder.mkdir(exist_ok=True)
        point = {"examples": size, "code": code, "started": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
        model = args.base
        if size:
            labels = folder / "labels.jsonl"
            labels.write_text("".join(json.dumps({"messages": row["messages"]}) + "\n" for row in train[:size]))
            model = folder / "model"
            steps = max(1, size // 16)
            subprocess.run([sys.executable, str(ML / "llm" / "train_cycle.py"), "--base", str(args.base),
                            "--labels", str(labels), "--replay", str(args.data), "--replay-examples", "0",
                            "--learning-rate", "2e-4", "--warmup-steps", str(min(20, max(1, steps // 10))),
                            "--out", str(model), "--record", str(folder / "train.json")], check=True)
            point["train"] = json.loads((folder / "train.json").read_text())
        name = f"lfm3-{size}"
        llm = LlmAgent(model)
        point["heldout"] = agreement(prompts, teacher, llm.moves(prompts))
        print(size, "held-out:", point["heldout"], flush=True)
        point["bots"] = against_bots(name, agents, {name: llm}, args.deals, args.seed)
        print(size, "bots:", point["bots"], flush=True)
        llm.close()
        point["finished"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        (folder / "point.json").write_text(json.dumps(point, indent=1) + "\n")
        points[size] = point
        summary["points"] = [points[k] for k in sorted(points)]
        summary_path.write_text(json.dumps(summary, indent=1) + "\n")
    print("curve-done", flush=True)


if __name__ == "__main__":
    main()
