# ml: machine learning in Python (roadmap Phases 3 and 4)

Run everything from the repository root. The engine, environment and their tests need only Python 3.12 or
newer. Training needs PyTorch and NumPy in a local environment (`ml/.venv`, not committed):

```bash
uv venv --python 3.13 ml/.venv
uv pip install --python ml/.venv/bin/python -r ml/requirements-train.txt
```

| Module | What it is |
|---|---|
| `poker_ml/observation.py` | The observation and action spec, version 1 ([docs/observation-spec.md](../docs/observation-spec.md)) |
| `poker_ml/engine.py` | A port of the TypeScript engine (`packages/poker-engine`) for training. The TypeScript engine stays authoritative. |
| `poker_ml/env.py` | `HoldemEnv`: one hand at a time from one seat, with opponent policies in the other seats |
| `train_imitation.py` | Imitation training (3.3): a network learns to copy the Thinker |
| `poker_ml/bots.py` | The six rule-based bots, ported as training opponents; same moves as TypeScript (`bots-v1.json`) |
| `train_selfplay.py` | Self-play fine-tuning (3.4): PPO from the imitation network |
| `evolve_networks.py` | Evolving network weights (4.2): a population trains, plays a tournament, and the better half survives |
| `poker_ml/evolution.py` | The evolution's bookkeeping: selection, mutation, seed ranges and lineage, without PyTorch |
| `train_league.py` | League training (4.3): exploiters find the champion's weaknesses, and it trains against them |
| `poker_ml/league.py` | The league's bookkeeping: style agents, seed ranges and the weakness verdict, without PyTorch |
| `autonomous_loop.py` | The autonomous training loop (4.4): train, measure in TypeScript, promote only if better, log it |
| `poker_ml/loop.py` | The loop's bookkeeping: candidate names, seeds, the decision and the readable log |
| `runs/` | One folder per loop run: `run.json`, `log.md` and each step's output |
| `analysis/` | Every analysis with charts and why each result came out as it did ([index](analysis/README.md)) |
| `llm/` | The language model: fine-tuning recipe (`finetune.py`), self-play loop, learning curve ([handbook](../docs/llm-handbook.md)) |
| `../scripts/critique-data.ts` | The champion's flagged mistakes as training data (4.5), in TypeScript like the critique itself |
| `models/` | Trained models, each with its seeds, data summary and results |

```bash
python -m unittest discover -s ml/tests -t ml   # the Python tests (CI runs them too)
python ml/benchmark_engine.py 3000             # Python engine speed
npm run engine:benchmark-scripted 20000        # the same hands in the TypeScript engine
```

## Keeping Python and TypeScript the same

Both fixture files are written by TypeScript and checked by Python:

- `fixtures/observation-v1.json` (`npm run observation:fixtures`): encodings and masks of 220 decisions.
- `fixtures/engine-v1.json` (`npm run engine:py-fixtures`): seeds, random streams, shuffles, 609 hand
  rankings, and 112 whole hands at 2 to 8 seats with short stacks, side pots and odd chips. Every state of
  every hand is compared through a hash of its canonical JSON, then the pots, winners and payouts.

A vitest test fails if a fixture file no longer matches what TypeScript writes, and the Python tests fail if
Python differs from it. After a deliberate engine change: regenerate, then fix Python until its tests pass.

## Speed (one laptop CPU core, complete hands with settlement)

| | 2 seats | 6 seats |
|---|---|---|
| TypeScript engine | 56,000 hands/s | 7,000 hands/s |
| Python engine | 12,500 hands/s | 3,700 hands/s |
| Python `HoldemEnv`, encoding every learner decision | 13,700 hands/s (27,000 decisions/s) | 5,100 hands/s (21,000 decisions/s) |

The Python port was 6 times slower than TypeScript until hand ranking read the best hand straight off the
seven cards instead of trying all 21 five-card combinations (`evaluate_hand`; the step-for-step port is kept
as `evaluate_hand_reference` and tested against it on 20,000 random hands). Training will spend more time in
the network than in the engine, and hands run in parallel across cores, so this is fast enough.

