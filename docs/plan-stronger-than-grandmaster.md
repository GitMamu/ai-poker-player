# Plan: a language model stronger than the Grandmaster

Status: **planned, not started** (written 2026-12-15). Nothing here has been run yet; it is a plan to pick up
later. Results go to a new run folder and to [`ml/analysis/`](../ml/analysis/README.md), failures included.

## The goal

Today the strongest player is the Grandmaster, **league-v2**, a small network (112,387 weights). The game's
language model, **lfm3-v2**, plays a little below it. The goal: a language model that beats league-v2 on the
gate's fixed deals, while still answering a move in about a second in the browser and still talking and
coaching.

## Why more of the same will not get there

The language model learns by copying a teacher, and so far the teacher was league-v2. A copy can come close to
its teacher but not pass it. Measured:

- **Learning curve** ([analysis](../ml/analysis/llm-learning-curve.md)): with all 9,595 of league-v2's moves,
  a model reaches +0.41 chips a hand against the bots; league-v2 itself makes +0.56 on the same deals.
- **Self-play loop** ([analysis](../ml/analysis/llm-self-play-loop.md)): up to 28,500 more labels on top of v2
  gave about +0.02 over v2, too small to tell from luck. The labels changed only about 2% of the moves, and
  each move's value came from only 64 play-outs.
- **GRPO** (reward training on single moves) made it worse in both tries.

So the missing piece is **a teacher that is stronger than league-v2.**

## The idea: a slow teacher, used offline

A teacher does not have to be fast. It only labels the training data once, before training. So it can spend
seconds or minutes on each position, which no bot in the game could do live:

1. For a position, try every legal move.
2. For each move, play the rest of the hand out many times (thousands, not 64), with league-v2 playing both
   seats after that move, against the opponent's likely hands (read from its moves, as `llm_values` already does).
3. The label is the move that wins the most chips on average.

Choosing the best move after looking one step ahead is at least as good as league-v2's own choice, on average,
against the same opponents (the policy-improvement idea behind most of reinforcement learning). Then:

4. **Repeat it (expert iteration, the idea behind AlphaZero).** Train a player on the better moves, use that
   player for the play-outs, label again, train again. Each round can improve on the last.
5. **Teach the language model** the labels of the strongest round. It then plays like the slow teacher but at
   language-model speed.

**The catch, stated honestly:** if this makes a stronger small network (say league-v3), that network can become
the new Grandmaster, and the language model is again chasing it. The language model only stays ahead of the
Grandmaster if its teacher is too slow to play live. The realistic goal is therefore: **the language model plays
as well as an offline teacher that is stronger than any bot fast enough for the game.**

## Steps

Each step ends in a measured decision, written down before the result is seen (as in the loop's confirmation).

### Step 1: does a slower teacher beat league-v2? (cheap, CPU only)

Before training anything, check that the slow teacher is really stronger:

- Build a "lookahead" bot: at each decision it runs the play-outs above (start with 1,000 per move) and plays
  the best move. Reuse `ml/poker_ml/llm_values.py` (`move_values`, `opponent_range`, `_play_out`).
- Play it against league-v2 on duplicate deals (each deal from both seats), for example 500 deals at a fresh
  seed range (430,000,000).
- **Go on only if** it beats league-v2 with the 95% range above zero. If it does not, more play-outs (or a
  different opponent model) come before anything else; training on its labels would not help.

Cost: no GPU. Time per move is the main cost; record it.

### Step 2: train a small network on the slow teacher (cheap, CPU)

- Label many positions with the lookahead bot (the positions league-v2 meets when it plays, as in
  `npm run imitation:data`, but with the lookahead's move as the label).
- Train a network on those labels like `ml/train_imitation.py` does, starting from league-v2.
- Gate it with `npm run network:gate` against league-v2 and the hall of fame.
- **Go on only if** it passes the gate. Then it is the proof that the labels carry real strength.

### Step 3: repeat (expert iteration)

- Use the new network for the play-outs, label again, train again. Stop when a round no longer passes the gate.
- Keep every round's network, labels, seeds and gate result in its run folder.

### Step 4: teach the language model

- Build language-model data from the strongest labels with the same prompt and answer format as now
  (`scripts/llm-data.ts`, with the lookahead's move instead of league-v2's, and reasons from the computed
  numbers). Keep the explain, coach and chat jobs so the model still talks.
- Fine-tune with the same LoRA recipe (`ml/llm/finetune.py`), then measure it on the gate's deals against
  league-v2 directly and against the bots, and confirm once on fresh deals before it replaces v2.
- **Success:** it beats league-v2 head-to-head with the 95% range above zero, and passes the browser gate.

## What to decide before starting

| Question | Why it matters |
|---|---|
| How many play-outs per move? | More is stronger but slower; Step 1 measures the trade-off |
| Which opponents to label against? | Labels fitted to league-v2 alone lost to the rule bots before (run 1 of the loop); keep all three views |
| Should the stronger network replace the Grandmaster? | If yes, the language model is behind again; if no, the game's strongest bot is not its best available |
| How many deals to measure on? | Gains of a few hundredths of a chip need about 1,000 deals or more to show |

## Risks

- The lookahead bot may not beat league-v2 by much, because its play-outs use league-v2 itself. Then the gains
  stay small, as in the loop.
- Each round may add less than the last; the gate will show when to stop.
- A language model copies about 80 to 85% of its teacher's moves (learning curve), so it may land below a
  network trained on the same labels. Training on more labels, or longer, may close part of that gap.

## Records to keep

As for every run ([reproducibility](reproducibility.md)): the commit (runs refuse uncommitted code), seeds,
settings, every label file's hash, every gate result, and a log that includes what did not work.
