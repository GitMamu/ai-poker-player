# Language-model self-play loop: results and why

The self-play loop of 2026-12-14 to 15 (`ml/llm/loop.py`): the language model played, its moves were valued by
playing them out, it trained on the better moves, and each candidate had to beat the champion on duplicate
deals. The story in words, with every failure, is in [the run's log](../runs/2026-12-14-llm-loop/log.md); the numbers come from the
loop's own records on the GPU machine, collected in [results.json](../runs/2026-12-14-llm-loop/results.json). Each chart has its
numbers in a table below it and a **Why** part. Chips are chips per hand, candidate minus champion.

## 1. Every candidate against its champion

![Pooled gain of every candidate, with 90% ranges](charts/pooled-gain.svg)

Each step of the method moved the candidates up: run 1 (labels from league-v2 alone, with GRPO)
lost clearly; three views (run 3) brought them level; reading each opponent's range in its own
style (run 4) put them slightly ahead. One candidate, run 4 cycle 2, cleared the bar on 400 deals,
on its third try on those deals. Judged once on 1,200 fresh deals it was +0.02 with a range that
includes zero, so it was not confirmed and v2 stays the game's model.

**Why.** Run 1 judged every move only by how league-v2 would play the rest of the hand, but the arena also
plays the rule bots, which play differently; moves that are right against league-v2 lost chips to them. Run
3 asked a move to be better against all three styles, and run 4 also read each opponent's likely hands from
how that opponent bets, so the labels fit the opponents the model really meets. Each fix removed losses,
but the gains left are small.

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

**Why the 400-deal result did not hold.** The loop tried several candidates on the same 400 deals and
kept the one that passed. When you pick the best of several noisy results, you also pick the one with the
luckiest noise (the "winner's curse"). Fresh deals remove that luck, and what is left (+0.02) is the real
size of the gain, or close to it. This is why the confirmation was planned before seeing the result.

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

**Why fewer is better here.** A label replaces the model's own move only if the computed gain is larger
than the noise of the calculation. With one view (run 1) many changes were really noise or fitted only
league-v2. Requiring every view to agree keeps only moves that are better whoever the opponent is, so the
model unlearns less of what it already did well.

## 4. GRPO made it worse

![GRPO reward at the first and last steps of both runs that used it](charts/grpo-reward.svg)

Reward training should raise its reward. In both runs it fell, and the candidates lost more to the
rule bots, so GRPO is off by default (`--grpo-steps 0`).

**Why, most likely.** GRPO lets the model try several answers to a position and pushes it toward those
that score better. Here the score of a move is a sampled estimate, and the gap between good and bad moves is
often smaller than that estimate's noise, so the model was pushed by noise as much as by real differences.
The answers were sampled at a high temperature, which also produced odd moves the model then had to unlearn,
and 60 steps on a few thousand positions is little to learn from. Supervised training on the clearly better
moves gave the same information with less noise, so GRPO was turned off.

| Run | Mean reward, first steps | Mean reward, last steps |
|---|---|---|
| Run 1 | 0.109 | 0.073 |
| Run 2 | 0.147 | 0.122 |

## 5. What shrinking to 4 bits costs

![Positions where 4 bits and 16 bits pick different moves, by change](charts/precision.svg)

On the 2,189 positions the 4-bit v2 met in the browser gate, the 16-bit v2 picks the same move
95.7% of the time and both are always legal. The differences go both ways (more raises and more
folds), so 4 bits is neither more timid nor more aggressive. Changes, 16 bits to 4 bits: check to raise 24, raise to call 19, call to fold 15, raise to check 12, call to raise 12, fold to call 10, raise to fold 2.

**Why.** Shrinking to 4 bits rounds every weight, which shifts the model's scores for each move a little.
Where one move is clearly best, a small shift changes nothing; where two moves score almost the same (a
close call or a borderline raise), the rounding can tip it the other way. That is why the changes are
spread over many kinds of moves and go both ways. Legal answers never break because the answer format is
learned very strongly.

| Gate opponent | Positions | Same move | 4-bit legal | 16-bit legal |
|---|---|---|---|---|
| league-v2 (search) | 779 | 741 (95.1%) | 100% | 100% |
| Champion bot | 667 | 649 (97.3%) | 100% | 100% |
| Calculator | 743 | 705 (94.9%) | 100% | 100% |
| **All** | 2,189 | 2,095 (95.7%) | 100% | 100% |
