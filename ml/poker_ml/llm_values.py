"""What each move is worth, for the language model's self-play loop (ml/llm/loop.py, roadmap 5 step 8).

For a heads-up decision this module works out, from the deciding seat's view only:

- **The other player's range.** Every hand the other player could hold (all unseen two-card combinations), weighted
  by how likely the reference network (league-v2, the Grandmaster) would have made that player's moves so far with
  it. This replaces "against a random hand", which explained folds and bluffs badly (open problem 1).
- **Equity against that range:** the share of run-outs the hand wins, ties counting half.
- **Fold equity:** how often the other player folds at once to a bet or raise here.
- **Move values (Q):** each legal move is played out many times, with the other player's hand drawn from the range
  and both players continuing as the network would, and the chips at the end are averaged. All moves share the same
  draws (common random numbers), so their difference is measured far more precisely than each value alone.

The hand is never read from the real other player's cards: only the deciding seat's cards, the board and the moves.
"""

from __future__ import annotations

import base64
import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from . import engine
from .observation import card_index, encode_observation, legal_action_mask

DECK = [{"rank": rank, "suit": suit} for rank in engine.RANKS for suit in engine.SUITS]
# A floor on the likelihood of a move, so a hand the network would rarely play this way keeps a little weight:
# the other player may not be the network at all.
MIN_MOVE_PROBABILITY = 0.03


class Net:
    """A policy network from its exported JSON (ml/models/*.json), in numpy, scoring many observations at once."""

    def __init__(self, path: Path | str):
        data = json.loads(Path(path).read_text())
        self.layers = []
        for layer in data["layers"]:
            weight = np.frombuffer(base64.b64decode(layer["weights"]), dtype="<f4").reshape(layer["outputs"], layer["inputs"])
            bias = np.frombuffer(base64.b64decode(layer["bias"]), dtype="<f4")
            self.layers.append((weight.T.copy(), bias.copy()))

    def probabilities(self, observations: np.ndarray, masks: np.ndarray) -> np.ndarray:
        values = np.asarray(observations, dtype=np.float32)
        for index, (weight, bias) in enumerate(self.layers):
            values = values @ weight + bias
            if index < len(self.layers) - 1:
                values = np.maximum(values, 0)
        values = np.where(np.asarray(masks, dtype=bool), values, -1e9)
        values = values - values.max(axis=1, keepdims=True)
        exp = np.exp(values)
        return exp / exp.sum(axis=1, keepdims=True)


def action_index(action: dict) -> int:
    return {"fold": 0, "check": 1, "call": 1, "raise": 2}[action["type"]]


def apply_and_deal(state: dict, action: dict) -> dict:
    state = engine.apply_action(state, action)
    while state["street"] != "showdown" and engine.is_betting_round_complete(state):
        state = engine.deal_next_street(state)
    return state


def unseen_combos(known: list[dict]) -> list[tuple[dict, dict]]:
    seen = {card_index(card) for card in known}
    cards = [card for card in DECK if card_index(card) not in seen]
    return [(cards[i], cards[j]) for i in range(len(cards)) for j in range(i + 1, len(cards))]


def _with_cards(observation: list[float], combos) -> np.ndarray:
    """The same observation for every candidate hand: only the 52 hole-card inputs change."""
    batch = np.repeat(np.asarray(observation, dtype=np.float32)[None, :], len(combos), axis=0)
    batch[:, :52] = 0.0
    rows = np.arange(len(combos))
    batch[rows, [card_index(a) for a, _ in combos]] = 1.0
    batch[rows, [card_index(b) for _, b in combos]] = 1.0
    return batch


@dataclass
class Range:
    combos: list
    weights: np.ndarray  # sums to 1


BOT_ROLLS = np.linspace(0.0125, 0.9875, 40)


def _bot_likelihood(before: dict, other: int, combos: list, action: dict, bot) -> np.ndarray:
    """For each combo: the share of the bot's random rolls with which it makes `action` holding that combo."""
    players = [dict(p) for p in before["players"]]
    out = np.empty(len(combos))
    for i, combo in enumerate(combos):
        players[other] = {**before["players"][other], "holeCards": list(combo)}
        state = {**before, "players": players}
        out[i] = np.mean([bot(state, other, float(roll))["type"] == action["type"] for roll in BOT_ROLLS])
    return out


