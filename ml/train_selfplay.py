"""Self-play fine-tuning (roadmap 3.4): PPO from the imitation network, against a pool that is never only itself.

Every hand is a table of 2, 3 or 6 seats. The learner sits in one seat; each other seat is drawn from three groups
with fixed shares (--mix): the ported rule-based bots (poker_ml.bots), the frozen imitation network (standing in
for the Thinker), and the league of the learner itself and its past snapshots. The reward is the learner's net chips at the end of the hand.

    ml/.venv/bin/python ml/train_selfplay.py [--iterations 120] [--hands 3000] [--seed 1]

Writes ml/models/selfplay-v1.json in the same format as the imitation model (the policy only; the value
network is used in training and not exported). Measure it with npm run network:evaluate.
"""

from __future__ import annotations

import argparse
import base64
import json
import math
import time
from pathlib import Path

import numpy as np
import torch
from torch import nn

from poker_ml import engine
from poker_ml.bots import BOTS, as_policy
from poker_ml.env import HoldemEnv
from poker_ml.observation import OBSERVATION_SIZE
from train_imitation import PolicyNet

ROOT = Path(__file__).resolve().parent
TRAIN_SEED = 60_000_000      # rollouts use seeds from here up
PROGRESS_SEED = 70_000_000   # the quick Python progress check
SEAT_CHOICES = (2, 2, 3, 3, 6)


# --- Models ------------------------------------------------------------------------------------------------


def load_policy(path: Path) -> tuple[PolicyNet, dict]:
    data = json.loads(path.read_text())
    hidden = data["layers"][0]["outputs"]
    model = PolicyNet(OBSERVATION_SIZE, hidden, len(data["layers"]) - 1)
    linears = [m for m in model.net if isinstance(m, nn.Linear)]
    for linear, layer in zip(linears, data["layers"]):
        weight = np.frombuffer(base64.b64decode(layer["weights"]), dtype="<f4").reshape(layer["outputs"], layer["inputs"])
        bias = np.frombuffer(base64.b64decode(layer["bias"]), dtype="<f4")
        linear.weight.data = torch.tensor(weight.copy())
        linear.bias.data = torch.tensor(bias.copy())
    return model, data


class NumpyPolicy:
    """A frozen copy of a PolicyNet for fast one-at-a-time decisions during rollouts."""

    def __init__(self, model: PolicyNet, greedy: bool):
        self.layers = [(m.weight.detach().numpy().astype(np.float64).copy(), m.bias.detach().numpy().astype(np.float64).copy())
                       for m in model.net if isinstance(m, nn.Linear)]
        self.greedy = greedy

    def logits(self, observation, mask) -> np.ndarray:
        values = np.asarray(observation, dtype=np.float64)
        for index, (weight, bias) in enumerate(self.layers):
            values = weight @ values + bias
            if index < len(self.layers) - 1:
                values = np.maximum(values, 0)
        return np.where(np.asarray(mask, dtype=bool), values, -1e9)

    def probabilities(self, observation, mask) -> np.ndarray:
        logits = self.logits(observation, mask)
        exp = np.exp(logits - logits.max())
        return exp / exp.sum()

    def choose(self, observation, mask, draw: float) -> int:
        if self.greedy:
            return int(np.argmax(self.logits(observation, mask)))
        cumulative = np.cumsum(self.probabilities(observation, mask))
        return int(min(np.searchsorted(cumulative, draw, side="right"), 2))

    def as_policy(self):
        from poker_ml.observation import encode_observation

        return lambda state, seat, mask, random: self.choose(encode_observation(state, seat), mask, random())


class ValueNet(nn.Module):
    def __init__(self, hidden: int = 128):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(OBSERVATION_SIZE, hidden), nn.ReLU(), nn.Linear(hidden, hidden), nn.ReLU(),
                                 nn.Linear(hidden, 1))

    def forward(self, observations):
        return self.net(observations).squeeze(-1)


# --- Rollouts ----------------------------------------------------------------------------------------------


