"""Checks the Python move prompt against the TypeScript one the model was trained on (roadmap 5 step 8).

Run from the repository root: python -m unittest discover -s ml/tests -t ml
"""

import json
import unittest
from pathlib import Path

from poker_ml import engine
from poker_ml.llm_prompt import (
    SYSTEM_PROMPT,
    TALK_LINES,
    TALK_PREFIX,
    describe_seat,
    history_line,
    move_words,
    parse_move,
)

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures" / "llm-prompt-v1.json"


class LlmPromptTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fixtures = json.loads(FIXTURES.read_text())

    def test_constants_match(self):
        self.assertEqual(SYSTEM_PROMPT, self.fixtures["systemPrompt"])
        self.assertEqual(TALK_PREFIX, self.fixtures["talkPrefix"])
        self.assertEqual(TALK_LINES, self.fixtures["talkLines"])

    def test_every_prompt_matches(self):
        self.assertGreater(len(self.fixtures["positions"]), 100)
        for position in self.fixtures["positions"]:
            state, history = engine.create_multiway_game(position["seed"], 2), []
            for kind in position["moves"]:
                while engine.is_betting_round_complete(state):
                    state = engine.deal_next_street(state)
                seat = state["currentPlayer"]
                action = next(a for a in engine.legal_actions(state, seat) if a["type"] == kind)
                history.append(history_line(state, seat, action))
                state = engine.apply_action(state, action)
            while engine.is_betting_round_complete(state):
                state = engine.deal_next_street(state)
            self.assertEqual(state["currentPlayer"], position["seat"])
            self.assertEqual(describe_seat(state, position["seat"], history), position["prompt"])
            self.assertEqual([move_words(a, state) for a in engine.legal_actions(state)], position["legal"])

    def test_parse_move_matches(self):
        legal = [{"type": "fold"}, {"type": "call", "amount": 2}, {"type": "raise", "amount": 4}]
        for case in self.fixtures["parseMove"]:
            parsed = parse_move(case["answer"], legal)
            self.assertEqual(parsed["type"] if parsed else None, case["move"], case["answer"])


if __name__ == "__main__":
    unittest.main()
