"""What shrinking the model to 4 bits costs, on exactly the same positions (open problem 2 of roadmap 5).

The browser gate (llm-gate.html) records every question it asked the 4-bit ONNX model and the answer ("asked" in
each opponent's report). This script asks the full 16-bit model the same questions on the GPU and compares the moves
they pick: how often they agree, and how often each answers with a legal move.

    python ml/llm/compare_precision.py --gate gate-full.json --model ~/poker-llm/scratch/poker-lfm3-v2 --out compare.json
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

ML = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML))

from llm.train_cycle import answer_move  # noqa: E402


def compare(rows: list[dict], answers16: list[str]) -> dict:
    same = legal4 = legal16 = 0
    changes: dict[str, int] = {}
    for row, answer16 in zip(rows, answers16):
        move4, move16 = answer_move(row["answer"], row["prompt"]), answer_move(answer16, row["prompt"])
        legal4 += move4 is not None
        legal16 += move16 is not None
        same += move4 == move16
        if move4 != move16:
            key = f"{move16} -> {move4}"
            changes[key] = changes.get(key, 0) + 1
    count = len(rows)
    return {"positions": count, "sameMove": same, "sameShare": round(same / count, 4) if count else None,
            "legal4bit": legal4, "legal16bit": legal16,
            "changes16to4": dict(sorted(changes.items(), key=lambda item: -item[1]))}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--gate", type=Path, required=True, help="the gate's full JSON, with the asked questions")
    parser.add_argument("--model", required=True, help="merged 16-bit folder of the same model")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    gate = json.loads(args.gate.read_text())
    from llm.loop import LlmAgent

    llm = LlmAgent(args.model)
    result = {"gate": {"date": gate.get("date"), "model": gate.get("model"), "seed": gate.get("seed")}, "byOpponent": {}}
    everything, answers = [], []
    for report in gate["reports"]:
        rows = report["asked"]
        mine = llm.moves([row["prompt"] for row in rows])
        result["byOpponent"][report["opponent"]] = compare(rows, mine)
        everything += rows
        answers += mine
    result["all"] = compare(everything, answers)
    args.out.write_text(json.dumps(result, indent=1) + "\n")
    print(json.dumps(result, indent=1))


if __name__ == "__main__":
    main()
