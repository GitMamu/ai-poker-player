# Self-play loop: analysis in charts

Charts of the language-model self-play loop of 2026-12-14 to 15. The story in words, with every
failure, is in [log.md](log.md). The numbers come from the loop's own records on the GPU machine,
collected in [results.json](results.json); [charts.py](charts.py) draws the charts from that file
(`python3 ml/runs/2026-12-14-llm-loop/charts.py`, no packages needed). Each chart has its numbers in
a table below it. Chips are chips per hand, candidate minus champion.

## Learning curve: how strength grows with training data

To see how much data the model needs, a fresh model was trained from the untrained base model (LFM3-1.7B) on
the first 0, 250, 500, 1,000, 2,000, 4,000 and all 9,595 move examples of the teacher (league-v2), each set
containing the smaller ones, with v1's settings ([`ml/llm/learning_curve.py`](../../llm/learning_curve.py)).
Each model then played league-v2, the Champion bot and the Calculator on 500 deals nobody had used
(seed 420,000,000, each deal from both seats), and answered 600 held-out positions. Numbers:
[curve.json](curve.json).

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

## 1. Every candidate against its champion

![Pooled gain of every candidate, with 90% ranges](charts/pooled-gain.svg)

Each step of the method moved the candidates up: run 1 (labels from league-v2 alone, with GRPO)
lost clearly; three views (run 3) brought them level; reading each opponent's range in its own
style (run 4) put them slightly ahead. One candidate, run 4 cycle 2, cleared the bar on 400 deals,
on its third try on those deals. Judged once on 1,200 fresh deals it was +0.02 with a range that
includes zero, so it was not confirmed and v2 stays the game's model.

| Candidate | Labels changed | Head-to-head (95%) | Pooled (90%) | Promoted |
|---|---|---|---|---|
| Run 1, cycle 0 | 1,717 of 9,495 (18.1%) | -0.007 (-0.323 to +0.308) | -0.381 (-0.539 to -0.223) | no |
| Run 2, cycle 0 | 876 of 9,495 (9.2%) | +0.060 (-0.214 to +0.334) | -0.221 (-0.361 to -0.080) | no |
| Run 3, cycle 0 | 656 of 9,495 (6.9%) | -0.033 (-0.275 to +0.210) | -0.049 (-0.161 to +0.063) | no |
| Run 3, cycle 1 | 755 of 9,598 (7.9%) | +0.211 (+0.018 to +0.405) | -0.045 (-0.155 to +0.065) | no |
| Run 3, cycle 2 | 611 of 9,404 (6.5%) | +0.170 (-0.031 to +0.371) | +0.014 (-0.088 to +0.117) | no |
| Run 3, cycle 3 | 734 of 9,429 (7.8%) | +0.176 (-0.037 to +0.390) | -0.002 (-0.114 to +0.109) | no |
| Run 4, cycle 0 | 231 of 9,495 (2.4%) | +0.043 (-0.101 to +0.186) | +0.048 (-0.012 to +0.108) | no |
| Run 4, cycle 1 | 220 of 9,598 (2.3%) | +0.113 (-0.020 to +0.245) | +0.032 (-0.012 to +0.076) | no |
| Run 4, cycle 2 | 166 of 9,404 (1.8%) | +0.105 (-0.031 to +0.241) | +0.081 (+0.035 to +0.127) | yes |
| Run 4, cycle 3 | 208 of 9,332 (2.2%) | -0.028 (-0.143 to +0.088) | +0.000 (-0.043 to +0.043) | no |
| `lfm3-loop-02`, 1,200 fresh deals | (no new labels) | +0.009 (-0.069 to +0.086) | +0.022 (-0.011 to +0.054) | **not confirmed** |

## 2. The confirmation, opponent by opponent

![lfm3-loop-02 minus v2 on fresh deals, by opponent](charts/confirmation.svg)

Every mean is slightly above zero and every range includes zero: a little better, possibly, but
not clearly better anywhere.

| `lfm3-loop-02` minus v2, 1,200 fresh deals | Mean (range) |
|---|---|
| Head-to-head vs v2 (95%) | +0.009 (-0.069 to +0.086) |
| Against league-v2 (95%) | +0.039 (-0.041 to +0.119) |
| Against the Champion bot (95%) | +0.017 (-0.048 to +0.081) |
| Against the Calculator (95%) | +0.022 (-0.061 to +0.104) |
| Pooled (90%) | +0.022 (-0.011 to +0.054) |

## 3. How many moves the labels changed

![Share of the champion's moves the labels changed, per cycle](charts/labels-changed.svg)

Run 1 rewrote 18% of the model's moves using league-v2's view alone, and those moves lost to the
rule bots. Each later run asked for more agreement before changing a move, and run 4, which
also reads every opponent's range in its own style, changes only about 2%: fewer changes, but
ones that hold against every opponent. (Numbers in the table in section 1.)

## 4. GRPO made it worse

![GRPO reward at the first and last steps of both runs that used it](charts/grpo-reward.svg)

Reward training should raise its reward. In both runs it fell, and the candidates lost more to the
rule bots, so GRPO is off by default (`--grpo-steps 0`).

| Run | Mean reward, first steps | Mean reward, last steps |
|---|---|---|
| Run 1 | 0.109 | 0.073 |
| Run 2 | 0.147 | 0.122 |

## 5. What shrinking to 4 bits costs

![Positions where 4 bits and 16 bits pick different moves, by change](charts/precision.svg)

On the 2,189 positions the 4-bit v2 met in the browser gate, the 16-bit v2 picks the same move
95.7% of the time and both are always legal. The differences go both ways (more raises and more
folds), so 4 bits is neither more timid nor more aggressive. Changes, 16 bits to 4 bits: check to raise 24, raise to call 19, call to fold 15, raise to check 12, call to raise 12, fold to call 10, raise to fold 2.

| Gate opponent | Positions | Same move | 4-bit legal | 16-bit legal |
|---|---|---|---|---|
| league-v2 (search) | 779 | 741 (95.1%) | 100% | 100% |
| Champion bot | 667 | 649 (97.3%) | 100% | 100% |
| Calculator | 743 | 705 (94.9%) | 100% | 100% |
| **All** | 2,189 | 2,095 (95.7%) | 100% | 100% |
