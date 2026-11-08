#!/usr/bin/env python3
"""Generate committed reference fixtures using the pinned, dev-only PokerKit."""

from __future__ import annotations

import json
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path

try:
    from pokerkit import StandardHighHand
except ModuleNotFoundError as error:
    if error.name != "pokerkit":
        raise
    raise SystemExit(
        "PokerKit is not installed. Run: "
        "python3 -m pip install -r scripts/requirements-fixtures.txt"
    ) from error

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "fixtures" / "poker-engine-fixtures.json"
PINNED_POKERKIT_VERSION = "0.7.7"

RANK_LABELS = {
    2: "2",
    3: "3",
    4: "4",
    5: "5",
    6: "6",
    7: "7",
    8: "8",
    9: "9",
    10: "T",
    11: "J",
    12: "Q",
    13: "K",
    14: "A",
}
SUIT_LABELS = {"clubs": "c", "diamonds": "d", "hearts": "h", "spades": "s"}
CATEGORY_LABELS = {
    "High card": "high-card",
    "One pair": "pair",
    "Two pair": "two-pair",
    "Three of a kind": "three-of-a-kind",
    "Straight": "straight",
    "Flush": "flush",
    "Full house": "full-house",
    "Four of a kind": "four-of-a-kind",
    "Straight flush": "straight-flush",
}
CATEGORY_SCORES = {
    "high-card": 0,
    "pair": 1,
    "two-pair": 2,
    "three-of-a-kind": 3,
    "straight": 4,
    "flush": 5,
    "full-house": 6,
    "four-of-a-kind": 7,
    "straight-flush": 8,
}

HAND_CASES = [
    {
        "name": "high-card-kickers",
        "cards": [
            {"rank": 14, "suit": "spades"},
            {"rank": 13, "suit": "diamonds"},
            {"rank": 9, "suit": "hearts"},
            {"rank": 7, "suit": "clubs"},
            {"rank": 3, "suit": "diamonds"},
        ],
        "expected": {"category": "high-card", "score": 0, "tiebreakers": [14, 13, 9, 7, 3]},
    },
    {
        "name": "one-pair-kickers",
        "cards": [
            {"rank": 14, "suit": "spades"},
            {"rank": 14, "suit": "clubs"},
            {"rank": 13, "suit": "diamonds"},
            {"rank": 9, "suit": "hearts"},
            {"rank": 3, "suit": "diamonds"},
        ],
        "expected": {"category": "pair", "score": 1, "tiebreakers": [14, 13, 9, 3]},
    },
    {
        "name": "two-pair-kicker",
        "cards": [
            {"rank": 14, "suit": "spades"},
            {"rank": 14, "suit": "clubs"},
            {"rank": 13, "suit": "diamonds"},
            {"rank": 13, "suit": "hearts"},
            {"rank": 3, "suit": "diamonds"},
        ],
        "expected": {"category": "two-pair", "score": 2, "tiebreakers": [14, 13, 3]},
    },
    {
        "name": "three-of-a-kind-kickers",
        "cards": [
            {"rank": 14, "suit": "spades"},
            {"rank": 14, "suit": "clubs"},
            {"rank": 14, "suit": "diamonds"},
            {"rank": 13, "suit": "hearts"},
            {"rank": 3, "suit": "diamonds"},
        ],
        "expected": {"category": "three-of-a-kind", "score": 3, "tiebreakers": [14, 13, 3]},
    },
    {
        "name": "wheel-straight",
        "cards": [
            {"rank": 14, "suit": "spades"},
            {"rank": 2, "suit": "clubs"},
            {"rank": 3, "suit": "diamonds"},
            {"rank": 4, "suit": "hearts"},
            {"rank": 5, "suit": "spades"},
        ],
        "expected": {"category": "straight", "score": 4, "tiebreakers": [5]},
    },
    {
        "name": "flush-kickers",
        "cards": [
            {"rank": 14, "suit": "spades"},
            {"rank": 11, "suit": "spades"},
            {"rank": 9, "suit": "spades"},
            {"rank": 5, "suit": "spades"},
            {"rank": 3, "suit": "spades"},
        ],
        "expected": {"category": "flush", "score": 5, "tiebreakers": [14, 11, 9, 5, 3]},
    },
    {
        "name": "best-five-full-house",
        "cards": [
            {"rank": 14, "suit": "spades"},
            {"rank": 14, "suit": "clubs"},
            {"rank": 10, "suit": "hearts"},
            {"rank": 10, "suit": "clubs"},
            {"rank": 10, "suit": "diamonds"},
            {"rank": 2, "suit": "spades"},
            {"rank": 3, "suit": "spades"},
        ],
        "expected": {"category": "full-house", "score": 6, "tiebreakers": [10, 14]},
    },
    {
        "name": "four-of-a-kind-kicker",
        "cards": [
            {"rank": 14, "suit": "spades"},
            {"rank": 14, "suit": "clubs"},
            {"rank": 14, "suit": "diamonds"},
            {"rank": 14, "suit": "hearts"},
            {"rank": 13, "suit": "spades"},
        ],
        "expected": {"category": "four-of-a-kind", "score": 7, "tiebreakers": [14, 13]},
    },
    {
        "name": "straight-flush",
        "cards": [
            {"rank": 14, "suit": "spades"},
            {"rank": 13, "suit": "spades"},
            {"rank": 12, "suit": "spades"},
            {"rank": 11, "suit": "spades"},
            {"rank": 10, "suit": "spades"},
        ],
        "expected": {"category": "straight-flush", "score": 8, "tiebreakers": [14]},
    },
]