def opponent_range(state: dict, seat: int, opponent_moves: list[tuple[dict, dict]], net: Net, bot=None) -> Range:
    """The other player's range at `state`. `opponent_moves` holds (state before the move, action) for each move
    the other player made this hand; only public parts of those states and the move itself are read. The moves are
    read as league-v2 would have made them, or, with `bot` (a rule bot from poker_ml.bots), as that bot would."""
    me = state["players"][seat]
    combos = unseen_combos([*me["holeCards"], *state["board"]])
    weights = np.ones(len(combos), dtype=np.float64)
    other = 1 - seat
    for before, action in opponent_moves:
        if bot is not None:
            weights *= np.maximum(_bot_likelihood(before, other, combos, action, bot), MIN_MOVE_PROBABILITY)
            continue
        # Hands that share a card with the board as it was then are still impossible; the combos already exclude
        # every card on the board now, which includes it.
        observation = encode_observation(before, other)
        mask = np.repeat(np.asarray(legal_action_mask(before, other))[None, :], len(combos), axis=0)
        probabilities = net.probabilities(_with_cards(observation, combos), mask)[:, action_index(action)]
        weights *= np.maximum(probabilities, MIN_MOVE_PROBABILITY)
    return Range(combos, weights / weights.sum())


def _settled_net(state: dict, seat: int, start_stack: int) -> int:
    payouts = engine.settle_hand(state)
    return state["players"][seat]["stack"] + payouts[seat] - start_stack


def _with_hands(state: dict, seat: int, other_cards, rng: np.random.Generator) -> dict:
    """The state with the other player's hand set and the undealt cards reshuffled."""
    me = state["players"][seat]
    known = {card_index(c) for c in [*me["holeCards"], *state["board"], *other_cards]}
    deck = [card for card in DECK if card_index(card) not in known]
    order = rng.permutation(len(deck))
    players = [dict(p) for p in state["players"]]
    players[1 - seat] = {**players[1 - seat], "holeCards": list(other_cards)}
    return {**state, "players": players, "deck": [deck[i] for i in order]}


def equity(state: dict, seat: int, hand_range: Range, samples: int, rng: np.random.Generator) -> float:
    """The deciding seat's share of the pot at showdown against the range, ties counting half."""
    me = state["players"][seat]["holeCards"]
    picks = rng.choice(len(hand_range.combos), size=samples, p=hand_range.weights)
    known_board = state["board"]
    total = 0.0
    for pick in picks:
        other = hand_range.combos[pick]
        known = {card_index(c) for c in [*me, *known_board, *other]}
        deck = [card for card in DECK if card_index(card) not in known]
        extra = rng.choice(len(deck), size=5 - len(known_board), replace=False)
        board = [*known_board, *[deck[i] for i in extra]]
        result = engine.compare_hand_values(engine.evaluate_hand([*me, *board]), engine.evaluate_hand([*other, *board]))
        total += 1.0 if result > 0 else 0.5 if result == 0 else 0.0
    return total / samples


def fold_equity(state: dict, seat: int, hand_range: Range, net: Net) -> float | None:
    """How often the other player folds at once to this seat's bet or raise, or None when raising is not legal."""
    raise_action = next((a for a in engine.legal_actions(state, seat) if a["type"] == "raise"), None)
    if raise_action is None:
        return None
    after = engine.apply_action(state, raise_action)
    other = 1 - seat
    if after["currentPlayer"] != other or not engine.legal_actions(after, other):
        return 0.0
    observation = encode_observation(after, other)
    mask = np.repeat(np.asarray(legal_action_mask(after, other))[None, :], len(hand_range.combos), axis=0)
    folds = net.probabilities(_with_cards(observation, hand_range.combos), mask)[:, 0]
    return float((folds * hand_range.weights).sum())


def _play_out(state: dict, net: Net, rng: np.random.Generator, opponent=None, me: int | None = None) -> dict:
    """Both players continue as the network would (sampling its move shares) until the hand is over; with
    `opponent` (a rule bot from poker_ml.bots), the other player continues as that bot instead."""
    while state["street"] != "showdown":
        seat = state["currentPlayer"]
        if opponent is not None and seat != me:
            state = apply_and_deal(state, opponent(state, seat, float(rng.random())))
            continue
        mask = legal_action_mask(state, seat)
        shares = net.probabilities(np.asarray([encode_observation(state, seat)]), np.asarray([mask]))[0]
        index = int(min(np.searchsorted(np.cumsum(shares), rng.random(), side="right"), 2))
        if not mask[index]:
            index = 1
        action = next(a for a in engine.legal_actions(state, seat) if action_index(a) == index)
        state = apply_and_deal(state, action)
    return state