## Imitation training (roadmap 3.3)

```bash
npm run imitation:data -- 60000 8000   # the Thinker's decisions, about 70 s; writes ml/data/ (not committed)
npm run imitation:train                 # about 10 s on a laptop; writes ml/models/imitation-v1.json
npm run network:evaluate -- ml/models/imitation-v1.json 1000   # chips per hand against every level, about 3 min
```

The teacher is the Thinker, sitting in one seat of a table of 2, 3 or 6 seats whose other seats are drawn from
the built-in bots. Training hands start at seed 30,000,000, validation at 40,000,000 and the strength
measurement at 50,000,000, so each is measured on deals it was not chosen on.

`imitation-v1` (two hidden layers of 256, 112,387 weights, 20 epochs, seed 1):

- Agrees with the Thinker on 87.4% of held-out decisions (93.3% of training decisions).
- Chips per hand on 1,000 fresh deals, with the Thinker on the same deals for comparison:

| Opponents | 2 seats | 3 seats | 6 seats |
|---|---|---|---|
| Champion | +0.51 (Thinker +0.69) | +0.82 (+1.17) | +1.47 (+2.31) |
| Expert | +0.90 (+1.14) | +1.10 (+1.53) | +1.89 (+2.84) |
| Master (the Thinker) | -0.24 | -0.10, within noise | -0.06, within noise |

It beats every level up to the Champion at every table size, with the whole 95% range above zero, but it
wins less than its teacher, most at 6 seats: it copies the Thinker's choices without the Thinker's 200
simulated run-outs per decision. `packages/agents/src/network.ts` runs it in TypeScript; a test checks its
scores against PyTorch's on samples stored in the model file, and another that it beats the Champion on fresh
seeds.

## Self-play fine-tuning (roadmap 3.4)

```bash
npm run selfplay:train -- --iterations 300 --hands 5000 --lr 3e-5 --mix 0.5,0.25,0.25   # about 11 minutes
npm run network:evaluate -- ml/models/selfplay-v1.json 1000
```

PPO (clipped, with a separate value network trained alone for the first 3 rounds) starts from the imitation
network. Each hand is a table of 2, 3 or 6 seats, and every other seat is drawn from three groups with fixed
shares: the rule-based bots, the frozen imitation network (standing in for the Thinker, which is not ported),
and the league (the learner itself and a snapshot every 10 rounds). The reward is the net chips at the end of
the hand. Rollouts use seeds from 60,000,000 on.

**What went wrong first.** The first two runs drew opponents evenly from one pool that gained a snapshot every
10 rounds, so by the end about 30 of 37 opponents were copies of the learner. Their progress check (against
the imitation network) kept rising, but in TypeScript they had lost much of their edge over the rule-based
bots: against the Aggressive bot at 6 seats the faster run went from +2.21 to -0.07 chips per hand. Fixed
shares per group, and a progress check against the Champion as well, solved it.

**Choosing the model.** Three runs were measured on 1,000 deals from seed 50,000,000 (learning rate 3e-5 with
the old pool, and shares 50/25/25 and 65/20/15). The 50/25/25 run was best against the Champion and the
Thinker, and became `selfplay-v1`. Because it was picked on those deals, its key results were measured again
on fresh seeds (52,000,000 on, 2,000 deals), and a test re-checks them on 53,000,000 on:

| Opponents | 2 seats | 3 seats | 6 seats |
|---|---|---|---|
| Thinker (Master) | **+0.26** (0.13 to 0.39) | -0.04, level | 0.00, level |
| Champion | +0.70 (imitation +0.51) | +1.13 (+0.82) | +1.47 (+1.47) |

It is the first bot to beat the Thinker heads-up, and it beats every level at every table size. It still
wins less than the imitation network from the weakest bots at 6 seats (for example +5.24 against a table of
Random bots, against +6.88), where the Thinker's style of raising a lot pays most.

