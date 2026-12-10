"""Evolving network weights (roadmap 4.2): a population of networks trains, plays a tournament, and only the
better half survives each generation.

Every member starts from the shipped champion (selfplay-v1) with its own training settings (learning rate and
entropy bonus) and trains with PPO (train_selfplay.Trainer) against the rule-based bots, two fixed networks and the
rest of the population. After each generation every member plays every other member heads-up, and the champion
heads-up and at a 6-seat table, on fresh mirrored deals. The better half is kept; each of the worse half is replaced
by a copy of a kept member (weights and optimizer state) with mutated settings (poker_ml.evolution). Members train
in parallel, one process each, and every random choice comes from --seed, so a run can be repeated.

    ml/.venv/bin/python ml/evolve_networks.py [--population 6] [--generations 6] [--seed 1]

Writes the best member of the last generation to ml/models/evolved-v1.json, with every generation's scores and the
winner's lineage. It ships only through the promotion gate: npm run network:gate -- ml/models/evolved-v1.json.
"""

from __future__ import annotations

import argparse
import copy
import json
import math
import multiprocessing
import random
import time
from pathlib import Path

import numpy as np
import torch

from poker_ml.bots import BOTS, as_policy
from poker_ml.env import HoldemEnv
from poker_ml.evolution import (
    ENTROPY_RANGE, EVOLVE_TOURNAMENT_SEED, LR_RANGE, initial_population, lineage, select, tournament_seed, train_seed,
)
from poker_ml.league import styled_scores
from poker_ml.observation import OBSERVATION_SIZE
from train_imitation import PolicyNet
from train_selfplay import NumpyPolicy, Trainer, export, load_policy

ROOT = Path(__file__).resolve().parent
MODELS = ROOT / "models"


# --- Building players in a worker process ------------------------------------------------------------------


def policy_from_state(state: dict, shape: tuple[int, int]) -> PolicyNet:
    model = PolicyNet(OBSERVATION_SIZE, *shape)
    model.load_state_dict(state)
    return model


class StyledPolicy(NumpyPolicy):
    """A frozen network whose move scores are shifted towards one style of play (poker_ml.league, roadmap 4.3)."""

    def __init__(self, model, style: str, greedy: bool):
        super().__init__(model, greedy)
        self.style = style

    def logits(self, observation, mask) -> np.ndarray:
        return np.asarray(styled_scores(super().logits(observation, mask), self.style))


def player(spec, shape, greedy: bool):
    """A policy for HoldemEnv from a picklable description: ("bot", name), ("net", state_dict) or
    ("styled", (state_dict, style))."""
    kind, value = spec
    if kind == "bot":
        return as_policy(BOTS[value])
    if kind == "styled":
        state, style = value
        return StyledPolicy(policy_from_state(state, shape), style, greedy=greedy).as_policy()
    return NumpyPolicy(policy_from_state(value, shape), greedy=greedy).as_policy()


# --- Training ----------------------------------------------------------------------------------------------


def train_member(job: dict) -> dict:
    """Trains one member for one generation and returns its new state. Runs in its own process."""
    torch.set_num_threads(1)
    torch.manual_seed(job["seed"])
    rng = np.random.default_rng(job["seed"])
    shape = job["shape"]
    policy = policy_from_state(job["policy"], shape)
    trainer = Trainer(policy, lr=job["lr"], entropy=job["entropy"], warmup=job["warmup"])
    if job.get("trainer"):
        # A deep copy: the optimizer keeps loaded tensors and updates them in place, and a parent and its child
        # share one saved state (one object after pickling), so without it one member's training would change the
        # other's starting point, depending on which ran first.
        state = copy.deepcopy(job["trainer"])
        trainer.value.load_state_dict(state["value"])
        trainer.policy_opt.load_state_dict(state["policy_opt"])
        trainer.value_opt.load_state_dict(state["value_opt"])
        trainer.iteration = state["iteration"]
    trainer.set_hyperparameters(job["lr"], job["entropy"])

    bots = [(name, as_policy(bot)) for name, bot in BOTS.items()]
    anchors = [(name, player(("net", state), shape, greedy=True)) for name, state in job["anchors"]]
    # The league: the learner itself (train_iteration fills slot 0) and the other members as they were at the start
    # of this generation, playing by sampling their moves as the learner does.
    league = [("self", None)] + [(name, player(("net", state), shape, greedy=False)) for name, state in job["others"]]
    groups = [bots, anchors, league]
    weights = np.asarray(job["mix"], dtype=float)
    weights = weights / weights.sum()

    history = []
    for k in range(job["iterations"]):
        record = trainer.train_iteration(groups, weights, league, job["hands"], job["first_seed"] + k * job["hands"], rng)
        history.append(record)
    return {
        "id": job["id"],
        "policy": {k: v.clone() for k, v in policy.state_dict().items()},
        "trainer": {"value": trainer.value.state_dict(), "policy_opt": trainer.policy_opt.state_dict(),
                    "value_opt": trainer.value_opt.state_dict(), "iteration": trainer.iteration},
        "history": history,
    }


