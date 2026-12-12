import unittest

from poker_ml.loop import decision, default_seed, name_from_folder, next_name, render_log


def gate(*passed):
    return {"checks": [{"rule": f"rule {i}", "passed": p} for i, p in enumerate(passed)], "deals": 2000, "seed": 81_000_000,
            "champion": "league-v2", "vsChampion": {"2": [0.04, 0.27], "3": [-0.08, 0.14], "6": [-0.04, 0.1]},
            "vsRuleBased": {"2": [0.5, 0.8], "3": [0.6, 1.0], "6": [0.5, 1.0]}, "vsHall": {"thinker": [0.13, 0.42]}}


class LoopTest(unittest.TestCase):
    def test_names_count_up_from_the_highest(self):
        self.assertEqual(next_name(set()), "auto-v1")
        self.assertEqual(next_name({"league-v2", "auto-v1", "auto-v3"}), "auto-v4")
        self.assertEqual(next_name({"auto-vx", "auto-v2b"}), "auto-v1")

    def test_seed_is_one_above_the_highest_used_from_the_same_champion(self):
        runs = [{"champion": "league-v2", "seed": 1}, {"champion": "evolved-v1", "seed": 9}, {"champion": "league-v2", "seed": 2}]
        self.assertEqual(default_seed(runs, "league-v2"), 3)
        self.assertEqual(default_seed(runs, "auto-v1"), 1)
        # An explicit seed is never handed out again.
        self.assertEqual(default_seed([{"champion": "league-v2", "seed": 2}], "league-v2"), 3)

    def test_folder_names(self):
        self.assertEqual(name_from_folder("2026-12-12-auto-v3"), "auto-v3")
        self.assertIsNone(name_from_folder("notes"))

    def test_decision_lists_the_failed_rules(self):
        self.assertEqual(decision(gate(True, False, False), True),
                         {"promoted": False, "outcome": "not promoted", "reasons": ["rule 1", "rule 2"]})
        self.assertTrue(decision(gate(True, True), True)["promoted"])
        self.assertFalse(decision(gate(True, True), False)["promoted"])

    def test_log_shows_the_decision_and_the_numbers(self):
        record = {"id": "2026-12-12-auto-v1", "started": "2026-12-12T10:00:00Z", "commit": "abc1234", "dirty": False,
                  "champion": "league-v2", "candidate": "auto-v1", "seed": 1,
                  "decision": decision(gate(True, False), True),
                  "steps": [{"name": "train", "command": "python ml/train_league.py", "seconds": 300, "result": "ok"}],
                  "gate": gate(True, False), "settingsJson": "{}"}
        text = render_log(record)
        self.assertIn("**Decision:** not promoted", text)
        self.assertIn("failed: rule 1", text)
        self.assertIn("| thinker (hall of fame) | +0.13 to +0.42 | | |", text)
        self.assertIn("| league-v2 (champion) | +0.04 to +0.27 | -0.08 to +0.14 | -0.04 to +0.10 |", text)

    def test_log_compares_the_critique(self):
        summary = lambda model, rate: {"model": model, "decisions": 1000, "mistakes": 25, "mistakesPer100": rate, "chipsLostPer100": 7.5}
        record = {"id": "x", "started": "s", "commit": "c", "dirty": False, "champion": "league-v2", "candidate": "auto-v2",
                  "seed": 1, "decision": decision(gate(True), True), "steps": [], "gate": None, "settingsJson": "{}",
                  "critique": {"champion": summary("league-v2", 2.5), "candidate": summary("auto-v2", 1.8),
                               "trainedOn": summary("league-v2", 2.4)}}
        text = render_log(record)
        self.assertNotIn("also learned", text)  # no train step ran
        record["steps"] = [{"name": "train", "command": "x", "seconds": 1, "result": "ok"}]
        self.assertIn("also learned the better move in 25 mistakes", render_log(record))
        record["critique"] = {"champion": summary("league-v2", 2.5), "candidateError": "the candidate's critique gave no result"}
        self.assertIn("the candidate's critique gave no result", render_log(record))
        self.assertIn("| league-v2 (champion) | 1000 | 2.50 | 7.50 |", text)
        self.assertIn("| auto-v2 (candidate) | 1000 | 1.80 | 7.50 |", text)


if __name__ == "__main__":
    unittest.main()


class GateOutcomeTest(unittest.TestCase):
    """The loop reads the gate's exit code and record together (autonomous_loop.gate_outcome)."""

    def setUp(self):
        import json
        import tempfile
        from pathlib import Path

        import autonomous_loop

        self.loop = autonomous_loop
        self.folder = Path(tempfile.mkdtemp())
        self.gate_file = self.folder / "auto-v9.gate.json"
        self.hall = self.folder / "hall.json"
        self.hall.write_text(json.dumps({"members": [{"name": "league-v2"}]}))
        self.old_hall, autonomous_loop.HALL = autonomous_loop.HALL, self.hall
        self.json = json

    def tearDown(self):
        self.loop.HALL = self.old_hall

    def write_gate(self, *passed):
        record = gate(*passed)
        record["passed"] = all(passed)
        self.gate_file.write_text(self.json.dumps(record))

    def test_a_crash_with_no_record_is_an_error(self):
        _, result = self.loop.gate_outcome(1, self.gate_file, "auto-v9", promote=True)
        self.assertEqual(result["outcome"], "stopped by an error")

    def test_a_failed_model_is_a_decision(self):
        self.write_gate(True, False)
        _, result = self.loop.gate_outcome(1, self.gate_file, "auto-v9", promote=True)
        self.assertEqual(result["outcome"], "not promoted")

    def test_a_passed_model_whose_promotion_failed_is_an_error(self):
        self.write_gate(True, True)
        _, result = self.loop.gate_outcome(1, self.gate_file, "auto-v9", promote=True)
        self.assertEqual(result["outcome"], "stopped by an error")

    def test_promoted_only_if_it_joined_the_hall(self):
        self.write_gate(True, True)
        _, result = self.loop.gate_outcome(0, self.gate_file, "auto-v9", promote=True)
        self.assertEqual(result["outcome"], "stopped by an error")
        self.hall.write_text(self.json.dumps({"members": [{"name": "league-v2"}, {"name": "auto-v9"}]}))
        _, result = self.loop.gate_outcome(0, self.gate_file, "auto-v9", promote=True)
        self.assertEqual(result["outcome"], "promoted")
