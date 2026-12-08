import random
import unittest

from poker_ml.evolution import (
    ENTROPY_RANGE, EVOLVE_TOURNAMENT_SEED, EVOLVE_TRAIN_SEED, LR_RANGE, initial_population, lineage, mutate, select,
    tournament_seed, train_seed,
)


class EvolutionTest(unittest.TestCase):
    def test_initial_population_spreads_the_settings(self):
        members = initial_population(6, [1e-5, 3e-5, 1e-4], [0.002, 0.01])
        self.assertEqual([m.id for m in members], [f"g0-m{i}" for i in range(6)])
        self.assertEqual(len({(m.lr, m.entropy) for m in members}), 6)

    def test_select_keeps_the_better_half_and_replaces_the_rest_with_children(self):
        members = initial_population(6, [1e-5, 2e-5, 3e-5, 4e-5, 5e-5, 6e-5], [0.005])
        fitness = [0.1, 0.5, -0.2, 0.3, 0.0, 0.4]
        nxt, children, removed = select(members, fitness, 1, random.Random(0))
        self.assertEqual([m.id for m in nxt[:3]], ["g0-m1", "g0-m5", "g0-m3"])
        self.assertEqual(sorted(removed), ["g0-m0", "g0-m2", "g0-m4"])
        self.assertEqual([c.parent for c, _ in children], ["g0-m1", "g0-m5", "g0-m3"])
        self.assertEqual([c.id for c in nxt[3:]], ["g1-c0", "g1-c1", "g1-c2"])
        self.assertEqual(len(nxt), 6)

    def test_select_breaks_ties_by_id_and_is_repeatable(self):
        members = initial_population(4, [1e-5], [0.005])
        a = select(members, [0.0] * 4, 1, random.Random(3))
        b = select(members, [0.0] * 4, 1, random.Random(3))
        self.assertEqual(a, b)
        self.assertEqual([m.id for m in a[0][:2]], ["g0-m0", "g0-m1"])

    def test_mutation_stays_in_range(self):
        rng = random.Random(1)
        member = initial_population(1, [LR_RANGE[1]], [ENTROPY_RANGE[1]])[0]
        for _ in range(50):
            child = mutate(member, "c", 1, rng)
            self.assertTrue(LR_RANGE[0] <= child.lr <= LR_RANGE[1])
            self.assertTrue(ENTROPY_RANGE[0] <= child.entropy <= ENTROPY_RANGE[1])
            self.assertEqual(child.parent, member.id)

    def test_zero_entropy_can_still_mutate(self):
        member = initial_population(1, [1e-5], [0.0])[0]
        children = [mutate(member, "c", 1, random.Random(seed)) for seed in range(5)]
        self.assertTrue(all(child.entropy > 0 for child in children))

    def test_seed_ranges_never_overlap(self):
        population, hands, generations = 6, 100_000, 10
        starts = sorted(train_seed(g, s, population, hands) for g in range(generations) for s in range(population))
        self.assertTrue(all(b - a >= hands for a, b in zip(starts, starts[1:])))
        self.assertLessEqual(starts[-1] + hands, EVOLVE_TOURNAMENT_SEED)
        self.assertGreaterEqual(starts[0], EVOLVE_TRAIN_SEED)
        self.assertEqual(tournament_seed(1, 2000) - tournament_seed(0, 2000), 2000)

    def test_lineage_follows_parents_back_to_the_start(self):
        records = [{"members": [{"id": "g0-m1", "parent": None}]},
                   {"members": [{"id": "g1-c0", "parent": "g0-m1"}]},
                   {"members": [{"id": "g2-c1", "parent": "g1-c0"}]}]
        self.assertEqual(lineage("g2-c1", records), ["g0-m1", "g1-c0", "g2-c1"])


if __name__ == "__main__":
    unittest.main()