def draw_opponent(groups, weights, rng: np.random.Generator):
    """One opponent: first a group by its fixed share, then a member of the group evenly. The shares stay the same
    however many snapshots the league group collects, so the learner never ends up playing mostly itself."""
    members = groups[rng.choice(len(groups), p=weights)]
    return members[rng.integers(len(members))][1]


def rollout(learner: NumpyPolicy, groups, weights, hands: int, first_seed: int, rng: np.random.Generator,
            reward_scale: float, seat_choices=SEAT_CHOICES):
    observations, masks, actions, log_probs, returns, rewards = [], [], [], [], [], []
    for offset in range(hands):
        seed = first_seed + offset
        seats = seat_choices[rng.integers(len(seat_choices))]
        opponents = [draw_opponent(groups, weights, rng) for _ in range(seats - 1)]
        env = HoldemEnv(seats, opponents)
        step = env.reset(seed)
        start = len(actions)
        while not step.done:
            probs = learner.probabilities(step.observation, step.mask)
            action = int(min(np.searchsorted(np.cumsum(probs), rng.random(), side="right"), 2))
            observations.append(step.observation)
            masks.append(step.mask)
            actions.append(action)
            log_probs.append(math.log(max(probs[action], 1e-12)))
            step = env.step(action)
        # One reward per hand, at the end; every decision in the hand is credited with it (gamma = 1).
        returns.extend([step.reward / reward_scale] * (len(actions) - start))
        rewards.append(step.reward)
    as_tensor = lambda values, dtype: torch.tensor(np.asarray(values), dtype=dtype)
    batch = {
        "observations": as_tensor(observations, torch.float32),
        "masks": as_tensor(masks, torch.bool),
        "actions": as_tensor(actions, torch.int64),
        "log_probs": as_tensor(log_probs, torch.float32),
        "returns": as_tensor(returns, torch.float32),
    }
    return batch, float(np.mean(rewards))


def progress(learner: NumpyPolicy, opponent, hands: int) -> tuple[float, float]:
    """Learner (playing its best action) against one opponent heads-up, each seed played from both seats.
    Returns big blinds per hand and a 95% half-width."""
    per_seed = []
    for seed in range(PROGRESS_SEED, PROGRESS_SEED + hands):
        total = 0.0
        for seat in (0, 1):
            env = HoldemEnv(2, [opponent], learner_seat=seat)
            step = env.reset(seed)
            while not step.done:
                step = env.step(int(np.argmax(learner.logits(step.observation, step.mask))))
            total += step.reward
        per_seed.append(total / 2)
    values = np.asarray(per_seed)
    return float(values.mean()), float(1.96 * values.std(ddof=1) / math.sqrt(len(values)))


# --- Training ----------------------------------------------------------------------------------------------


def export(model: PolicyNet, path: Path, info: dict):
    layers = []
    for module in model.net:
        if isinstance(module, nn.Linear):
            weight = module.weight.detach().numpy().astype("<f4")
            bias = module.bias.detach().numpy().astype("<f4")
            layers.append({"inputs": weight.shape[1], "outputs": weight.shape[0],
                           "weights": base64.b64encode(weight.tobytes()).decode(),
                           "bias": base64.b64encode(bias.tobytes()).decode()})
    path.write_text(json.dumps({"format": "mlp-relu-v1", **info, "layers": layers}) + "\n")