## Evolving networks (roadmap 4.2)

```bash
npm run network:evolve                       # about 9 minutes on 10 cores; writes ml/models/evolved-v1.json
ml/.venv/bin/python ml/add_parity_samples.py ml/models/evolved-v1.json
npm run network:gate -- ml/models/evolved-v1.json [--promote]
```

A population (`--population 6`) starts from the champion, each member with its own learning rate and entropy
bonus (`--lrs`, `--entropies`), and trains with the same PPO as self-play (`train_selfplay.Trainer`), one process
per member. Opponent seats are drawn in fixed shares (`--mix 0.4,0.3,0.3`): the rule-based bots, the fixed
networks `imitation-v1` and `selfplay-v1`, and the population itself as it stood at the start of the generation.
After each generation (`--iterations 12` of `--hands 4000`) every member plays, on fresh deals (from 120,000,000 on,
each played from both seats heads-up):

- every other member heads-up,
- the champion heads-up, and at a 6-seat table against five copies of it,
- the rule-based Champion heads-up (recorded, not scored).

Its fitness is the average of the first three. The better half is kept; each of the rest is replaced by a copy of a
kept member, weights and optimizer state, with its two settings each multiplied by 0.5, 0.8, 1.25 or 2
(`poker_ml/evolution.py`). Training seeds start at 100,000,000, one range per member and generation. The model file
records every generation (members, parents, settings, scores, who was removed) and the winner's lineage.

The first run (`--seed 1`, defaults) took 9 minutes. The larger learning rates did best early (1e-4 led
generation 0), and the winner `evolved-v1` descends from that member: `g0-m2 -> g3-c1 -> g5-c1`. Its own
tournament put it +0.08 big blinds per hand (±0.05) ahead of `selfplay-v1` heads-up. The gate, on its own deals in
TypeScript:

| Model | Against | Heads-up | 3 seats | 6 seats | Result |
|---|---|---|---|---|---|
| `evolved-v1` | `selfplay-v1` | +0.09 to +0.27 | -0.02 to +0.21 | -0.07 to +0.12 | **passed**, shipped until `league-v2` |
| | Thinker (hall of fame) | +0.02 to +0.28 | | | |
| | rule-based Champion | +0.51 to +0.83 | +0.90 to +1.35 | +1.07 to +1.63 | |

## League training (roadmap 4.3)

```bash
npm run network:league                       # about 5 minutes; writes ml/models/league-v2.json
ml/.venv/bin/python ml/add_parity_samples.py ml/models/league-v2.json
npm run network:gate -- ml/models/league-v2.json [--promote]
```

**Why:** a network trained against a fixed set of opponents can have blind spots that none of them happens to hit.
League training looks for those on purpose and trains them away, the idea behind AlphaStar's league.

The main agent starts as the champion (the newest member of the hall of fame, or `--start`). Each round
(`--rounds 6`) has three steps, in order:

1. **Find.** Two exploiters (`--exploiter-lrs 1e-4,3e-4`) start as copies of the main agent and train with PPO
   (`--exploiter-iterations 24`) only against it, heads-up. Their one job is to beat it.
2. **Fix.** The main agent trains (`--iterations 12`) against the league, in fixed shares (`--mix 0.3,0.35,0.35`):
   the rule-based bots; the hall of fame's networks, `imitation-v1` (`--anchors`: a copy of the Thinker, which is
   not ported to Python) and three **style agents**, the champion with its move scores shifted to play tight,
   loose or as a bluffer (`poker_ml/league.py`); and itself with every exploiter so far, this round's included.
3. **Check.** On fresh deals (from 160,000,000 on), each new exploiter plays the main agent from before and after
   step 2. If it clearly won before (the whole 95% range above zero), it **found** a weakness; if it no longer
   clearly wins after, the weakness was **closed**. The main agent is also measured against the starting champion,
   the rule-based Champion and the style agents. Earlier exploiters are not measured again.

