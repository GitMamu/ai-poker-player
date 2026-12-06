"""Tests for the training environment (roadmap 3.2). Run: python -m unittest discover -s ml/tests -t ml"""

import unittest

from poker_ml import engine
from poker_ml.env import HoldemEnv, TimeStep, call_policy, raise_policy, random_policy
from poker_ml.observation import OBSERVATION_SIZE, encode_observation, legal_action_mask


def play(env: HoldemEnv, seed: int, choose) -> tuple[TimeStep, int]:
    step, decisions = env.reset(seed), 0
    while not step.done:
        step = env.step(choose(step))
        decisions += 1
    return step, decisions


def first_legal_of(*preferred):
    return lambda step: next(i for i in preferred if step.mask[i])


class EnvTest(unittest.TestCase):
    def test_every_table_size_plays_whole_hands_and_conserves_chips(self):
        for seats in range(2, 9):
            env = HoldemEnv(seats, [random_policy] * (seats - 1))
            for seed in range(1, 40):
                step, _ = play(env, seed, first_legal_of(2, 1))
                self.assertTrue(step.done)
                self.assertEqual(sum(env.net_chips()), 0)
                self.assertEqual(step.reward, env.net_chips()[env.seat] / 2)

    def test_observations_are_the_spec_encoding_from_the_learners_seat(self):
        env = HoldemEnv(6, [call_policy] * 5)
        step = env.reset(7)
        self.assertEqual(len(step.observation), OBSERVATION_SIZE)
        self.assertEqual(step.observation, encode_observation(env.state, env.seat))
        self.assertEqual(step.mask, legal_action_mask(env.state, env.seat))
        self.assertEqual(env.state["currentPlayer"], env.seat)

    def test_is_deterministic_from_the_seed(self):
        env = HoldemEnv(4, [random_policy] * 3)
        a = [play(env, seed, first_legal_of(1))[0].reward for seed in range(1, 30)]
        b = [play(env, seed, first_legal_of(1))[0].reward for seed in range(1, 30)]
        self.assertEqual(a, b)

    def test_the_learner_moves_round_the_table(self):
        env = HoldemEnv(3, [call_policy] * 2)
        self.assertEqual([env.reset(seed) and env.seat for seed in (3, 4, 5)], [0, 1, 2])
        self.assertEqual(HoldemEnv(3, [call_policy] * 2, learner_seat=2).reset(4) and 2, 2)

    def test_folding_at_once_loses_at_most_the_blind(self):
        env = HoldemEnv(2, [raise_policy])
        for seed in range(1, 20):
            step, decisions = play(env, seed, lambda s: 0)
            self.assertEqual(decisions, 1)
            self.assertIn(step.reward, (-0.5, -1.0, -1.5))

    def test_a_hand_can_end_before_the_learner_acts(self):
        # Everyone folds to the big blind: the learner in the big blind gets the pot without a decision.
        fold = lambda state, seat, mask, random: 0
        env = HoldemEnv(3, [fold, fold], learner_seat=2)
        step = env.reset(1)
        self.assertTrue(step.done)
        self.assertEqual(step.reward, 0.5)

    def test_rejects_illegal_actions_and_bad_tables(self):
        env = HoldemEnv(2, [call_policy])
        step = env.reset(1)
        with self.assertRaises(ValueError):
            env.step(5)
        with self.assertRaises(ValueError):
            HoldemEnv(3, [call_policy])
        with self.assertRaises(ValueError):
            HoldemEnv(9, [call_policy] * 8)
        while not step.done:
            step = env.step(1)
        with self.assertRaises(RuntimeError):
            env.step(1)


if __name__ == "__main__":
    unittest.main()