# --- Tournament --------------------------------------------------------------------------------------------


def play_match(job: dict) -> dict:
    """The first player against the field, in big blinds per hand with a 95% half-width. Networks play their best
    move, as they would in the app. Heads-up, each deal is played from both seats; at a bigger table the first
    player moves one seat per deal."""
    torch.set_num_threads(1)
    shape = job["shape"]
    hero = NumpyPolicy(policy_from_state(job["hero"], shape), greedy=True)
    field = [player(spec, shape, greedy=True) for spec in job["field"]]
    seats = len(field) + 1
    per_deal = []
    for seed in range(job["seed"], job["seed"] + job["deals"]):
        positions = (0, 1) if seats == 2 else (None,)
        total = 0.0
        for seat in positions:
            env = HoldemEnv(seats, field, learner_seat=seat)
            step = env.reset(seed)
            while not step.done:
                step = env.step(int(np.argmax(hero.logits(step.observation, step.mask))))
            total += step.reward
        per_deal.append(total / len(positions))
    values = np.asarray(per_deal)
    return {"key": job["key"], "mean": float(values.mean()), "half": float(1.96 * values.std(ddof=1) / math.sqrt(len(values)))}


def tournament(pool, members, states, champion_state, shape, generation: int, deals: int) -> dict:
    """Every member against every other heads-up, and against the champion heads-up and at 6 seats. Fitness is the
    average of the three: how it does against its rivals, and against the model it has to beat."""
    seed = tournament_seed(generation, deals)
    jobs = []
    for i, a in enumerate(members):
        for b in members[i + 1:]:
            jobs.append({"key": ("pair", a.id, b.id), "hero": states[a.id], "field": [("net", states[b.id])]})
        jobs.append({"key": ("champion-2", a.id), "hero": states[a.id], "field": [("net", champion_state)]})
        jobs.append({"key": ("champion-6", a.id), "hero": states[a.id], "field": [("net", champion_state)] * 5})
        jobs.append({"key": ("rule-champion-2", a.id), "hero": states[a.id], "field": [("bot", "champion")]})
    for job in jobs:
        job.update(seed=seed, deals=deals, shape=shape)
    results = {r["key"]: r for r in pool.map(play_match, jobs)}

    scores = {}
    for a in members:
        rivals = []
        for b in members:
            if a.id == b.id:
                continue
            pair = results.get(("pair", a.id, b.id))
            # Heads-up is zero-sum: the other side of a match is its negative.
            rivals.append(pair["mean"] if pair else -results[("pair", b.id, a.id)]["mean"])
        vs_rivals = float(np.mean(rivals))
        hu, six, rule = (results[(k, a.id)] for k in ("champion-2", "champion-6", "rule-champion-2"))
        scores[a.id] = {
            "vsRivals": round(vs_rivals, 4),
            "vsChampion2": [round(hu["mean"], 4), round(hu["half"], 4)],
            "vsChampion6": [round(six["mean"], 4), round(six["half"], 4)],
            "vsRuleChampion2": [round(rule["mean"], 4), round(rule["half"], 4)],
            "fitness": round((vs_rivals + hu["mean"] + six["mean"]) / 3, 4),
        }
    return {"seed": seed, "deals": deals, "scores": scores}


# --- The run -----------------------------------------------------------------------------------------------


def ranked_first(members: list[dict]) -> dict:
    """The best member, ties broken the way select ranks them (the earlier id first)."""
    return min(members, key=lambda m: (-m["fitness"], m["id"]))


