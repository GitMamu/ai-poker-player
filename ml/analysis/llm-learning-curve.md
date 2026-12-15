# Learning curve: how strength grows with training data

To see how much data the model needs, a fresh model was trained from the untrained base model (LFM3-1.7B) on
the first 0, 250, 500, 1,000, 2,000, 4,000 and all 9,595 move examples of the teacher (league-v2), each set
containing the smaller ones, with v1's settings ([`ml/llm/learning_curve.py`](../llm/learning_curve.py)).
Each model then played league-v2, the Champion bot and the Calculator on 500 deals nobody had used
(seed 420,000,000, each deal from both seats), and answered 600 held-out positions. Numbers:
[curve.json](../runs/2026-12-14-llm-loop/curve.json).

![Chips per hand against the bots by number of training examples, with the teacher's level](charts/learning-curve-chips.svg)

![Share of held-out positions where the model picks the teacher's move, by number of training examples](charts/learning-curve-moves.svg)

What the curves show:

- **The first 250 examples do the most.** The base model knows the answer format (every answer was legal)
  but plays badly: -2.30 chips a hand. 250 examples (16 training steps) bring it to -0.47 and from 17% to
  60% of the teacher's moves.
- **Then a long, slow climb.** From 250 to 4,000 examples it gains little per doubling (-0.47 to -0.22,
  60% to 79%); 500 looks worse than 250, but their ranges overlap (noise).
- **All 9,595 reach close to the teacher**: +0.41 chips a hand against the teacher's +0.56 (ranges
  overlap), 83% of its moves. The teacher is the ceiling: a model that copies it cannot beat it, and against
  league-v2 itself it still loses (-0.30).
- **Past the teacher's data, more data stopped helping.** The self-play loop added up to 28,500 of its own
  labels on top of v2 (which had learned the same 9,595 moves plus the other jobs). The gain stayed within
  about +0.08 of v2 and was +0.02 on fresh deals:

![Gain over v2 against the number of self-play labels trained on, runs 3 and 4](charts/self-play-data.svg)

| Training examples | Steps | Same move as teacher | vs league-v2 | vs Champion bot | vs Calculator | Average (95%) |
|---|---|---|---|---|---|---|
| 0 | 0 | 17% | -3.14 (-3.38 to -2.90) | -1.90 (-2.12 to -1.67) | -1.88 (-2.14 to -1.62) | **-2.30 (-2.51 to -2.10)** |
| 250 | 16 | 60% | -0.44 (-0.80 to -0.08) | -0.52 (-0.85 to -0.19) | -0.46 (-0.78 to -0.14) | **-0.47 (-0.76 to -0.18)** |
| 500 | 32 | 59% | -1.10 (-1.36 to -0.85) | -0.62 (-0.95 to -0.28) | -0.42 (-0.78 to -0.05) | **-0.71 (-0.99 to -0.44)** |
| 1,000 | 63 | 63% | -0.45 (-0.86 to -0.04) | -0.56 (-0.91 to -0.21) | -0.51 (-0.85 to -0.17) | **-0.50 (-0.82 to -0.19)** |
| 2,000 | 125 | 69% | -0.50 (-0.86 to -0.14) | -0.42 (-0.73 to -0.11) | -0.32 (-0.63 to -0.00) | **-0.41 (-0.68 to -0.14)** |
| 4,000 | 250 | 79% | -0.50 (-0.83 to -0.16) | -0.14 (-0.45 to +0.17) | -0.04 (-0.39 to +0.32) | **-0.22 (-0.48 to +0.03)** |
| 9,595 | 600 | 83% | -0.30 (-0.54 to -0.07) | +0.75 (+0.44 to +1.06) | +0.77 (+0.42 to +1.13) | **+0.41 (+0.17 to +0.64)** |
| teacher (league-v2) | | 100% | 0 | +0.79 (+0.49 to +1.09) | +0.90 (+0.56 to +1.23) | **+0.56 (+0.37 to +0.76)** |

### Why it looks like this

- **Why the first 250 examples matter most.** The base model already knows what poker is and answers in the
  right shape, but it has no sense of this game's prices and how often to bet. The first examples teach the
  common, simple patterns (raise good starting hands, fold weak ones to a raise, bet when ahead), and those
  cover most decisions. That is why 16 training steps take it from 17% to 60% of the teacher's moves.
- **Why it then climbs slowly.** What is left are the rarer and harder spots (thin calls on the river,
  bluffs, facing re-raises). Each one appears only a few times in a few hundred examples, so it takes many
  more examples to learn each new kind of spot: every doubling of the data adds only a few points.
- **Why 500 looks worse than 250.** Their ranges overlap, so most of it is chance in the 500 test deals.
  Small sets are also uneven: with 16 or 32 steps the model learns whichever moves happen to be in its first
  examples, and one bad habit (for example calling too often) costs chips against every bot.
- **Why it stops at the teacher.** The model learns to copy league-v2; it never sees a move better than the
  teacher's. A perfect copy would play exactly like league-v2, which means 0 chips against league-v2 and
  the teacher's +0.56 on average. It still loses to league-v2 itself (-0.30) because the 17% of moves where
  it differs are mistakes, and the teacher is the opponent best placed to punish its own copy's mistakes.
- **Why more self-play data did not help.** Self-play labels only change the model's move where a computed
  value says another move is clearly better; in run 4 that was about 2% of decisions, so the other 98% just
  repeat what v2 already did. Those 2% gain a fraction of a chip each, which averages to about +0.02 a hand:
  smaller than the noise of a 1,200-deal test. The values are also estimates (sampled run-outs against a
  guessed range of hands), so some "better" moves are not really better. Getting further needs a stronger
  source of labels (a better teacher or a much more exact calculation), not more of the same.

Data: [`curve.json`](../runs/2026-12-14-llm-loop/curve.json) (from `~/poker-llm/curve/curve.json` on the GPU machine). Run record:
[log.md](../runs/2026-12-14-llm-loop/log.md), section "learning curve". Charts drawn by [charts.py](charts.py).
