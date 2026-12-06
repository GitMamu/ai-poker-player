"""Imitation training (roadmap 3.3): a small network learns to copy the Thinker's decisions.

Data: npm run imitation:data (writes ml/data/imitation-v1/). Needs the training dependencies:
    uv venv --python 3.13 ml/.venv && uv pip install --python ml/.venv/bin/python -r ml/requirements-train.txt
Run from the repository root:
    ml/.venv/bin/python ml/train_imitation.py [--epochs 20] [--hidden 256] [--seed 1]
Writes ml/models/imitation-v1.json, the weights in the format the TypeScript network agent reads
(packages/agents/src/network.ts), with the training settings and results next to them.
"""

from __future__ import annotations

import argparse
import base64
import json
import time
from pathlib import Path

import numpy as np
import torch
from torch import nn

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data" / "imitation-v1"
MODELS = ROOT / "models"


def load(split: str, size: int):
    observations = np.fromfile(DATA / f"{split}-observations.f32", dtype="<f4").reshape(-1, size)
    masks = np.fromfile(DATA / f"{split}-masks.u8", dtype=np.uint8).reshape(-1, 3)
    actions = np.fromfile(DATA / f"{split}-actions.u8", dtype=np.uint8)
    assert len(observations) == len(masks) == len(actions), split
    return torch.from_numpy(observations), torch.from_numpy(masks.astype(bool)), torch.from_numpy(actions.astype(np.int64))


class PolicyNet(nn.Module):
    """Observation in, one score per action out; illegal actions are masked out before any choice."""

    def __init__(self, inputs: int, hidden: int, layers: int):
        super().__init__()
        sizes = [inputs] + [hidden] * layers
        blocks: list[nn.Module] = []
        for a, b in zip(sizes, sizes[1:]):
            blocks += [nn.Linear(a, b), nn.ReLU()]
        blocks.append(nn.Linear(sizes[-1], 3))
        self.net = nn.Sequential(*blocks)

    def forward(self, observations, masks):
        return self.net(observations).masked_fill(~masks, -1e9)


def accuracy(model, observations, masks, actions):
    with torch.no_grad():
        predicted = model(observations, masks).argmax(dim=1)
    correct = predicted == actions
    per_action = [float(correct[actions == a].float().mean()) if (actions == a).any() else None for a in range(3)]
    return float(correct.float().mean()), per_action


def export(model: PolicyNet, path: Path, info: dict):
    layers = []
    for module in model.net:
        if isinstance(module, nn.Linear):
            weight = module.weight.detach().numpy().astype("<f4")  # [out][in], row-major
            bias = module.bias.detach().numpy().astype("<f4")
            layers.append({
                "inputs": weight.shape[1],
                "outputs": weight.shape[0],
                "weights": base64.b64encode(weight.tobytes()).decode(),
                "bias": base64.b64encode(bias.tobytes()).decode(),
            })
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"format": "mlp-relu-v1", **info, "layers": layers}) + "\n")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--epochs", type=int, default=20)
    parser.add_argument("--hidden", type=int, default=256)
    parser.add_argument("--layers", type=int, default=2)
    parser.add_argument("--batch", type=int, default=512)
    parser.add_argument("--lr", type=float, default=1e-3)
    parser.add_argument("--seed", type=int, default=1)
    parser.add_argument("--out", default=str(MODELS / "imitation-v1.json"))
    args = parser.parse_args()

    meta = json.loads((DATA / "meta.json").read_text())
    size = meta["observationSize"]
    torch.manual_seed(args.seed)
    torch.use_deterministic_algorithms(True)
    train = load("train", size)
    valid = load("valid", size)
    print(f"train {len(train[2]):,} decisions, valid {len(valid[2]):,}")

    model = PolicyNet(size, args.hidden, args.layers)
    optimizer = torch.optim.Adam(model.parameters(), lr=args.lr)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=args.epochs)
    loss_fn = nn.CrossEntropyLoss()
    generator = torch.Generator().manual_seed(args.seed)
    start = time.time()
    for epoch in range(1, args.epochs + 1):
        model.train()
        order = torch.randperm(len(train[2]), generator=generator)
        total = 0.0
        for begin in range(0, len(order), args.batch):
            batch = order[begin:begin + args.batch]
            loss = loss_fn(model(train[0][batch], train[1][batch]), train[2][batch])
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
            total += float(loss) * len(batch)
        scheduler.step()
        model.eval()
        valid_acc, _ = accuracy(model, *valid)
        print(f"epoch {epoch:2d}  loss {total / len(order):.4f}  valid agreement {valid_acc:.3%}")

    train_acc, _ = accuracy(model, *train)
    valid_acc, per_action = accuracy(model, *valid)
    parameters = sum(p.numel() for p in model.parameters())
    info = {
        "observationVersion": meta["observationVersion"],
        "teacher": meta["teacher"],
        "teacherSettings": meta["teacherSettings"],
        "data": {"train": meta["train"], "valid": meta["valid"]},
        "training": {"seed": args.seed, "epochs": args.epochs, "hidden": args.hidden, "layers": args.layers,
                     "batch": args.batch, "lr": args.lr, "torch": torch.__version__,
                     "seconds": round(time.time() - start)},
        "results": {"trainAgreement": round(train_acc, 4), "validAgreement": round(valid_acc, 4),
                    "validAgreementByAction": [None if a is None else round(a, 4) for a in per_action],
                    "parameters": parameters},
    }
    # Parity samples: PyTorch's scores on a few validation decisions, for the TypeScript forward-pass test.
    picks = torch.arange(0, len(valid[2]), max(1, len(valid[2]) // 8))[:8]
    with torch.no_grad():
        scores = model.net(valid[0][picks])
    info["paritySamples"] = [
        {"observation": [round(float(x), 8) for x in valid[0][i]], "scores": [float(x) for x in s]}
        for i, s in zip(picks.tolist(), scores)
    ]
    export(model, Path(args.out), info)
    print(json.dumps(info["results"]))
    print(f"wrote {args.out}")


if __name__ == "__main__":
    main()
