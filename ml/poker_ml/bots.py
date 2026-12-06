"""The built-in rule-based bots, ported from packages/agents (roadmap 3.4), as training opponents.

Each bot takes the engine state, its seat and `roll`, the first number of mulberry32(rngState): the only
randomness the TypeScript bots use. Given the same roll it makes the same move as the TypeScript bot;
ml/tests/test_bots.py checks that on ml/fixtures/bots-v1.json (npm run bots:py-fixtures). The Thinker is not
ported (it simulates run-outs); the imitation network stands in for it.
"""

from __future__ import annotations

from . import engine


def hand_strength(state: dict, seat: int) -> float:
    cards = state["players"][seat]["holeCards"]
    if len(cards) < 2:
        return 0.0
    first, second = cards[0], cards[1]
    pair = 0.35 if first["rank"] == second["rank"] else 0
    high = (first["rank"] + second["rank"] - 4) / 24
    suited = 0.08 if first["suit"] == second["suit"] else 0
    return min(1, pair + high + suited)


def _first(actions, *types):
    for kind in types:
        for action in actions:
            if action["type"] == kind:
                return action
    return None


def _facing_bet(state, seat) -> bool:
    return state["currentBet"] > state["players"][seat]["streetCommitted"]


def heuristic(call_threshold: float, raise_threshold: float, bluff_frequency: float):
    """createHeuristicAgent: raise when strong or on a bluff roll, call when medium, else check or fold."""

    def bot(state, seat, roll):
        actions = engine.legal_actions(state, seat)
        strength = hand_strength(state, seat)
        if strength >= raise_threshold or roll < bluff_frequency:
            preferred = _first(actions, "raise", "call", "check")
        elif strength >= call_threshold:
            preferred = _first(actions, "call", "check", "fold")
        else:
            preferred = _first(actions, "fold" if _facing_bet(state, seat) else "check")
        return preferred or actions[0]

    return bot


def check_call(state, seat, roll):
    actions = engine.legal_actions(state, seat)
    return _first(actions, "check", "call") or actions[0]


def random_bot(state, seat, roll):
    actions = engine.legal_actions(state, seat)
    return actions[int(roll * len(actions))]


def conservative(state, seat, roll):
    actions = engine.legal_actions(state, seat)
    if _facing_bet(state, seat) and hand_strength(state, seat) < 0.45:
        return _first(actions, "fold") or actions[0]
    return _first(actions, "check", "call") or actions[0]


def aggressive(state, seat, roll):
    actions = engine.legal_actions(state, seat)
    if hand_strength(state, seat) >= 0.35:
        return _first(actions, "raise", "call", "check") or actions[0]
    return _first(actions, "check", "call", "fold") or actions[0]


def probability(state, seat, roll):
    actions = engine.legal_actions(state, seat)
    strength = hand_strength(state, seat)
    if strength >= 0.62 or roll < 0.12:
        preferred = _first(actions, "raise", "call", "check")
    elif strength >= 0.35:
        preferred = _first(actions, "call", "check", "fold")
    else:
        preferred = _first(actions, "fold", "check")
    return preferred or actions[0]


CHAMPION_GENOME = (0.3932352851144969, 0.6330742488894611, 0)

BOTS = {
    "random": random_bot,
    "conservative": conservative,
    "check-call": check_call,
    "aggressive": aggressive,
    "probability": probability,
    "champion": heuristic(*CHAMPION_GENOME),
}

ACTION_INDEX = {"fold": 0, "check": 1, "call": 1, "raise": 2}


def as_policy(bot):
    """Adapts a bot to poker_ml.env's opponent interface (state, seat, mask, random) -> action index."""
    return lambda state, seat, mask, random: ACTION_INDEX[bot(state, seat, random())["type"]]
