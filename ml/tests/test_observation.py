"""Checks the Python encoder against the fixtures the TypeScript encoder wrote (roadmap 3.1).

Run from the repository root: python -m unittest discover -s ml/tests -t ml
"""

import json
import unittest
from pathlib import Path

from poker_ml.observation import (
    OBSERVATION_SIZE,
    OBSERVATION_VERSION,
    card_index,
    encode_observation,
    legal_action_mask,
)

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures" / "observation-v1.json"


class ObservationSpecTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fixtures = json.loads(FIXTURES.read_text())

    def test_version_and_size_match(self):
        self.assertEqual(self.fixtures["version"], OBSERVATION_VERSION)
        self.assertEqual(self.fixtures["size"], OBSERVATION_SIZE)

    def test_encodings_are_identical_to_typescript(self):
        for number, case in enumerate(self.fixtures["cases"]):
            with self.subTest(case=number, seats=case["seats"], seed=case["seed"]):
                # Exact equality: both sides do the same IEEE double arithmetic in the same order.
                self.assertEqual(encode_observation(case["state"], case["playerIndex"]), case["observation"])

    def test_masks_are_identical_to_typescript(self):
        for number, case in enumerate(self.fixtures["cases"]):
            with self.subTest(case=number):
                self.assertEqual(legal_action_mask(case["state"], case["playerIndex"]), case["mask"])

    def test_cover_every_table_size_and_street(self):
        cases = self.fixtures["cases"]
        self.assertEqual({c["seats"] for c in cases}, {2, 3, 6, 8})
        self.assertEqual({c["state"]["street"] for c in cases}, {"preflop", "flop", "turn", "river"})
        self.assertIn([1, 1, 0], [c["mask"] for c in cases])

    def test_card_indexes_cover_the_deck_once(self):
        suits = ("clubs", "diamonds", "hearts", "spades")
        indexes = sorted(card_index({"rank": r, "suit": s}) for r in range(2, 15) for s in suits)
        self.assertEqual(indexes, list(range(52)))

    def test_rejects_showdown(self):
        state = dict(self.fixtures["cases"][0]["state"], street="showdown")
        with self.assertRaises(ValueError):
            encode_observation(state, 0)


if __name__ == "__main__":
    unittest.main()