Training seeds start at 130,000,000, one range per agent and round; every choice comes from `--seed`, and two runs
with the same seed give the same file, whatever the number of processes. `--out` may not name a model in the hall
of fame, so a run cannot overwrite a shipped file.

**Two runs, both from `evolved-v1` with `--seed 1`.** The first (`league-v1`, without the Thinker's copy:
`--start evolved-v1 --anchors "" --out ml/models/league-v1.json`) beat `evolved-v1` but was only level with the
Thinker. That is why the gate now asks Grandmaster to clearly beat the Thinker (rule 5 below), and `league-v1`
fails it. The second (`league-v2`, the defaults) added `imitation-v1` to the pool and passed every rule, with a
larger edge over the Thinker than `evolved-v1` had. In its run the exploiters found small weaknesses in every
round (about +0.05 to +0.13 big blinds per hand); three were closed in their own round (rounds 0 and 3), the
others stayed open when measured. So the league makes the champion stronger, but not yet unexploitable. The gate,
on its own deals in TypeScript:

| Model | Against | Heads-up | 3 seats | 6 seats | Result |
|---|---|---|---|---|---|
| `league-v2` | `evolved-v1` | +0.04 to +0.27 | -0.08 to +0.14 | -0.04 to +0.10 | **passed**, ships |
| | Thinker (hall of fame) | +0.13 to +0.42 | | | |
| | `selfplay-v1` (hall of fame) | +0.06 to +0.30 | | | |
| | rule-based Champion | +0.49 to +0.78 | +0.63 to +1.05 | +0.51 to +0.99 | |
| `league-v1` | `evolved-v1` | +0.03 to +0.26 | -0.11 to +0.09 | -0.06 to +0.09 | failed: only level with the Thinker (-0.20 to +0.07) |

## The autonomous training loop (roadmap 4.4)

```bash
npm run network:loop                         # one cycle, about 6 minutes
npm run network:loop -- --cycles 3           # three cycles; each starts from the champion of its time
npm run network:loop -- --no-promote         # measure and log, but never ship
npm run network:loop -- --train-on-critique  # also train on the champion's flagged mistakes (4.5; see below)
npm run network:loop -- -- --rounds 8        # options after a second -- go to league training
```

**Why:** every earlier model was trained, checked and promoted by hand, step by step. The loop does the whole
cycle in one command, the same way every time, and writes down what it did and why, so improving the bot no
longer depends on someone remembering the steps.

One cycle:

1. **Train.** League training (4.3) from the current champion makes a candidate, named `auto-v1`, `auto-v2`, and
   so on. Its self-play hands are the training data. The seed is one above the highest already used from that
   champion, because the same seed from the same champion would only repeat the same model.
2. **Reference scores.** `add_parity_samples.py` adds the scores the app's parity test checks.
3. **Gate.** The promotion gate plays the exported file in the TypeScript engine, the same file and engine the app
   uses, so it measures exactly what would ship.
4. **Decide.** Only a candidate that passes every rule is promoted. One that fails is not, and the log lists the
   rules it failed. A crash at any step is recorded as an error, never as a decision.

Each run writes `ml/runs/<date>-<candidate>/`: `run.json` (commit, seeds, settings, commands, times, the gate's
numbers and the decision), `log.md` (the same, to read) and each step's output. A candidate that is not promoted
moves there too, so `ml/models` holds only shipped models and earlier milestones; its model file is not
committed (it can be rebuilt from the seed), its gate record is. The loop never commits or pushes: the owner
reviews the result and does that.

The first run (`2026-12-12-auto-v1`, seed 1 from `league-v2`) ran end to end in about 5 minutes and was **not
promoted**: it was level with `league-v2` heads-up (-0.12 to +0.09 chips per hand) and only level with the
Thinker (-0.03 to +0.28), so it failed two rules. `league-v2` stays the champion.

## Critique feedback (roadmap 4.5)

```bash
npm run critique:data -- --out mistakes.jsonl   # the champion's flagged mistakes as training data
```

