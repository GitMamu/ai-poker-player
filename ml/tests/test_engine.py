"""Checks the Python engine port against the TypeScript engine (roadmap 3.2).

The fixtures are written by the TypeScript engine (npm run engine:py-fixtures). Run from the repository
root: python -m unittest discover -s ml/tests -t ml
"""

import hashlib
import json
import unittest
from pathlib import Path

from poker_ml import engine
from poker_ml.observation import SUITS

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures" / "engine-v1.json"


def card(index: int) -> dict:
    return {"rank": index // 4 + 2, "suit": SUITS[index % 4]}


def card_index(c: dict) -> int:
    return (c["rank"] - 2) * 4 + SUITS.index(c["suit"])


def digest(state: dict) -> str:
    text = json.dumps(state, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(text.encode()).hexdigest()[:16]


def play_scripted_hand(seed, seats, stack, big_blind):
    """The same scripted player as playScriptedHand in scripts/engine-py-fixtures.ts."""
    random = engine.mulberry32(engine.hash_seed(seed, "actions"))
    state = engine.create_multiway_game(seed, seats, stack, big_blind)
    digests, actions = [digest(state)], []
    while state["street"] != "showdown":
        if engine.is_betting_round_complete(state):
            state = engine.deal_next_street(state)
            actions.append("deal")
        else:
            legal = engine.legal_actions(state)
            others = [a for a in legal if a["type"] != "fold"]
            action = legal[0] if random() < 0.1 or not others else others[int(random() * len(others))]
            state = engine.apply_action(state, action)
            actions.append(action["type"])
        digests.append(digest(state))
    return state, actions, digests


class EngineParityTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.f = json.loads(FIXTURES.read_text())

    def test_hash_seed(self):
        for case in self.f["hashes"]:
            with self.subTest(**case):
                self.assertEqual(engine.hash_seed(case["seed"], case["path"]), case["hash"])

    def test_random_streams(self):
        for case in self.f["streams"]:
            random = engine.mulberry32(case["seed"])
            self.assertEqual([random() for _ in case["values"]], case["values"])

    def test_shuffles(self):
        for case in self.f["shuffles"]:
            deck = engine.shuffle_deck(engine.create_deck(), case["seed"])
            self.assertEqual([card_index(c) for c in deck], case["deck"])

    def test_hand_ranking(self):
        for number, case in enumerate(self.f["hands"]):
            with self.subTest(hand=number):
                value = engine.evaluate_hand([card(i) for i in case["cards"]])
                self.assertEqual((value["score"], value["tiebreakers"]), (case["score"], case["tiebreakers"]))

    def test_reference_ranking_matches_typescript_too(self):
        for case in self.f["hands"]:
            value = engine.evaluate_hand_reference([card(i) for i in case["cards"]])
            self.assertEqual((value["score"], value["tiebreakers"]), (case["score"], case["tiebreakers"]))

    def test_fast_ranking_equals_the_reference_on_random_hands(self):
        random = engine.mulberry32(2026)
        for number in range(20_000):
            deck = engine.shuffle_deck(engine.create_deck(), int(random() * 2**32))
            cards = deck[: 5 + number % 3]
            self.assertEqual(engine.evaluate_hand(cards), engine.evaluate_hand_reference(cards), cards)

    def test_whole_hands_match_state_by_state(self):
        for case in self.f["games"]:
            with self.subTest(seed=case["seed"], seats=case["seats"], stack=case["stack"]):
                state, actions, digests = play_scripted_hand(case["seed"], case["seats"], case["stack"], case["bigBlind"])
                self.assertEqual(actions, case["actions"])
                self.assertEqual(digests, case["digests"])
                contributions = [{"amount": p["committed"], "folded": p["folded"]} for p in state["players"]]
                pots = engine.build_side_pots(contributions)
                self.assertEqual(pots, case["pots"])
                self.assertEqual([engine.showdown(state, p["eligiblePlayers"]) for p in pots], case["winners"])
                self.assertEqual(engine.settle_hand(state), case["payouts"])

    def test_rejects_illegal_actions(self):
        state = engine.create_multiway_game(1, 3)
        with self.assertRaises(ValueError):
            engine.apply_action(state, {"type": "check"})  # the big blind must be called
        with self.assertRaises(ValueError):
            engine.apply_action(state, {"type": "raise", "amount": 1})


if __name__ == "__main__":
    unittest.main()
