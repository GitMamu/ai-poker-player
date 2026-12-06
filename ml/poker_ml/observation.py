"""Observation and action spec, version 1 (roadmap 3.1).

The Python twin of packages/agents/src/observationSpec.ts; the written spec is docs/observation-spec.md. Both
must give identical numbers on ml/fixtures/observation-v1.json (tests/test_observation.py checks it).

A state is a dict shaped like the TypeScript engine's GameState (cards as {"rank": 2..14, "suit": "clubs"
| "diamonds" | "hearts" | "spades"}). Only public information and the player's own hole cards are read.
"""

from __future__ import annotations

OBSERVATION_VERSION = 1
MAX_SEATS = 8
SEAT_FEATURES = 8
MAX_RAISES_PER_ROUND = 3
SUITS = ("clubs", "diamonds", "hearts", "spades")
STREETS = ("preflop", "flop", "turn", "river")

HOLE_CARDS_OFFSET = 0
BOARD_OFFSET = 52
STREET_OFFSET = 104
BETTING_OFFSET = 108
SEATS_OFFSET = 114
OBSERVATION_SIZE = SEATS_OFFSET + MAX_SEATS * SEAT_FEATURES  # 178

ACTION_SPACE = ("fold", "check-or-call", "raise")


def card_index(card: dict) -> int:
    """0 to 51: rank 2 is 0 to 3 and the ace 48 to 51, suits in the order clubs, diamonds, hearts, spades."""
    return (card["rank"] - 2) * 4 + SUITS.index(card["suit"])


def encode_observation(state: dict, player_index: int) -> list[float]:
    players = state["players"]
    seats = len(players)
    if not 0 <= player_index < seats:
        raise ValueError(f"No player in seat {player_index}")
    if not 2 <= seats <= MAX_SEATS:
        raise ValueError(f"a table needs 2 to {MAX_SEATS} seats")
    if state["street"] not in STREETS:
        raise ValueError("no decision is made at showdown")

    me = players[player_index]
    out = [0.0] * OBSERVATION_SIZE
    scale = 100 * state["bigBlind"]
    for card in me["holeCards"]:
        out[HOLE_CARDS_OFFSET + card_index(card)] = 1.0
    for card in state["board"]:
        out[BOARD_OFFSET + card_index(card)] = 1.0
    out[STREET_OFFSET + STREETS.index(state["street"])] = 1.0

    to_call = max(0, state["currentBet"] - me["streetCommitted"])
    opponents = sum(1 for index, p in enumerate(players) if index != player_index and not p["folded"])
    out[BETTING_OFFSET] = state["pot"] / scale
    out[BETTING_OFFSET + 1] = to_call / scale
    out[BETTING_OFFSET + 2] = to_call / (state["pot"] + to_call) if to_call > 0 else 0.0
    out[BETTING_OFFSET + 3] = state["raisesThisRound"] / MAX_RAISES_PER_ROUND
    out[BETTING_OFFSET + 4] = opponents / (MAX_SEATS - 1)
    out[BETTING_OFFSET + 5] = seats / MAX_SEATS

    # Slot 0 is the player, then the next seats in turn order.
    for slot in range(seats):
        seat = (player_index + slot) % seats
        p = players[seat]
        base = SEATS_OFFSET + slot * SEAT_FEATURES
        out[base] = 1.0
        out[base + 1] = 1.0 if p["folded"] else 0.0
        out[base + 2] = p["stack"] / scale
        out[base + 3] = p["committed"] / scale
        out[base + 4] = p["streetCommitted"] / scale
        out[base + 5] = 1.0 if seat == state["button"] else 0.0
        out[base + 6] = 1.0 if state["actedThisRound"][seat] else 0.0
        out[base + 7] = 1.0 if p["stack"] == 0 and not p["folded"] else 0.0
    return out


def is_betting_round_complete(state: dict) -> bool:
    players = state["players"]
    active = [p for p in players if not p["folded"]]
    if len(active) <= 1:
        return True
    able = [p for p in active if p["stack"] > 0]
    if len(able) <= 1:
        return all(p["streetCommitted"] >= state["currentBet"] for p in able)
    return all(p["stack"] == 0 or p["streetCommitted"] == state["currentBet"] for p in active) and all(
        acted or players[i]["folded"] or players[i]["stack"] == 0 for i, acted in enumerate(state["actedThisRound"])
    )


def legal_action_mask(state: dict, player_index: int) -> list[int]:
    """[fold, check-or-call, raise]: 1 where legal. Mirrors legalActions in the TypeScript engine."""
    players = state["players"]
    me = players[player_index] if 0 <= player_index < len(players) else None
    if state["street"] == "showdown" or me is None or me["folded"] or me["stack"] <= 0 or is_betting_round_complete(state):
        return [0, 0, 0]
    to_call = max(0, state["currentBet"] - me["streetCommitted"])
    can_bet = any(i != player_index and not p["folded"] and p["stack"] > 0 for i, p in enumerate(players))
    if not can_bet and to_call == 0:
        return [0, 0, 0]
    can_raise = (
        can_bet
        and state["canRaise"][player_index] is not False
        and state["raisesThisRound"] < MAX_RAISES_PER_ROUND
        and me["stack"] > to_call
    )
    return [1, 1, 1 if can_raise else 0]