**What it does:** the self-critique (roadmap 2.4) reviews a network's heads-up play against the Thinker and the
rule-based Champion and flags every decision the coach's rules call a mistake. `npm run critique:data` writes
those as JSON Lines with the network's view of the decision (its observation and legal moves) and the better move.
`train_league.py --critique <file>` then adds a pull towards the better move to every policy update
(`--critique-weight 0.2` times its cross-entropy), and the loop does both with `--train-on-critique`. Every loop
run also measures the champion and the candidate on critique deals no model trained on (from 185,000,000; the
training mistakes come from 180,000,000), and the log compares them.

**What happened:** the first run with it (`ml/runs/2026-12-12-auto-v2`) worked on its own measure and failed on the
one that matters. On fresh deals the candidate's flagged mistakes fell from 2.63 to 0.31 per 100 decisions, but
it **lost to the champion** heads-up (-0.42 to -0.13 chips per hand), so the gate refused it. The reason is in the
data: 372 of the 378 mistakes were folds the coach would have called. The coach compares the hand's equity
against a **random** hand, but an opponent who bets or raises holds a stronger hand than random, so many of those
folds were right. Learning them turned the network into a player that calls too much.

So critique training stays an option, off by default, and the comparison stays on in every run as a measurement.
It needs a better yardstick before it can help, for example equity against the hands the opponent would actually
bet with. The gate did its job: a model that looked better by the critique's count never reached the app.

## Shipping a model: the promotion gate (roadmap 3.6)

```bash
npm run network:gate -- ml/models/<model>.json             # measure; writes ml/models/<model>.gate.json
npm run network:gate -- ml/models/<model>.json --promote   # and, if it passes, copy it into the app
```

A new model ships only if, on 2,000 fresh deals (its own seed range from 80,000,000 on, derived from its
file), it:

1. beats the current champion heads-up, with the whole 95% range above zero;
2. does not clearly lose to it at 3 or at 6 seats (the top of the range above zero);
3. still beats the rule-based Champion at 2, 3 and 6 seats, with the whole range above zero;
4. does not clearly lose heads-up to any earlier champion in the hall of fame (the top of the range above
   zero), so strength cannot quietly slide back over several promotions (roadmap 4.1);
5. clearly beats the Thinker heads-up (the whole range above zero): the shipped network is Grandmaster, the level
   above Master, so it must stay stronger than the Thinker, not only level with it (added with roadmap 4.3).

The hall of fame, `ml/models/hall-of-fame.json`, lists every champion in order: the Thinker (the champion
before any network passed), then each promoted model with the SHA-256 of its file. The newest member is the
current champion; `--promote` adds a passing model to the end. A test fails if the
shipped model has no passing gate record for that exact file (checked by SHA-256), so a model cannot reach
the app by accident. Add PyTorch reference scores first (`ml/add_parity_samples.py`) so the app's parity test
covers it.

| Model | Against | Heads-up | 3 seats | 6 seats | Result |
|---|---|---|---|---|---|
| `selfplay-v1` | Thinker | +0.17 to +0.42 | +0.03 to +0.33 | +0.04 to +0.35 | **passed**, shipped until `evolved-v1` |
| `evolved-v1` | `selfplay-v1` | +0.09 to +0.27 | -0.02 to +0.21 | -0.07 to +0.12 | **passed**, shipped until `league-v2` |
| `league-v2` | `evolved-v1` | +0.04 to +0.27 | -0.08 to +0.14 | -0.04 to +0.10 | **passed**, ships (see above) |
| `league-v1` | `evolved-v1` | +0.03 to +0.26 | -0.11 to +0.09 | -0.06 to +0.09 | failed: level with the Thinker heads-up (-0.20 to +0.07) |
| `imitation-v1` | `selfplay-v1` | -0.75 to -0.52 | -0.26 to +0.00 | -0.44 to -0.18 | failed (and lost to the Thinker heads-up, -0.35 to -0.18) |
