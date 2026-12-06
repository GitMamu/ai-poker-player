"""Training environment for the learned bot (roadmap 3.2): one hand at a time, from one seat's view.

The learner sits in one seat; every other seat is an opponent policy. The learner sees the observation of
the spec (docs/observation-spec.md, poker_ml.observation) with its legal-action mask, picks an action index
(0 fold, 1 check or call, 2 raise), and gets its net chips in big blinds when the hand ends. The engine is
the Python port (poker_ml.engine), checked against the TypeScript engine.

    env = HoldemEnv(seats=6, opponents=[call_policy] * 5)
    step = env.reset(seed=1)
    while not step.done:
        step = env.step(choose(step.observation, step.mask))
    print(step.reward)
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Callable, Sequence

from . import engine
from .observation import encode_observation, legal_action_mask

# An opponent gets the engine state, its seat, its mask and a random() stream of its own, and returns an
# action index like the learner. The state holds every player's cards and the deck: a policy must read only
# its own cards and public information, for example through encode_observation(state, seat).
Policy = Callable[[dict, int, list, Callable[[], float]], int]


def random_policy(state, seat, mask, random) -> int:
    legal = [index for index, allowed in enumerate(mask) if allowed]
    return legal[int(random() * len(legal))]


def call_policy(state, seat, mask, random) -> int:
    return 1


def raise_policy(state, seat, mask, random) -> int:
    return 2 if mask[2] else 1


@dataclass(frozen=True)
class TimeStep:
    observation: list | None  # None once the hand is over
    mask: list
    reward: float  # net chips in big blinds, given once, when the hand ends
    done: bool


def action_for_index(state: dict, seat: int, index: int) -> dict:
    wanted = {0: ("fold",), 1: ("check", "call"), 2: ("raise",)}.get(index)
    if wanted is None:
        raise ValueError(f"action index must be 0, 1 or 2, not {index!r}")
    for action in engine.legal_actions(state, seat):
        if action["type"] in wanted:
            return action
    raise ValueError(f"action {index} is not legal here")


class HoldemEnv:
    def __init__(self, seats: int, opponents: Sequence[Policy], stack: int = engine.DEFAULT_STACK,
                 big_blind: int = engine.DEFAULT_BIG_BLIND, learner_seat: int | None = None):
        """`opponents` fill the other seats in turn order after the learner. With learner_seat None the learner
        moves one seat per seed (seed mod seats), so it plays every position equally often."""
        if not 2 <= seats <= 8:
            raise ValueError("a table needs 2 to 8 seats")
        if len(opponents) != seats - 1:
            raise ValueError(f"{seats} seats need {seats - 1} opponents")
        self.seats, self.opponents, self.stack, self.big_blind = seats, list(opponents), stack, big_blind
        self.fixed_seat = learner_seat
        self.state: dict | None = None
        self.seat = 0

    def reset(self, seed: int) -> TimeStep:
        self.state = engine.create_multiway_game(seed, self.seats, self.stack, self.big_blind)
        self.seat = self.fixed_seat if self.fixed_seat is not None else seed % self.seats
        self._policies = {
            (self.seat + 1 + offset) % self.seats: policy for offset, policy in enumerate(self.opponents)
        }
        self._randoms = {seat: engine.mulberry32(engine.hash_seed(seed, f"seat-{seat}")) for seat in self._policies}
        return self._advance()

    def step(self, action_index: int) -> TimeStep:
        if self.state is None or self.state["street"] == "showdown":
            raise RuntimeError("call reset() before step()")
        self.state = engine.apply_action(self.state, action_for_index(self.state, self.seat, action_index))
        return self._advance()

    def _advance(self) -> TimeStep:
        """Deals and plays the opponents until the learner has a decision or the hand is over."""
        state = self.state
        while state["street"] != "showdown":
            if engine.is_betting_round_complete(state):
                state = engine.deal_next_street(state)
                continue
            seat = state["currentPlayer"]
            mask = legal_action_mask(state, seat)
            if seat == self.seat:
                self.state = state
                return TimeStep(encode_observation(state, seat), mask, 0.0, False)
            index = self._policies[seat](state, seat, mask, self._randoms[seat])
            state = engine.apply_action(state, action_for_index(state, seat, index))
        self.state = state
        return TimeStep(None, [0, 0, 0], self.net_chips()[self.seat] / self.big_blind, True)

    def net_chips(self) -> list[int]:
        """Each seat's chips won or lost in the finished hand. They add up to zero."""
        payouts = engine.settle_hand(self.state)
        return [p["stack"] + payouts[i] - self.stack for i, p in enumerate(self.state["players"])]
