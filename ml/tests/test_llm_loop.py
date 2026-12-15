"""The language model's self-play loop without a model: a fake one answers (roadmap 5 step 8).

Run from the repository root: python -m unittest discover -s ml/tests -t ml
"""

import re
import unittest

import numpy as np

from llm.loop import (
    NETWORK, arena, duplicate, interval, label_hand, label_summary, legal_share, per_deal, play, play_pairings,
    replay, rule_agents,
)
from llm.train_cycle import answer_move, move_reward, shape_reward
from poker_ml import engine
from poker_ml.llm_prompt import card_label
from poker_ml.llm_values import Net


class FakeLlm:
    """Answers by a fixed rule from the prompt; every fourth answer is nonsense, to test the fallback."""

    def __init__(self, style: str):
        self.style, self.asked = style, []

    def moves(self, prompts):
        answers = []
        for prompt in prompts:
            self.asked.append(prompt)
            legal = re.search(r"Legal moves: (.*)\.", prompt).group(1)
            if len(self.asked) % 4 == 0:
                answers.append("<think>")
            elif self.style == "raise" and ("raise" in legal or "bet" in legal):
                answers.append(("Raise" if "raise" in legal else "Bet") + "\nStrong.")
            else:
                answers.append(("Call" if "call" in legal else "Check") + "\nFine.")
        return answers


class LoopTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.net = Net(NETWORK)
        cls.agents = rule_agents(cls.net)

    def test_hands_replay_to_the_same_result_and_prompts_show_only_own_cards(self):
        fake = FakeLlm("call")
        records = play(play_pairings(0, 12, "fake"), self.agents, {"fake": fake})
        self.assertEqual(len(records), 12)
        self.assertTrue(any(r["agents"] == ["fake", "fake"] for r in records))
        for record in records:
            self.assertEqual(sum(record["net"]), 0)
            state = None
            for state, seat, history, _, move in replay(record):
                legal = engine.legal_actions(state, seat)
                self.assertIn(move["action"], legal)
            final = engine.apply_action(state, record["moves"][-1]["action"])
            while final["street"] != "showdown" and engine.is_betting_round_complete(final):
                final = engine.deal_next_street(final)
            payouts = engine.settle_hand(final)
            self.assertEqual([p["stack"] + payouts[i] - 200 for i, p in enumerate(final["players"])], record["net"])
        for prompt in fake.asked:
            own = re.search(r"Your cards: (\S+) (\S+)\.", prompt).groups()
            self.assertEqual(prompt.count("Your cards"), 1)
            self.assertEqual(len(own), 2)
        good, total = legal_share(records, "fake")
        self.assertEqual(total, len(fake.asked))
        self.assertLess(good, total)  # the nonsense answers were caught and replaced

    def test_the_question_never_holds_the_other_players_cards(self):
        records = play(play_pairings(0, 6, "fake"), self.agents, {"fake": FakeLlm("raise")})
        from poker_ml.llm_prompt import describe_seat
        for record in records:
            for state, seat, history, _, _ in replay(record):
                text = describe_seat(state, seat, history)
                mine = {card_label(c) for c in state["players"][seat]["holeCards"]}
                theirs = {card_label(c) for c in state["players"][1 - seat]["holeCards"]} - mine
                for label in theirs:
                    self.assertNotRegex(text, rf"\b{label}\b")

    def test_labels_pick_a_legal_move_and_explain_it_with_the_computed_numbers(self):
        records = play(play_pairings(1, 6, "fake"), self.agents, {"fake": FakeLlm("raise")})
        examples = [e for r in records for e in label_hand({"record": r, "learners": ["fake"], "samples": 24})]
        self.assertGreater(len(examples), 5)
        for example in examples:
            answer = example["messages"][2]["content"].split("\n")
            self.assertEqual(len(answer), 3)
            self.assertTrue(answer[2].startswith("Says: "))
            self.assertIn(example["target"], example["values"])
            if example["changed"]:
                self.assertGreater(example["gain"], max(2 * example["error"], 0.25) - 1e-9)
            if "win about" in answer[1]:
                self.assertIn(f"{round(example['equity'] * 100)}%", answer[1])
        summary = label_summary(examples)
        self.assertEqual(summary["decisions"], len(examples))
        self.assertGreater(summary["illegalOwn"], 0)

    def test_arena_measures_both_on_the_same_deals(self):
        llms = {"a": FakeLlm("raise"), "b": FakeLlm("call")}
        report = arena("a", "b", 6, self.agents, llms, {})
        self.assertEqual(len(report["references"]), 3)
        self.assertEqual(len(report["checks"]), 6)
        self.assertEqual(len(report["pooledGain"]), 3)
        self.assertIsInstance(report["promoted"], bool)
        self.assertEqual(len(duplicate("a", "b", 3, 10)), 6)
        values = per_deal([{"seed": 1, "agents": ["a", "b"], "net": [4, -4]}, {"seed": 1, "agents": ["b", "a"], "net": [2, -2]}], "a")
        self.assertEqual(values.tolist(), [1.0])
        self.assertEqual(interval(np.asarray([1.0, 1.0])), [1.0, 1.0, 1.0])

    def test_rewards(self):
        prompt = "Legal moves: fold, call 2, raise 4.\nAnswer with one legal move"
        values = {"fold": -2.0, "call": 1.0, "raise": 0.5}
        self.assertEqual(answer_move("Call 2\nwhy", prompt), "call")
        self.assertIsNone(answer_move("Check", prompt))
        self.assertEqual(move_reward("Call 2", prompt, values), 0.0)
        self.assertAlmostEqual(move_reward("Raise 4", prompt, values), -0.5 / 3)
        self.assertEqual(move_reward("nonsense", prompt, values), -1.0)
        self.assertEqual(shape_reward("Call 2\nI win about 40% here.\nSays: I'll call."), 0.2)
        self.assertEqual(shape_reward("Call 2\nI win about 40% here.\nSays: I have two kings."), 0.0)


