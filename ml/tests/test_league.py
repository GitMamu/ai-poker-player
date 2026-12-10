import unittest

from poker_ml.evolution import EVOLVE_TOURNAMENT_SEED
from poker_ml.league import (
    LEAGUE_EVAL_SEED, LEAGUE_TRAIN_SEED, STYLES, agent_ids, eval_seed, last_train_seed, styled_scores, train_seed,
    weakness_closed,
)


class LeagueTest(unittest.TestCase):
    def test_styles_push_towards_their_move(self):
        flat = [0.0, 0.0, 0.0]
        best = lambda scores: max(range(3), key=lambda i: scores[i])
        self.assertEqual(best(styled_scores(flat, "tight")), 0)
        self.assertEqual(best(styled_scores(flat, "loose")), 1)
        self.assertEqual(best(styled_scores(flat, "bluffer")), 2)

    def test_styles_keep_illegal_moves_illegal(self):
        for style in STYLES:
            scores = styled_scores([-1e9, 0.2, -1e9], style)
            self.assertEqual(max(range(3), key=lambda i: scores[i]), 1)

    def test_exploiter_ids(self):
        self.assertEqual(agent_ids(0, 2), [])
        self.assertEqual(agent_ids(2, 2), ["r0-x0", "r0-x1", "r1-x0", "r1-x1"])

    def test_seed_ranges_do_not_overlap(self):
        hands = 48_000
        starts = [train_seed(r, s, 3, hands) for r in range(6) for s in range(3)]
        self.assertEqual(len(set(starts)), len(starts))
        self.assertEqual(sorted(starts), starts)
        self.assertEqual(starts[1] - starts[0], hands)
        self.assertEqual(last_train_seed(6, 3, hands), starts[-1] + hands)
        self.assertGreaterEqual(LEAGUE_TRAIN_SEED, EVOLVE_TOURNAMENT_SEED + 10_000_000)
        self.assertLess(last_train_seed(6, 3, hands), LEAGUE_EVAL_SEED)
        self.assertEqual(eval_seed(1, 2000) - eval_seed(0, 2000), 2000)

    def test_weakness_verdicts(self):
        self.assertEqual(weakness_closed((0.3, 0.1), (0.0, 0.1)), "found and closed")
        self.assertEqual(weakness_closed((0.3, 0.1), (0.25, 0.1)), "found, still open")
        self.assertEqual(weakness_closed((0.05, 0.1), (0.3, 0.1)), "none found")


if __name__ == "__main__":
    unittest.main()
