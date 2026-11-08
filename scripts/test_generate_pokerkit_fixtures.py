import copy
import importlib.util
import os
import subprocess
import sys
import unittest
from pathlib import Path


class FixtureGeneratorSetupTest(unittest.TestCase):
    def test_missing_pokerkit_explains_how_to_install_it(self) -> None:
        script = Path(__file__).with_name("generate_pokerkit_fixtures.py")
        environment = os.environ.copy()
        environment.pop("PYTHONPATH", None)
        result = subprocess.run(
            [sys.executable, "-S", str(script)],
            text=True,
            capture_output=True,
            check=False,
            env=environment,
        )
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("python3 -m pip install -r scripts/requirements-fixtures.txt", result.stderr)
        self.assertNotIn("Traceback", result.stderr)


@unittest.skipUnless(importlib.util.find_spec("pokerkit"), "PokerKit is optional")
class FixtureGeneratorVerificationTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        import generate_pokerkit_fixtures

        cls.generator = generate_pokerkit_fixtures

    def test_rejects_reordered_kickers_and_wrong_score(self) -> None:
        case = copy.deepcopy(self.generator.HAND_CASES[0])
        case["expected"]["tiebreakers"][1:3] = reversed(case["expected"]["tiebreakers"][1:3])
        with self.assertRaisesRegex(ValueError, "descending rank order"):
            self.generator.verify_and_annotate_hand(case)
        case = copy.deepcopy(self.generator.HAND_CASES[0])
        case["expected"]["score"] = 1
        with self.assertRaisesRegex(ValueError, "score does not match"):
            self.generator.verify_and_annotate_hand(case)

    def test_accepts_two_pair_with_kicker_higher_than_the_pairs(self) -> None:
        cards = self.generator.canonical_cards({
            "category": "two-pair",
            "tiebreakers": [9, 2, 14],
        })
        self.assertEqual([card["rank"] for card in cards], [9, 9, 2, 2, 14])

    def test_rejects_malformed_tiebreakers(self) -> None:
        cases = [
            ("high-card", [14, 13, 9, 7], "count"),
            ("pair", [14, 13, 9, 1], "rank"),
            ("two-pair", [2, 9, 14], "descending rank order"),
            ("three-of-a-kind", [10, 3, 13], "descending rank order"),
            ("straight", [4], "straight high card"),
            ("flush", [14, 11, 9, 9, 3], "descending rank order"),
            ("full-house", [10], "count"),
            ("four-of-a-kind", [14, 15], "rank"),
            ("straight-flush", [2], "straight high card"),
            ("high-card", [14.5, 13, 9, 7, 3], "integer ranks"),
            ("high-card", ["14", 13, 9, 7, 3], "integer ranks"),
            ("straight", [True], "integer ranks"),
        ]
        for category, tiebreakers, message in cases:
            with self.subTest(category=category):
                with self.assertRaisesRegex(ValueError, message):
                    self.generator.canonical_cards({
                        "category": category,
                        "tiebreakers": tiebreakers,
                    })


if __name__ == "__main__":
    unittest.main()
