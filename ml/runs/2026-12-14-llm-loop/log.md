# Language-model self-play loop: log

The goal: make the poker language model (LFM3-1.7B, v2) stronger by letting it play, label its own
decisions with computed move values, train on the better moves, and keep a new model only if it is
measurably better (`ml/llm/loop.py`, method in `docs/llm-handbook.md`). Everything that was tried is
written down here, including what did not work.

Charts of the results, each with its numbers in a table: [`ml/analysis/`](../../analysis/README.md).

Machine: Windows PC with an RTX 4070 Ti (12 GB), 24 CPU cores, under WSL. Start model: v2
(`HugMamu/ai-poker-player-lfm3-v2`, private). All chip numbers are chips per hand; ranges are 95%
unless marked 90%.

## How a candidate is judged

The candidate plays the champion on duplicate deals (each deal from both seats), and both play
league-v2, the Champion rule bot and the Calculator on the same deals. It is promoted only if:

- at least 99% of its answers are legal moves,
- it beats the champion head-to-head on average,
- the pooled gain (head-to-head plus the three reference differences, deal by deal) has its 90%
  range above zero,
- it is not clearly worse than the champion against any reference (the 95% range of the
  difference reaches zero or above).

## 2026-12-14, before the loop

- **Prompt check:** the Python version of the move prompt matches the game's TypeScript word for
  word on 135 positions (`ml/tests/test_llm_prompt.py`).
- **Batching check:** answering 48 positions at once gives the same moves as one at a time
  (32/32, and 16/16 at the start of every cycle).
- **Speed:** plain `transformers` answers about 50 moves a second at batch 64; Unsloth's inference
  path managed 19 (it compiles again for each new length). The loop uses plain `transformers`.
- **Training speed bug:** the first test cycle trained at about 30 s a step with the GPU mostly
  idle, because Unsloth recompiled for every padded length. Padding batches to a multiple of 64
  tokens fixed it.
- **Merge check:** a LoRA merged without training gives back v2 bit for bit (all 286 weights equal,
  400/400 same answers), so saving the trained model loses nothing.
- **Browser gate repeated on v2** (seed 195,000,000, 100 deals per bot, both seats): passed again,
  2,189 decisions, 100% legal, the same chips as the first time. This time every question and
  4-bit answer was saved, for the 4-bit vs 16-bit comparison.

## Run 1 (2026-12-14 21:52): labels against league-v2 only, with GRPO

Cycle settings: 2,500 hands, 64 play-outs per move value, 400 arena deals, 60 GRPO steps.

- Play: 9,495 decisions, all legal, 3 minutes.
- Labels: 1,717 of 9,495 moves (18%) changed to a better move. Values came from play-outs where
  the other player continued like league-v2.
- Training: loss 1.80 to 0.10 (969 steps); GRPO reward 0.109 to 0.073 (it went down).

| Arena (400 deals) | Candidate minus v2 |
|---|---|
| Head-to-head | -0.01 (-0.32 to +0.31) |
| Against league-v2 | +0.09 (-0.24 to +0.41) |
| Against the Champion bot | **-0.72 (-1.12 to -0.32)** |
| Against the Calculator | **-0.88 (-1.33 to -0.44)** |
| Pooled (90%) | -0.38 (-0.54 to -0.22) |

