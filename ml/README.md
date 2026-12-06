# ml: machine learning in Python (roadmap Phase 3)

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

## Speed (Apple M4, one core, complete hands with settlement)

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
npm run imitation:train                 # about 10 s on an M4; writes ml/models/imitation-v1.json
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