class RangeTest(unittest.TestCase):
    def test_a_raise_by_the_calculator_means_a_strong_hand(self):
        from poker_ml.bots import BOTS, hand_strength
        from poker_ml.llm_values import Net, opponent_range
        net = Net(NETWORK)
        state = engine.create_multiway_game(7, 2)
        seat = state["currentPlayer"]
        raise_ = next(a for a in engine.legal_actions(state, seat) if a["type"] == "raise")
        after = engine.apply_action(state, raise_)
        me = 1 - seat
        both = opponent_range(after, me, [(state, raise_)], net)
        calc = opponent_range(after, me, [(state, raise_)], net, BOTS["probability"])

        def strong_share(r):
            strong = [hand_strength({"players": [{"holeCards": list(c)}]}, 0) >= 0.62 for c in r.combos]
            return float(r.weights[np.asarray(strong)].sum())
        self.assertGreater(strong_share(calc), 0.5)
        self.assertGreater(strong_share(calc), strong_share(both))


class PrecisionTest(unittest.TestCase):
    def test_compare_counts_agreement_and_legality(self):
        from llm.compare_precision import compare
        prompt = "Legal moves: fold, call 2, raise 4."
        rows = [{"prompt": prompt, "answer": "Call 2"}, {"prompt": prompt, "answer": "Raise 4"}, {"prompt": prompt, "answer": "huh"}]
        result = compare(rows, ["Call 2", "Call 2", "Fold"])
        self.assertEqual((result["sameMove"], result["legal4bit"], result["legal16bit"]), (1, 2, 3))
        self.assertEqual(result["changes16to4"], {"call -> raise": 1, "fold -> None": 1})


class CurveTest(unittest.TestCase):
    def test_agreement_counts_legal_and_same_moves(self):
        from llm.learning_curve import agreement
        prompt = "Legal moves: fold, call 2, raise 4."
        result = agreement([prompt] * 3, ["Call 2\nwhy", "Raise 4\nwhy", "Fold\nwhy"], ["Call 2\nx", "Check\nx", "Raise 4\nx"])
        self.assertEqual(result, {"positions": 3, "legal": 2, "sameMove": 1})


if __name__ == "__main__":
    unittest.main()


class CodeVersionTest(unittest.TestCase):
    def test_records_the_commit(self):
        from llm.loop import code_version
        version = code_version()
        self.assertEqual(set(version), {"commit", "uncommittedChanges"})
        self.assertTrue(version["commit"] is None or len(version["commit"]) == 40)

    def test_refuses_without_a_clean_checkout_unless_allowed(self):
        from unittest import mock
        import llm.loop as loop
        with mock.patch.object(loop, "code_version", return_value={"commit": None, "uncommittedChanges": None}):
            with self.assertRaises(SystemExit):
                loop.checked_code_version(False)
            self.assertTrue(loop.checked_code_version(True)["allowedUncommitted"])
        clean = {"commit": "a" * 40, "uncommittedChanges": False}
        with mock.patch.object(loop, "code_version", return_value=dict(clean)):
            self.assertFalse(loop.checked_code_version(False)["allowedUncommitted"])