**Not promoted.** The labels taught moves that are good when the other player plays like
league-v2, and the simple rule bots punished them. The loop then crashed while deleting the
rejected model (a file handle reused the candidate's variable name); fixed.

## Run 2 (2026-12-14 22:42): labels against two styles, with GRPO

A move was changed only if it was clearly better both when the other player continued like
league-v2 and like the Champion bot.

- Labels: 876 of 9,495 moves (9%) changed.
- Training: loss 1.73 to 0.09; GRPO reward 0.147 to 0.122 (down again).

| Arena (400 deals) | Candidate minus v2 |
|---|---|
| Head-to-head | +0.06 |
| Against league-v2 | +0.15 (-0.12 to +0.41) |
| Against the Champion bot | **-0.40 (-0.76 to -0.03)** |
| Against the Calculator | **-0.69 (-1.10 to -0.28)** |
| Pooled (90%) | -0.22 (-0.36 to -0.08) |

**Not promoted.** Better than run 1, still worse against the rule bots. The loop was stopped to
find the cause.

## Test: what makes it worse? (2026-12-14 23:35)

Two models trained from v2 on run 2's labels **without GRPO**, each against v2 on 200 arena deals:

| Variant | Head-to-head | league-v2 | Champion bot | Calculator | Pooled (90%) |
|---|---|---|---|---|---|
| Own moves only (no changed labels) | -0.08 | -0.12 | +0.02 | +0.02 | -0.04 (-0.12 to +0.04) |
| With the changed moves | **+0.26** (-0.03 to +0.55) | +0.11 | -0.25 | -0.49 | -0.09 (-0.27 to +0.09) |
| With the changed moves and GRPO (run 2) | +0.06 | +0.15 | -0.40 | -0.69 | -0.22 |

Findings:

1. **Retraining is harmless:** on its own moves, the model plays like v2.
2. **The changed moves help against strong players** (+0.26 against v2 head-to-head) **but cost
   chips against the rule bots.** Most changes were postflop: check to raise 266, call to fold 159,
   raise to call 152, raise to fold 113. 14 were check to fold, which is never right (checking is
   free); they came from play-out noise.
3. **GRPO made it worse.** Its reward fell during training in both runs, and with it the losses to
   the rule bots grew and the head-to-head gain disappeared. It is off by default now; the option
   stays for later experiments.

## Run 3 (2026-12-15 00:31): labels against three styles, no GRPO

A change must hold when the other player continues like league-v2, the Champion bot **and** the
Calculator; folding when a check is free is never a target. GRPO off. Four cycles.

Results follow below as each cycle finishes.

### Run 3, cycle 0 (finished 01:18)

- Labels: 656 of 9,495 moves (7%) changed: call to fold 156, raise to call 146, raise to check
  134, check to raise 72, raise to fold 65, call to raise 47, fold to raise 25, fold to call 11.
  No check-to-fold changes any more.
- Training: loss 1.75 to 0.09 (969 steps), no GRPO.

| Arena (400 deals) | Candidate minus v2 |
|---|---|
| Head-to-head | -0.03 (-0.27 to +0.21) |
| Against league-v2 | +0.15 (-0.07 to +0.36) |
| Against the Champion bot | -0.07 (-0.33 to +0.20) |
| Against the Calculator | -0.25 (-0.58 to +0.08) |
| Pooled (90%) | -0.05 (-0.16 to +0.06) |

**Not promoted**, but no longer clearly worse against anyone: the losses to the rule bots shrank
from -0.72/-0.88 (run 1) and -0.40/-0.69 (run 2) to -0.07/-0.25, within noise. Level with v2
overall. The next cycle trains on this cycle's labels and its own.

### Run 3, cycle 1 (finished 02:03)

- Labels: 755 of 9,598 changed; trained on both cycles' labels (19,093) plus 6,000 other examples,
  loss 2.23 to 0.12 (1,569 steps).

| Arena (400 deals) | Candidate minus v2 |
|---|---|
| Head-to-head | **+0.21 (+0.02 to +0.40)**, the first result clearly above zero |
| Against league-v2 | +0.09 (-0.12 to +0.30) |
| Against the Champion bot | -0.16 (-0.44 to +0.12) |
| Against the Calculator | -0.32 (-0.66 to +0.01) |
| Pooled (90%) | -0.05 (-0.15 to +0.06) |

**Not promoted.** It beats v2 directly, but still gives chips back to the Calculator. A likely
reason: in the "other player continues like the Calculator" view, the other player's range was
still read from their moves as league-v2 would have made them, while the Calculator raises only
strong hands. Prepared for the next run: each view reads the range as that style would have
played (`opponent_range(..., bot=...)`, tested: after a Calculator raise most of the range is
strong hands).

### Run 3, cycle 2 (finished 02:51)

- Labels: 611 of 9,404 changed; trained on three cycles' labels (28,497), loss 2.16 to 0.12
  (2,157 steps).

| Arena (400 deals) | Candidate minus v2 |
|---|---|
| Head-to-head | +0.17 (-0.03 to +0.37) |
| Against league-v2 | +0.16 (-0.03 to +0.35) |
| Against the Champion bot | -0.09 (-0.34 to +0.16) |
| Against the Calculator | -0.18 (-0.50 to +0.13) |
| Pooled (90%) | **+0.01 (-0.09 to +0.12)**, positive for the first time |

**Not promoted** (the pooled range still reaches below zero). The trend over run 3 with more
labels: pooled -0.05, -0.05, +0.01; Calculator -0.25, -0.32, -0.18.

### Run 3, cycle 3 (finished about 03:40)

- Labels: 734 of 9,429 changed; trained on 28,431 labels, loss 2.29 to 0.12 (2,152 steps).

| Arena (400 deals) | Candidate minus v2 |
|---|---|
| Head-to-head | +0.18 (-0.04 to +0.39) |
| Against league-v2 | +0.17 (-0.04 to +0.38) |
| Against the Champion bot | -0.17 (-0.45 to +0.12) |
| Against the Calculator | -0.19 (-0.52 to +0.15) |
| Pooled (90%) | -0.00 (-0.11 to +0.11) |

**Not promoted. Run 3 ends with v2 still the champion.** Summary of run 3: every candidate beat
v2 head-to-head (+0.17 to +0.21) and league-v2 (+0.09 to +0.17), and lost a little to the two rule
bots (-0.07 to -0.32), so overall it is level with v2, not clearly better.

## Run 4 (2026-12-15 03:41): each view reads the opponent's range in its own style

As run 3, but in the Champion-bot and Calculator views the other player's range is read from their
moves as that bot would have made them. Four cycles.

### Run 4, cycle 0 (finished 04:33)

- Labels: only 231 of 9,495 moves changed (2.4%; run 3 changed about 7%): raise to check 69,
  call to raise 44, check to raise 42, raise to call 36, fold to raise 14, fold to call 12, call
  to fold 12, raise to fold 2. Labelling took 24 minutes (15 in run 3).
- Training: loss 1.76 to 0.09 (969 steps).

| Arena (400 deals) | Candidate minus v2 |
|---|---|
| Head-to-head | +0.04 (-0.10 to +0.19) |
| Against league-v2 | +0.04 (-0.11 to +0.18) |
| Against the Champion bot | +0.10 (-0.03 to +0.23) |
| Against the Calculator | +0.02 (-0.13 to +0.17) |
| Pooled (90%) | +0.05 (-0.01 to +0.11) |

**Not promoted, just short:** for the first time the candidate is ahead of v2 against every
opponent, and the losses to the rule bots are gone; the pooled 90% range still touches zero.

### Run 4, cycle 1 (finished 05:27)

- Labels: 220 of 9,598 changed; trained on both cycles' labels (19,093), loss 2.25 to 0.12
  (1,569 steps).

| Arena (400 deals) | Candidate minus v2 |
|---|---|
| Head-to-head | +0.11 (-0.02 to +0.25) |
| Against league-v2 | -0.01 (-0.11 to +0.08) |
| Against the Champion bot | +0.01 (-0.07 to +0.08) |
| Against the Calculator | +0.02 (-0.08 to +0.13) |
| Pooled (90%) | +0.03 (-0.01 to +0.08) |

**Not promoted, just short again.** Level with v2 against the references, ahead head-to-head.
The gain is small enough that 400 deals cannot show it clearly.

### Plan written before the result: one confirmation test (2026-12-15 05:32)

Run 4's candidates keep landing just short (pooled +0.05 and +0.03, ranges just touching zero).
Rerunning the same 400 deals until one passes would promote luck. So, decided before seeing any
result: after run 4, if no cycle is promoted, **one** candidate is trained on the labels of all four
run-4 cycles and judged **once** on 1,200 fresh deals (seed 410,000,000, never used before), with
the same rules (`ml/llm/confirm.py`). If it fails, v2 stays and that is the result.

### Run 4, cycle 2 (finished about 06:30): **promoted, `lfm3-loop-02`**

- Labels: 166 of 9,404 changed; trained on three cycles' labels (28,497), loss 2.18 to 0.12
  (2,157 steps).

| Arena (400 deals) | Candidate minus v2 |
|---|---|
| Head-to-head | +0.10 (-0.03 to +0.24) |
| Against league-v2 | +0.06 (-0.07 to +0.18) |
| Against the Champion bot | +0.06 (-0.00 to +0.13) |
| Against the Calculator | +0.10 (+0.00 to +0.20) |
| Pooled (90%) | **+0.08 (+0.04 to +0.13)** |

All rules passed, so the loop promoted it and the last cycle starts from it. **Caveat:** it passed
on the third try on the same 400 deals, which makes luck more likely than one try would. So the
confirmation planned above is run on this model as it is (no retraining): one test on 1,200 fresh
deals against v2. If it fails there, v2 stays the model the game uses, and this is recorded.

### Run 4, cycle 3 (finished 07:34): candidate from `lfm3-loop-02`

- Labels: 208 of 9,332 changed; trained from the new champion on 28,334 labels. Its loss started at
  0.12 instead of about 2: the champion already knew the answer format and most of these moves, so
  there was little new to learn.

| Arena (400 deals) | Candidate minus `lfm3-loop-02` |
|---|---|
| Head-to-head | -0.03 (-0.14 to +0.09) |
| Against league-v2 | +0.00 (-0.11 to +0.11) |
| Against the Champion bot | +0.01 (-0.08 to +0.10) |
| Against the Calculator | +0.02 (-0.07 to +0.11) |
| Pooled (90%) | 0.00 (-0.04 to +0.04) |

**Not promoted.** Run 4 ends with `lfm3-loop-02` as the loop's champion. Hall of fame: v2,
`lfm3-loop-02`.

### Confirmation of `lfm3-loop-02` on fresh deals (finished 2026-12-15, morning): **failed, v2 stays**

One test, as planned at 05:32: `lfm3-loop-02` as it is against v2 on 1,200 deals never used
before (seed 410,000,000, each deal from both seats), same rules (`ml/llm/confirm.py`, record in
`~/poker-llm/loop/confirm/lfm3-loop-02/confirm.json` on the PC).

| Arena (1,200 fresh deals) | `lfm3-loop-02` minus v2 |
|---|---|
| Legal answers | 30,670 of 30,670 (100%) |
| Head-to-head | +0.01 (-0.07 to +0.09) |
| Against league-v2 | +0.04 (-0.04 to +0.12) |
| Against the Champion bot | +0.02 (-0.05 to +0.08) |
| Against the Calculator | +0.02 (-0.06 to +0.10) |
| Pooled (90%) | +0.02 (**-0.01** to +0.05) |

**Not confirmed.** On fresh deals the gain shrank from +0.08 to +0.02 and its range includes
zero, so most of cycle 2's result was luck on the 400 deals it was tried on three times. It is not
worse than v2 anywhere (every number is slightly positive), but "maybe 0.02 chips a hand better"
is not enough to replace a model that passed the browser gate. **v2 stays the game's model.**
`lfm3-loop-02` is kept on the PC (`~/poker-llm/loop/models/lfm3-loop-02`, ONNX export in
`~/poker-llm/scratch/onnx-export/exports/lfm3-loop-02-ONNX`) but is not uploaded or used.

### 4 bits against 16 bits, same positions (v2)

The 16-bit v2 answered the 2,189 questions the 4-bit v2 was asked in the browser gate
(`ml/llm/compare_precision.py`, record `~/poker-llm/compare-v2.json` on the PC).

| Opponent in the gate | Positions | Same move | 4-bit legal | 16-bit legal |
|---|---|---|---|---|
| league-v2 (search) | 779 | 741 (95.1%) | 100% | 100% |
| Champion bot | 667 | 649 (97.3%) | 100% | 100% |
| Calculator | 743 | 705 (94.9%) | 100% | 100% |
| **All** | 2,189 | **2,095 (95.7%)** | 100% | 100% |

Shrinking to 4 bits changes about 1 move in 23 and never makes an answer illegal. The changes go
both ways (16 bits to 4: check to raise 24, raise to call 19, call to fold 15, raise to check 12,
call to raise 12, fold to call 10, raise to fold 2), so 4 bits is not simply more timid or more
aggressive. This answers open problem 2 of Phase 5.

## Summary of the whole loop (2026-12-14 to 2026-12-15)

What was built and works: the loop plays, saves every hand, labels moves by playing them out,
trains, judges candidates on duplicate deals and keeps a hall of fame, all unattended on the PC
(about 1 hour a cycle). What it gave: **no model clearly better than v2.**

| Try | What changed | Best pooled result | Verdict |
|---|---|---|---|
| Run 1 | Labels from league-v2's view only, GRPO 60 steps | -0.38 | Worse: lost to the rule bots |
| Run 2 | Two views, GRPO | -0.22 | Worse; GRPO reward fell, turned off |
| Ablation | Own moves only vs changed moves | -0.04 / -0.09 | Changed moves helped head-to-head, hurt vs bots |
| Run 3 | Three views, no GRPO | +0.01 | Level |
| Run 4 | Opponent ranges read per bot style | +0.08 on 400 deals (third try) | Promoted, then **failed** on 1,200 fresh deals (+0.02, -0.01 to +0.05) |

Lessons:

- **GRPO made the model worse** in both runs where it was used (reward fell 0.109 to 0.073 and
  0.147 to 0.122; losses to the rule bots grew). It is off by default (`--grpo-steps 0`).
- Labels must be computed against the opponents the model meets; labelling only against league-v2
  taught moves that lose to the rule bots (run 1).
- Reading the opponent's range with that opponent's own style (run 4) removed the losses to the
  rule bots, but the gains left are about 0.02 chips a hand, too small to show in 400 deals.
- Retrying on the same deals finds luck: the confirmation on fresh deals was decided before the
  result and is what counts.

Ideas not tried: many more hands a cycle (gains of 0.02 need more data and more deals to show),
a stronger teacher than league-v2 for the labels, and a larger model.

## 2026-12-15 afternoon: learning curve

Asked for: a curve of strength against training data. Fresh models from the untrained base model on 0 to
9,595 teacher move examples (`ml/llm/learning_curve.py`, 500 fresh deals, seed 420,000,000).

| Training examples | Same move as teacher | Chips per hand vs the bots (average, 95%) |
|---|---|---|
| 0 | 17% | -2.30 (-2.51 to -2.10) |
| 250 | 60% | -0.47 (-0.76 to -0.18) |
| 500 | 59% | -0.71 (-0.99 to -0.44) |
| 1,000 | 63% | -0.50 (-0.82 to -0.19) |
| 2,000 | 69% | -0.41 (-0.68 to -0.14) |
| 4,000 | 79% | -0.22 (-0.48 to +0.03) |
| 9,595 | 83% | +0.41 (+0.17 to +0.64) |
| teacher | 100% | +0.56 (+0.37 to +0.76) |

Strength jumps with the first 250 examples, climbs slowly to 4,000, and with all 9,595 gets close to the
teacher. 500 scored below 250, inside the noise. Beyond the teacher's data the self-play labels did not
help (see the loop above). Charts: [`ml/analysis/`](../../analysis/README.md).

## Code versions of these runs (reconstructed 2026-12-15)

These runs did not record their code version: the code was copied to the GPU machine file by file, not run from
a git checkout. The versions below are reconstructed afterwards, and how sure each one is, is said plainly.

**Checked (exact):** the files left on the GPU machine after the last runs were compared with git, blob by blob.
Every one is identical to a committed version:

| File on the GPU machine | Identical to the version committed in |
|---|---|
| `ml/llm/loop.py` | `f8c7da3` |
| `ml/llm/confirm.py` | `56a9f22` |
| `ml/llm/train_cycle.py`, `ml/llm/learning_curve.py` | `4e98776` |
| `ml/poker_ml/llm_values.py` | `aff7c66` |
| `ml/llm/compare_precision.py`, `ml/poker_ml/llm_prompt.py` | `7e48a72` |

So the **confirmation**, the **4-bit comparison** and the **learning curve** ran exactly the code of those
commits (they were the last runs and nothing was copied after them).

**Most likely (by time):** each earlier run started right after the commit that describes its change, as the log
headings show. The copies could have held edits not yet committed, so these are the most likely versions, not
proven ones:

| Run | Started | Most likely code |
|---|---|---|
| Run 1 | 2026-12-14 21:52 | `566d44b` |
| Run 2 | 2026-12-14 22:42 | `a76762f` |
| Run 3 | 2026-12-15 00:31 | `2d3cc07` |
| Run 4 | 2026-12-15 03:41 | `aff7c66` |

**From now on** the loop, the confirmation and the learning curve record the commit in every record (`code`)
and refuse to start from a copy that is not a clean git checkout unless `--allow-uncommitted` is given, which is
then recorded too. The GPU machine now runs from a git checkout (see the LLM handbook).