class Trainer:
    """One PPO learner: the policy, its value network and both optimizers, trained one iteration at a time.
    `main` below runs one; ml/evolve_networks.py (roadmap 4.2) runs a population of them."""

    def __init__(self, policy: PolicyNet, *, lr: float, entropy: float, clip: float = 0.2, epochs: int = 4,
                 minibatch: int = 1024, warmup: int = 3, reward_scale: float = 10.0):
        self.policy, self.value = policy, ValueNet()
        self.policy_opt = torch.optim.Adam(policy.parameters(), lr=lr)
        self.value_opt = torch.optim.Adam(self.value.parameters(), lr=1e-3)
        self.lr, self.entropy, self.clip, self.epochs, self.minibatch = lr, entropy, clip, epochs, minibatch
        self.warmup, self.reward_scale = warmup, reward_scale
        self.iteration = 0
        self.critique = None

    def set_critique(self, observations, masks, targets, weight: float):
        """Mistakes flagged by the self-critique (roadmap 4.5): positions with the move the critique prefers. Each
        policy update then also pulls the policy towards those moves, by `weight` times their cross-entropy."""
        self.critique = (torch.tensor(np.asarray(observations), dtype=torch.float32),
                         torch.tensor(np.asarray(masks), dtype=torch.bool),
                         torch.tensor(np.asarray(targets), dtype=torch.int64), weight)

    def set_hyperparameters(self, lr: float, entropy: float):
        self.lr, self.entropy = lr, entropy
        for group in self.policy_opt.param_groups:
            group["lr"] = lr

    def train_iteration(self, groups, weights, league, hands: int, first_seed: int, rng: np.random.Generator,
                        seat_choices=SEAT_CHOICES) -> dict:
        """Plays `hands` hands from `first_seed` with the current policy sampling its moves, then one PPO update.
        `league[0]` is replaced with the current learner, so the league group always includes itself; pass
        league=None for a learner that must never play itself (an exploiter). Tables are drawn from `seat_choices`."""
        self.iteration += 1
        learner = NumpyPolicy(self.policy, greedy=False)
        if league is not None:
            league[0] = ("self", learner.as_policy())
        batch, mean_reward = rollout(learner, groups, weights, hands, first_seed, rng, self.reward_scale, seat_choices)
        n = len(batch["actions"])
        policy, value = self.policy, self.value

        with torch.no_grad():
            advantages = batch["returns"] - value(batch["observations"])
        advantages = (advantages - advantages.mean()) / (advantages.std() + 1e-8)
        train_policy = self.iteration > self.warmup
        clipped_share, critique_losses = [], []
        for _ in range(self.epochs):
            order = torch.randperm(n)
            for begin in range(0, n, self.minibatch):
                idx = order[begin:begin + self.minibatch]
                value_loss = ((value(batch["observations"][idx]) - batch["returns"][idx]) ** 2).mean()
                self.value_opt.zero_grad()
                value_loss.backward()
                self.value_opt.step()
                if not train_policy:
                    continue
                logits = policy(batch["observations"][idx], batch["masks"][idx])
                log_probs_all = torch.log_softmax(logits, dim=1)
                new_log_probs = log_probs_all.gather(1, batch["actions"][idx].unsqueeze(1)).squeeze(1)
                ratio = torch.exp(new_log_probs - batch["log_probs"][idx])
                adv = advantages[idx]
                surrogate = torch.min(ratio * adv, torch.clamp(ratio, 1 - self.clip, 1 + self.clip) * adv)
                probs = log_probs_all.exp()
                entropy = -(probs * log_probs_all.clamp(min=-30)).sum(dim=1).mean()
                loss = -surrogate.mean() - self.entropy * entropy
                if self.critique is not None:
                    c_obs, c_masks, c_targets, c_weight = self.critique
                    pick = torch.randint(len(c_targets), (min(len(c_targets), len(idx)),))
                    critique_loss = nn.functional.cross_entropy(policy(c_obs[pick], c_masks[pick]), c_targets[pick])
                    loss = loss + c_weight * critique_loss
                    critique_losses.append(float(critique_loss.detach()))
                self.policy_opt.zero_grad()
                loss.backward()
                nn.utils.clip_grad_norm_(policy.parameters(), 0.5)
                self.policy_opt.step()
                clipped_share.append(float(((ratio - 1).abs() > self.clip).float().mean()))

        record = {"iteration": self.iteration, "decisions": n, "meanRewardBB": round(mean_reward, 4),
                  "clipped": round(float(np.mean(clipped_share)), 3) if clipped_share else None}
        if critique_losses:
            record["critiqueLoss"] = round(float(np.mean(critique_losses)), 4)
        return record


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--start", default=str(ROOT / "models" / "imitation-v1.json"))
    parser.add_argument("--out", default=str(ROOT / "models" / "selfplay-v1.json"))
    parser.add_argument("--iterations", type=int, default=120)
    parser.add_argument("--hands", type=int, default=3000, help="hands per iteration")
    parser.add_argument("--warmup", type=int, default=3, help="first iterations train only the value network")
    parser.add_argument("--lr", type=float, default=3e-5)
    parser.add_argument("--clip", type=float, default=0.2)
    parser.add_argument("--entropy", type=float, default=0.005)
    parser.add_argument("--epochs", type=int, default=4)
    parser.add_argument("--minibatch", type=int, default=1024)
    parser.add_argument("--snapshot-every", type=int, default=10)
    parser.add_argument("--progress-every", type=int, default=20)
    parser.add_argument("--progress-hands", type=int, default=1500)
    parser.add_argument("--reward-scale", type=float, default=10.0)
    parser.add_argument("--mix", default="0.5,0.25,0.25",
                        help="shares of opponent seats: rule-based bots, the imitation network, the league (itself and snapshots)")
    parser.add_argument("--seed", type=int, default=1)
    args = parser.parse_args()

    torch.manual_seed(args.seed)
    rng = np.random.default_rng(args.seed)
    policy, start_info = load_policy(Path(args.start))
    imitation = NumpyPolicy(load_policy(Path(args.start))[0], greedy=True)
    trainer = Trainer(policy, lr=args.lr, entropy=args.entropy, clip=args.clip, epochs=args.epochs,
                      minibatch=args.minibatch, warmup=args.warmup, reward_scale=args.reward_scale)

    # Opponents in three groups with fixed shares: the rule-based bots, the imitation network, and the league
    # (the learner itself, then its snapshots as training goes on).
    bots = [(name, as_policy(bot)) for name, bot in BOTS.items()]
    league = [("self", None)]
    groups = [bots, [("imitation-v1", imitation.as_policy())], league]
    weights = np.asarray([float(x) for x in args.mix.split(",")])
    assert len(weights) == 3 and weights.min() >= 0, "--mix needs three shares"
    weights = weights / weights.sum()
    champion = as_policy(BOTS["champion"])
    history = []
    start = time.time()
    first_seed = TRAIN_SEED

    for iteration in range(1, args.iterations + 1):
        record = trainer.train_iteration(groups, weights, league, args.hands, first_seed, rng)
        first_seed += args.hands
        if iteration % args.snapshot_every == 0:
            league.append((f"snapshot-{iteration}", NumpyPolicy(policy, greedy=False).as_policy()))
        if iteration % args.progress_every == 0 or iteration == args.iterations:
            greedy = NumpyPolicy(policy, greedy=True)
            mean, half = progress(greedy, imitation.as_policy(), args.progress_hands)
            record["vsImitationBB"] = [round(mean, 3), round(half, 3)]
            mean, half = progress(greedy, champion, args.progress_hands)
            record["vsChampionBB"] = [round(mean, 3), round(half, 3)]
        history.append(record)
        print(json.dumps(record), f"{time.time() - start:.0f}s", flush=True)

    info = {
        "observationVersion": start_info["observationVersion"],
        "startedFrom": Path(args.start).name,
        "training": {**{k: v for k, v in vars(args).items() if k not in ("start", "out")}, "trainSeed": TRAIN_SEED,
                     "progressSeed": PROGRESS_SEED, "pool": {"bots": [name for name, _ in bots], "imitation": ["imitation-v1"], "league": ["self", "snapshots"]},
                     "torch": torch.__version__, "seconds": round(time.time() - start)},
        "history": history,
    }
    export(policy, Path(args.out), info)
    print(f"wrote {args.out}")


if __name__ == "__main__":
    main()