@dataclass
class MoveValues:
    """Average chips at the end of the hand for each legal move (keyed fold, check, call, raise), from `samples`
    shared draws, and each draw's chips, for paired comparisons."""
    mean: dict
    draws: dict
    samples: int

    def best(self) -> str:
        return max(self.mean, key=self.mean.get)

    def gain(self, better: str, worse: str) -> tuple[float, float]:
        """How many chips `better` gains over `worse` on average, with the standard error of that difference."""
        difference = np.asarray(self.draws[better]) - np.asarray(self.draws[worse])
        return float(difference.mean()), float(difference.std(ddof=1) / np.sqrt(len(difference)))


def move_values(state: dict, seat: int, hand_range: Range, net: Net, samples: int, seed: int, opponent=None) -> MoveValues:
    start_stack = state["players"][seat]["stack"] + state["players"][seat]["committed"]
    rng = np.random.default_rng(seed)
    picks = rng.choice(len(hand_range.combos), size=samples, p=hand_range.weights)
    draw_seeds = rng.integers(0, 2**31, size=samples)
    legal = engine.legal_actions(state, seat)
    draws = {action["type"]: [] for action in legal}
    for pick, draw_seed in zip(picks, draw_seeds):
        for action in legal:
            draw_rng = np.random.default_rng(int(draw_seed))  # the same deck and the same later choices for every move
            dealt = _with_hands(state, seat, hand_range.combos[pick], draw_rng)
            final = _play_out(apply_and_deal(dealt, action), net, draw_rng, opponent, seat)
            draws[action["type"]].append(_settled_net(final, seat, start_stack))
    return MoveValues({kind: float(np.mean(values)) for kind, values in draws.items()}, draws, samples)


MADE = {
    "high-card": "no pair yet", "pair": "a pair", "two-pair": "two pair", "three-of-a-kind": "three of a kind",
    "straight": "a straight", "flush": "a flush", "full-house": "a full house", "four-of-a-kind": "four of a kind",
    "straight-flush": "a straight flush",
}
RANGE_WORDS = "against the hands the other player's moves suggest"
DOING = {"fold": "folding", "check": "checking", "call": "calling", "bet": "betting", "raise": "raising"}


def made_hand(state: dict, seat: int) -> str:
    cards = [*state["players"][seat]["holeCards"], *state["board"]]
    if len(cards) < 5:
        first, second = cards[0], cards[1]
        return "a pair" if first["rank"] == second["rank"] else "no pair yet"
    return MADE[engine.evaluate_hand(cards)["category"]]


def pct(share: float) -> str:
    return f"{round(share * 100)}%"


def reason(word: str, made: str, win: float, pot: int, to_call: int, folds: float | None, best: bool = True) -> str:
    """The sentence after the move, from the numbers worked out here. A move these numbers do not explain on their
    own (the values from playing it out chose it) says so plainly instead of inventing a reason: "does best" when it
    was the best when played out, "is about as good as the others" when it was only not clearly worse."""
    hand = f"I have {made} and win about {pct(win)} {RANGE_WORDS}"
    needed = to_call / (pot + to_call) if to_call > 0 else 0.0
    if word == "fold" and to_call > 0 and win < needed:
        return f"{hand}, less than the {pct(needed)} a call needs."
    if word == "call" and win >= needed:
        return f"{hand}, more than the {pct(needed)} a call needs."
    if word == "check" and win < 0.5:
        return f"{hand}, so I take the free card instead of betting."
    if word in ("bet", "raise") and win >= 0.5:
        return f"{hand}, strong enough to put more chips in."
    if word in ("bet", "raise") and folds is not None and folds >= 0.3:
        return (f"I win only about {pct(win)} {RANGE_WORDS}, but they fold about {pct(folds)} of the time "
                f"to a {word} here.")
    return f"Played out many times, {DOING[word]} {'does best' if best else 'is about as good as the others'} here."
