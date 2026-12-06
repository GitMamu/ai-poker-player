# ml: machine learning in Python (roadmap Phase 3)

Plain Python 3.12 or newer, standard library only so far. Run everything from the repository root.

| Module | What it is |
|---|---|
| `poker_ml/observation.py` | The observation and action spec, version 1 ([docs/observation-spec.md](../docs/observation-spec.md)) |
| `poker_ml/engine.py` | A port of the TypeScript engine (`packages/poker-engine`) for training. The TypeScript engine stays authoritative. |
| `poker_ml/env.py` | `HoldemEnv`: one hand at a time from one seat, with opponent policies in the other seats |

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
