"""The Python bots make the same moves as the TypeScript bots (roadmap 3.4).

Run: python -m unittest discover -s ml/tests -t ml
"""

import json
import unittest
from pathlib import Path

from poker_ml.bots import BOTS, as_policy, hand_strength
from poker_ml.env import HoldemEnv

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures"


class BotParityTest(unittest.TestCase):
    def test_same_moves_as_typescript(self):
        bots = json.loads((FIXTURES / "bots-v1.json").read_text())
        states = json.loads((FIXTURES / bots["observationFixture"]).read_text())["cases"]
        self.assertEqual(set(bots["cases"][0]["moves"]), set(BOTS))
        for case in bots["cases"]:
            item = states[case["case"]]
            for name, expected in case["moves"].items():
                with self.subTest(case=case["case"], bot=name):
                    self.assertEqual(BOTS[name](item["state"], item["playerIndex"], case["roll"])["type"], expected)

    def test_moves_differ_between_bots(self):
        # The fixtures would prove little if every bot made the same move everywhere.
        bots = json.loads((FIXTURES / "bots-v1.json").read_text())
        distinct = {tuple(sorted(set(c["moves"].values()))) for c in bots["cases"]}
        self.assertGreater(len(distinct), 2)

    def test_play_whole_hands_as_training_opponents(self):
        for seats in (2, 3, 6, 8):
            opponents = [as_policy(BOTS[name]) for name in list(BOTS)[: seats - 1]] + [as_policy(BOTS["champion"])] * max(0, seats - 1 - len(BOTS))
            env = HoldemEnv(seats, opponents)
            for seed in range(1, 30):
                step = env.reset(seed)
                while not step.done:
                    step = env.step(1)
                self.assertEqual(sum(env.net_chips()), 0)

    def test_hand_strength(self):
        state = {"players": [{"holeCards": [{"rank": 14, "suit": "spades"}, {"rank": 14, "suit": "hearts"}]}]}
        self.assertEqual(hand_strength(state, 0), 1)


if __name__ == "__main__":
    unittest.main()