# These are project-policy examples, not claims about PokerKit's payout convention.
SETTLEMENT_CASES = [
    {
        "name": "odd-chip-clockwise",
        "button": 0,
        "contributions": [
            {"amount": 5, "folded": False},
            {"amount": 5, "folded": False},
            {"amount": 3, "folded": False},
        ],
        "winnersByPot": [[0, 1], [0, 1]],
        "expectedPots": [
            {"amount": 9, "eligiblePlayers": [0, 1, 2]},
            {"amount": 4, "eligiblePlayers": [0, 1]},
        ],
        "expectedPayouts": [6, 7, 0],
    },
    {
        "name": "folded-contribution-remains-in-pot",
        "button": 1,
        "contributions": [
            {"amount": 10, "folded": True},
            {"amount": 10, "folded": False},
            {"amount": 4, "folded": False},
        ],
        "winnersByPot": [[1], [1]],
        "expectedPots": [
            {"amount": 12, "eligiblePlayers": [1, 2]},
            {"amount": 12, "eligiblePlayers": [1]},
        ],
        "expectedPayouts": [0, 24, 0],
    },
]


def pokerkit_card(card: dict[str, object]) -> str:
    return f"{RANK_LABELS[int(card['rank'])]}{SUIT_LABELS[str(card['suit'])]}"


def canonical_cards(expected: dict[str, object]) -> list[dict[str, object]]:
    category = str(expected["category"])
    tiebreakers = expected["tiebreakers"]
    if not isinstance(tiebreakers, list) or any(type(rank) is not int for rank in tiebreakers):
        raise ValueError(f"Tie-breakers must be a list of integer ranks for {category}")
    lengths = {
        "high-card": 5,
        "pair": 4,
        "two-pair": 3,
        "three-of-a-kind": 3,
        "straight": 1,
        "flush": 5,
        "full-house": 2,
        "four-of-a-kind": 2,
        "straight-flush": 1,
    }
    if category not in lengths or len(tiebreakers) != lengths[category]:
        raise ValueError(f"Invalid tie-breaker count for {category}")
    if any(rank < 2 or rank > 14 for rank in tiebreakers):
        raise ValueError(f"Invalid tie-breaker rank for {category}")
    descending = (
        tiebreakers if category in ("high-card", "flush") else
        tiebreakers[:2] if category == "two-pair" else
        tiebreakers[1:] if category in ("pair", "three-of-a-kind") else []
    )
    if any(left <= right for left, right in zip(descending, descending[1:])):
        raise ValueError(f"Tie-breakers are not in descending rank order for {category}")
    if category in ("straight", "straight-flush") and tiebreakers[0] < 5:
        raise ValueError(f"Invalid straight high card for {category}")
    if category == "high-card":
        ranks = tiebreakers
        suits = ["clubs", "diamonds", "hearts", "spades", "clubs"]
    elif category == "pair":
        pair, *kickers = tiebreakers
        ranks = [pair, pair, *kickers]
        suits = ["clubs", "diamonds", "hearts", "spades", "clubs"]
    elif category == "two-pair":
        high_pair, low_pair, kicker = tiebreakers
        ranks = [high_pair, high_pair, low_pair, low_pair, kicker]
        suits = ["clubs", "diamonds", "hearts", "spades", "clubs"]
    elif category == "three-of-a-kind":
        trips, *kickers = tiebreakers
        ranks = [trips, trips, trips, *kickers]
        suits = ["clubs", "diamonds", "hearts", "spades", "clubs"]
    elif category in ("straight", "straight-flush"):
        high_card = tiebreakers[0]
        ranks = (
            [14, 2, 3, 4, 5]
            if high_card == 5
            else list(range(high_card - 4, high_card + 1))
        )
        suits = ["spades"] * 5 if category == "straight-flush" else [
            "clubs", "diamonds", "hearts", "spades", "clubs"
        ]
    elif category == "flush":
        ranks = tiebreakers
        suits = ["spades"] * 5
    elif category == "full-house":
        trips, pair = tiebreakers
        ranks = [trips, trips, trips, pair, pair]
        suits = ["clubs", "diamonds", "hearts", "spades", "clubs"]
    elif category == "four-of-a-kind":
        quads, kicker = tiebreakers
        ranks = [quads, quads, quads, quads, kicker]
        suits = ["clubs", "diamonds", "hearts", "spades", "clubs"]
    else:
        raise ValueError(f"Unsupported fixture hand category: {category}")

    return [{"rank": rank, "suit": suit} for rank, suit in zip(ranks, suits, strict=True)]


