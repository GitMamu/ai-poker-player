"""A second, independent arena for a candidate that the loop's arena could not separate from the champion.

The loop judges every candidate on the same 400 arena deals. When a candidate keeps landing just short (small gains,
ranges that touch zero), this trains one candidate on the labels of several cycles and judges it **once** on fresh
deals that no earlier decision looked at (seed 410,000,000 by default), with the loop's rules. Deciding on fresh deals
keeps the test honest: retrying on the same deals until one passes would promote luck. With --name of an existing
model (a promoted one) it is judged as it is, without training:

    python ml/llm/confirm.py --work ~/poker-llm/loop --champion ~/poker-llm/scratch/poker-lfm3-v2 \
        --replay ml/llm/data/v3 --name lfm3-loop-02 --deals 1200

    python ml/llm/confirm.py --work ~/poker-llm/loop --champion ~/poker-llm/scratch/poker-lfm3-v2 \
        --replay ml/llm/data/v3 --cycles 00 01 02 03 --deals 1200 --name lfm3-loop-confirm
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import time
from pathlib import Path

ML = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML))

from llm.loop import NETWORK, LlmAgent, arena, add_code_option, checked_code_version, rule_agents  # noqa: E402
from poker_ml.llm_values import Net  # noqa: E402

CONFIRM_SEED = 410_000_000


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--work", type=Path, required=True)
    parser.add_argument("--champion", type=Path, required=True)
    parser.add_argument("--champion-name", default="lfm3-v2")
    parser.add_argument("--replay", type=Path, required=True)
    parser.add_argument("--cycles", nargs="*", default=[], help="cycle folders whose labels are trained on (not needed for an existing model)")
    parser.add_argument("--deals", type=int, default=1200)
    parser.add_argument("--seed", type=int, default=CONFIRM_SEED)
    parser.add_argument("--name", default="lfm3-loop-confirm")
    add_code_option(parser)
    args = parser.parse_args()
    code = checked_code_version(args.allow_uncommitted)
    folder = args.work / "confirm" / args.name
    folder.mkdir(parents=True, exist_ok=True)
    record = {"started": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "code": code, "cycles": args.cycles,
              "deals": args.deals, "seed": args.seed}
    labels = folder / "labels.jsonl"
    out = args.work / "models" / args.name
    if not out.exists():
        with labels.open("w") as joined:
            for cycle in args.cycles:
                joined.write((args.work / "cycles" / cycle / "labels.jsonl").read_text())
        subprocess.run([sys.executable, str(ML / "llm" / "train_cycle.py"), "--base", str(args.champion),
                        "--labels", str(labels), "--replay", str(args.replay), "--replay-examples", "6000",
                        "--out", str(out), "--record", str(folder / "train.json")], check=True)
    if (folder / "train.json").exists():  # absent when an existing model (a promoted one) is confirmed as it is
        record["train"] = json.loads((folder / "train.json").read_text())
    llms = {args.champion_name: LlmAgent(args.champion), args.name: LlmAgent(out)}
    report = arena(args.name, args.champion_name, args.deals, rule_agents(Net(NETWORK)), llms, {}, seed=args.seed)
    for model in llms.values():
        model.close()
    record["arena"] = report
    record["promoted"] = report["promoted"]
    record["finished"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    (folder / "confirm.json").write_text(json.dumps(record, indent=1) + "\n")
    print("confirm:", json.dumps(report["checks"], indent=1), "\npromoted:", report["promoted"], flush=True)


if __name__ == "__main__":
    main()