def check_settings(args, mix, lrs, entropies, hands_per_generation):
    """Refuses settings that would fail later in a worker or quietly give a wrong result."""
    if len(mix) != 3 or min(mix) < 0 or sum(mix) <= 0:
        raise SystemExit("--mix needs three shares, none negative, not all zero")
    if not 2 <= args.population <= 100:
        raise SystemExit("--population must be from 2 to 100 (the per-member random seeds assume at most 100)")
    if args.generations < 1 or args.iterations < 1 or args.hands < 1:
        raise SystemExit("--generations, --iterations and --hands must be at least 1")
    if args.deals < 2:
        raise SystemExit("--deals must be at least 2, to give a 95% range")
    if not all(LR_RANGE[0] <= x <= LR_RANGE[1] for x in lrs) or not all(ENTROPY_RANGE[0] <= x <= ENTROPY_RANGE[1] for x in entropies):
        raise SystemExit(f"--lrs must be within {LR_RANGE} and --entropies within {ENTROPY_RANGE}")
    # Training must never reach the tournament's deals, or members would be scored on hands they trained on.
    if train_seed(args.generations, 0, args.population, hands_per_generation) > EVOLVE_TOURNAMENT_SEED:
        raise SystemExit("this run would train on more hands than its seed range holds; lower --generations, --iterations or --hands")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--start", default=str(MODELS / "selfplay-v1.json"), help="every member starts from this model")
    parser.add_argument("--anchors", default="imitation-v1,selfplay-v1", help="fixed networks in the training pool")
    parser.add_argument("--out", default=str(MODELS / "evolved-v1.json"))
    parser.add_argument("--population", type=int, default=6)
    parser.add_argument("--generations", type=int, default=6)
    parser.add_argument("--iterations", type=int, default=12, help="PPO iterations per member per generation")
    parser.add_argument("--hands", type=int, default=4000, help="hands per iteration")
    parser.add_argument("--warmup", type=int, default=3, help="first iterations train only the value network")
    parser.add_argument("--deals", type=int, default=2000, help="deals per tournament match")
    parser.add_argument("--lrs", default="1e-5,3e-5,1e-4")
    parser.add_argument("--entropies", default="0.002,0.01")
    parser.add_argument("--mix", default="0.4,0.3,0.3", help="shares of opponent seats: rule-based bots, anchors, population")
    parser.add_argument("--workers", type=int, default=0, help="processes; 0 means one per member, at most the cores less one")
    parser.add_argument("--seed", type=int, default=1)
    args = parser.parse_args()

    mix = [float(x) for x in args.mix.split(",")]
    lrs = [float(x) for x in args.lrs.split(",")]
    entropies = [float(x) for x in args.entropies.split(",")]
    hands_per_generation = args.iterations * args.hands
    check_settings(args, mix, lrs, entropies, hands_per_generation)

    start_model, start_info = load_policy(Path(args.start))
    shape = (start_model.net[0].out_features, sum(isinstance(m, torch.nn.Linear) for m in start_model.net) - 1)
    champion_state = start_model.state_dict()
    anchors = [(name, load_policy(MODELS / f"{name}.json")[0].state_dict()) for name in args.anchors.split(",")]
    members = initial_population(args.population, lrs, entropies)
    states = {m.id: champion_state for m in members}
    trainers: dict[str, dict | None] = {m.id: None for m in members}
    rng = random.Random(args.seed)
    workers = args.workers or max(1, min(args.population, (multiprocessing.cpu_count() or 2) - 1))
    records = []
    start = time.time()

    with multiprocessing.get_context("spawn").Pool(workers) as pool:
        for generation in range(args.generations):
            jobs = [{
                "id": m.id, "policy": states[m.id], "trainer": trainers[m.id], "shape": shape,
                "lr": m.lr, "entropy": m.entropy, "warmup": args.warmup, "mix": mix,
                "anchors": anchors, "others": [(o.id, states[o.id]) for o in members if o.id != m.id],
                "iterations": args.iterations, "hands": args.hands,
                "first_seed": train_seed(generation, slot, args.population, hands_per_generation),
                # Unique per run, generation and member: check_settings keeps the population at most 100.
                "seed": args.seed * 1_000_003 + generation * 101 + slot,
            } for slot, m in enumerate(members)]
            trained = {r["id"]: r for r in pool.map(train_member, jobs)}
            for m in members:
                states[m.id], trainers[m.id] = trained[m.id]["policy"], trained[m.id]["trainer"]

            result = tournament(pool, members, states, champion_state, shape, generation, args.deals)
            fitness = [result["scores"][m.id]["fitness"] for m in members]
            record = {
                "generation": generation, "tournament": {"seed": result["seed"], "deals": result["deals"]},
                "members": [{"id": m.id, "parent": m.parent, "born": m.born, "lr": m.lr, "entropy": m.entropy,
                             **result["scores"][m.id],
                             "lastIteration": trained[m.id]["history"][-1]} for m in members],
                "seconds": round(time.time() - start),
            }
            if generation < args.generations - 1:
                members, children, removed = select(members, fitness, generation + 1, rng)
                for child, parent in children:
                    states[child.id], trainers[child.id] = states[parent.id], trainers[parent.id]
                for gone in removed:
                    states.pop(gone)
                    trainers.pop(gone)
                record["removed"] = removed
                record["children"] = [{"id": c.id, "parent": p.id, "lr": c.lr, "entropy": c.entropy} for c, p in children]
            records.append(record)
            best = ranked_first(record["members"])
            print(json.dumps({"generation": generation, "best": best["id"], "fitness": best["fitness"],
                              "vsChampion2": best["vsChampion2"], "vsChampion6": best["vsChampion6"],
                              "removed": record.get("removed")}), f"{record['seconds']}s", flush=True)

    last = records[-1]["members"]
    winner = ranked_first(last)
    info = {
        "observationVersion": start_info["observationVersion"],
        "startedFrom": Path(args.start).name,
        "evolution": {
            "settings": {k: v for k, v in vars(args).items() if k not in ("start", "out", "workers")},
            "torch": torch.__version__, "seconds": round(time.time() - start),
            "winner": winner["id"], "lineage": lineage(winner["id"], records),
            "generations": records,
        },
    }
    export(policy_from_state(states[winner["id"]], shape), Path(args.out), info)
    print(f"wrote {args.out}: {winner['id']}, lineage {' -> '.join(info['evolution']['lineage'])}")


if __name__ == "__main__":
    main()
