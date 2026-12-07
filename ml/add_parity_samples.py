"""Adds PyTorch reference scores to a model file (roadmap 3.5): the scores the TypeScript and browser agents
must reproduce. Uses decisions from the shared observation fixtures, so every model is checked on the same inputs.

    ml/.venv/bin/python ml/add_parity_samples.py ml/models/selfplay-v1.json
"""

import json
import sys
from pathlib import Path

import torch

from train_selfplay import load_policy

FIXTURES = Path(__file__).resolve().parent / "fixtures" / "observation-v1.json"

path = Path(sys.argv[1])
model, data = load_policy(path)
cases = json.loads(FIXTURES.read_text())["cases"]
picks = range(0, len(cases), len(cases) // 12)
with torch.no_grad():
    samples = [
        {"observation": cases[i]["observation"],
         "scores": [float(x) for x in model.net(torch.tensor([cases[i]["observation"]], dtype=torch.float32))[0]]}
        for i in picks
    ]
data["paritySamples"] = samples
path.write_text(json.dumps(data) + "\n")
print(f"added {len(samples)} parity samples to {path}")
