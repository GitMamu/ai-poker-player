"""The bookkeeping of evolving networks (roadmap 4.2), kept apart from PyTorch so it can be tested on its own.

A population of members trains side by side. After each generation every member is scored in a tournament, the
better half is kept, and each of the worse half is replaced by a copy of a kept member (its weights and optimizer
state) with mutated training settings. Every member records where it came from, so the winner's lineage can be
traced back to the starting model.
"""

from __future__ import annotations

import random
from dataclasses import dataclass

# Seed ranges, apart from every earlier one: imitation data 30M and 40M, self-play 60M, its progress check 70M,
# the promotion gate 80M to 90M.
EVOLVE_TRAIN_SEED = 100_000_000
EVOLVE_TOURNAMENT_SEED = 120_000_000

LR_RANGE = (3e-6, 3e-4)
ENTROPY_RANGE = (0.0, 0.05)
MUTATION_FACTORS = (0.5, 0.8, 1.25, 2.0)
ENTROPY_FLOOR = 0.001


@dataclass(frozen=True)
class Member:
    id: str
    parent: str | None
    born: int
    lr: float
    entropy: float


def initial_population(size: int, lrs: list[float], entropies: list[float]) -> list[Member]:
    """Members that all start from the same model, spread over the training settings so the first generation is
    not all alike."""
    return [Member(id=f"g0-m{i}", parent=None, born=0, lr=lrs[i % len(lrs)], entropy=entropies[(i // len(lrs)) % len(entropies)])
            for i in range(size)]


def _clip(value: float, bounds: tuple[float, float]) -> float:
    return min(max(value, bounds[0]), bounds[1])


def mutate(member: Member, child_id: str, generation: int, rng: random.Random) -> Member:
    """A child: the parent's settings, each multiplied by a random factor and kept in range. An entropy bonus of
    zero starts from ENTROPY_FLOOR instead, so it can still move."""
    lr = _clip(member.lr * rng.choice(MUTATION_FACTORS), LR_RANGE)
    entropy = _clip((member.entropy or ENTROPY_FLOOR) * rng.choice(MUTATION_FACTORS), ENTROPY_RANGE)
    return Member(id=child_id, parent=member.id, born=generation, lr=lr, entropy=entropy)


def select(members: list[Member], fitness: list[float], generation: int, rng: random.Random):
    """Ranks the members by fitness (ties by id, so the order never depends on chance), keeps the better half, and
    removes the rest. As many mutated children as were removed are added after the kept members: the first is a
    child of the best kept member, the next of the second best, and so on. Returns the next population, a list of
    (child, parent) pairs whose weights must be copied, and the ids removed."""
    if len(members) != len(fitness) or len(members) < 2:
        raise ValueError("need a fitness for each of at least two members")
    order = sorted(range(len(members)), key=lambda i: (-fitness[i], members[i].id))
    keep = len(members) - len(members) // 2
    kept = [members[i] for i in order[:keep]]
    removed = [members[i] for i in order[keep:]]
    children = []
    for rank in range(len(removed)):
        parent = kept[rank % keep]
        children.append((mutate(parent, f"g{generation}-c{rank}", generation, rng), parent))
    return kept + [child for child, _ in children], children, [m.id for m in removed]


def train_seed(generation: int, slot: int, population: int, hands_per_generation: int) -> int:
    """The first training seed of one member in one generation. Ranges never overlap."""
    return EVOLVE_TRAIN_SEED + (generation * population + slot) * hands_per_generation


def tournament_seed(generation: int, deals: int) -> int:
    """Fresh deals for each generation's tournament, apart from every training range."""
    return EVOLVE_TOURNAMENT_SEED + generation * deals


def lineage(member_id: str, records: list[dict]) -> list[str]:
    """The chain of ids from the starting population to `member_id`, oldest first, from the run's records."""
    parents = {m["id"]: m["parent"] for record in records for m in record["members"]}
    chain = [member_id]
    while parents.get(chain[-1]):
        chain.append(parents[chain[-1]])
    return chain[::-1]