def verify_and_annotate_hand(case: dict[str, object]) -> dict[str, object]:
    cards = case["cards"]
    expected = case["expected"]
    assert isinstance(cards, list) and isinstance(expected, dict)
    if not 5 <= len(cards) <= 7:
        raise ValueError(f"{case['name']}: expected five to seven cards")

    encoded = "".join(pokerkit_card(card) for card in cards)
    hand = StandardHighHand.from_game(encoded[:4], encoded[4:])
    label = hand.entry.label.value
    category = CATEGORY_LABELS.get(label)
    if category != expected["category"]:
        raise ValueError(
            f"{case['name']}: PokerKit classified {label!r}, "
            f"but fixture expects {expected['category']!r}"
        )
    if expected["score"] != CATEGORY_SCORES[category]:
        raise ValueError(f"{case['name']}: score does not match the PokerKit category")
    canonical = "".join(pokerkit_card(card) for card in canonical_cards(expected))
    expected_hand = StandardHighHand(canonical)
    # Equal lookup indexes represent the same PokerKit hand rank and tie-breakers.
    if hand.entry.index != expected_hand.entry.index:
        raise ValueError(
            f"{case['name']}: PokerKit rank does not match the fixture's "
            f"tie-breakers {expected['tiebreakers']!r}"
        )
    return {
        **case,
        "expected": {
            "category": category,
            "score": CATEGORY_SCORES[category],
            "tiebreakers": expected["tiebreakers"],
        },
        "verifiedBy": f"PokerKit {PINNED_POKERKIT_VERSION}",
    }


def main() -> None:
    try:
        installed = version("pokerkit")
    except PackageNotFoundError as error:
        raise SystemExit(
            "PokerKit is not installed. Run: "
            "python3 -m pip install -r scripts/requirements-fixtures.txt"
        ) from error
    if installed != PINNED_POKERKIT_VERSION:
        raise SystemExit(
            f"Expected PokerKit {PINNED_POKERKIT_VERSION}, found {installed}. "
            "Use the pinned requirements file to regenerate fixtures."
        )

    fixture = {
        "fixtureSchemaVersion": 1,
        "reference": {
            "handEvaluation": f"PokerKit {PINNED_POKERKIT_VERSION}",
            "settlement": "Project-owned side-pot and clockwise odd-chip policy",
            "runtimePolicy": "Generated JSON is committed; Python/PokerKit is never a runtime dependency.",
            "regeneration": "python3 -m pip install -r scripts/requirements-fixtures.txt && npm run fixtures:generate",
        },
        "handEvaluations": [verify_and_annotate_hand(case) for case in HAND_CASES],
        "settlements": SETTLEMENT_CASES,
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(f"{json.dumps(fixture, indent=2)}\n", encoding="utf-8")
    print(f"Wrote {OUTPUT.relative_to(ROOT)} using PokerKit {installed}")


if __name__ == "__main__":
    main()
