# Reproducibility: can someone else do what we did?

A record of every result's inputs, in the spirit of good practice for regulated work: each result names its
code version, data, seed, settings and environment, and each claim says whether it was **checked by doing it
again**, only **recorded**, or is a known **gap**. Gaps are listed openly, not hidden.

Last reviewed: 2026-12-15.

## Short answer

- **The game, the engine, the rule bots and the networks:** yes. Code and models are in git, every measurement
  has its seed, and `npm run check` checks the whole thing on any computer.
- **The language model's training data:** yes, byte for byte, and ready to use: v1, v2 and v3 are in the Hugging
  Face dataset `HugMamu/ai-poker-player-llm-data` (private until the owner publishes it), with their hashes. Anyone
  can also build them again from a seed in minutes; this was tested (below).
- **The language model's training:** yes, to the same quality, but not to the identical bit: GPU training is
  not exactly deterministic. The recipe, settings, versions and base model commit are all recorded.
- **The self-play loop's own hands and labels:** only on the GPU PC. They can be made again by running the loop
  with the recorded seeds, but GPU answers can differ slightly, so not identically. See gaps.

## Evidence: things done twice

| What | How it was checked | Result |
|---|---|---|
| Language-model data v3 (`ml/llm/data/v3`) | Rebuilt on 2026-12-15 with `npm run llm:data -- --hands 3000 --out <folder>` (seed 190,000,000) and compared SHA-256 with the copy the models trained on | **Identical**: train `f6893d45…`, held-out `d209a111…` |
| Language-model data v1 and v2 | Rebuilt from the commits that made them (see below) and compared with the hashes in `ml/runs/2026-12-14-llm-v1/run.json` and `-v2/run.json` | **Identical** (rebuilt 2026-12-15 at `99c24f9^` and `7e48a72^`): v1 train `2c8d9027…`, held-out `df65f9d6…`; v2 train `86ff4b6e…`, held-out `47d9cb42…` |
| Python engine vs TypeScript engine | Fixtures written by TypeScript, checked by Python (`ml/tests`) on every `npm run check` | Identical on 112 whole hands and 609 hand rankings |
| Python move prompt vs the game's prompt | `ml/tests/test_llm_prompt.py` on 135 positions | Identical word for word |
| Batched vs one-at-a-time model answers | Checked at the start of every loop cycle | 16 of 16 the same each time |
| Merging a LoRA changes nothing by itself | Merged an untrained LoRA into v2 | All 286 weights equal, 400 of 400 same answers |
| v2 in the browser gate | Run twice on the same seed | Same results both times |

## How to rebuild each result

| Result | Code version | Command | Inputs | Record |
|---|---|---|---|---|
| Networks (imitation, self-play, evolution, league) | the commit of the gate file | `npm run imitation:data`, `python ml/train_*.py`, `npm run network:gate` | seeds in each gate file | `ml/models/*.gate.json`, [ml/README.md](../ml/README.md) |
| LLM data v1 | `b23900f` (until `99c24f9`) | `npm run llm:data -- --hands 3000 --out ml/llm/data/v1` | seed 190,000,000, league-v2 (sha256 in `data-info.json`) | `ml/runs/2026-12-14-llm-v1/data-info.json` |
| LLM data v2 | `99c24f9` (until `7e48a72`) | same, `--out ml/llm/data/v2` | same | `ml/runs/2026-12-14-llm-v2/data-info.json` |
| LLM data v3 | `7e48a72` or later | same, `--out ml/llm/data/v3` | same | `ml/llm/data/v3/info.json` |
| lfm3-v1, lfm3-v2 | the run's commit | `ml/llm/finetune.py` (or the Kaggle notebook) with `DATA_DIR` set; every setting is in `run.json` | base `LiquidAI/LFM3-1.7B` at commit `40ebe0aa…`, data above | `ml/runs/2026-12-14-llm-v*/run.json` |
| ONNX export for the browser | — | Liquid AI's exporter at commit `26857c2e…`: `uv run --no-dev lfm3-export <merged folder> --precision q4f16` | the merged 16-bit model | [LLM handbook](llm-handbook.md) |
| Self-play loop | `phase-5-loop` merge (`9aea8bb`) | `python ml/llm/loop.py --work <dir> --start <v2 folder> --replay ml/llm/data/v3 --cycles 4 --hands 2500 --samples 64 --deals 400` | play seed 300,000,000, arena seed 400,000,000 | [loop log](../ml/runs/2026-12-14-llm-loop/log.md) |
| Confirmation | same | `python ml/llm/confirm.py ... --deals 1200` | seed 410,000,000 | loop log |
| Learning curve | `6aa2268` | `python ml/llm/learning_curve.py --work <dir> --base <LFM3 folder> --data ml/llm/data/v3` | seed 420,000,000, data v3 | [curve.json](../ml/runs/2026-12-14-llm-loop/curve.json) |
| Charts | any | `python3 ml/analysis/charts.py` | the records above | [ml/analysis](../ml/analysis/README.md) |

Seeds are kept in separate ranges so no measurement is made on deals that were used to train or choose a model:
network training 30M to 160M, network gates 80M to 90M, critique 180M, language-model data 190M, its browser
gate 195M, the loop's play 300M, its arena 400M, confirmation 410M, learning curve 420M.

## Environment of the GPU runs

The language-model training, the loop and the learning curve ran on one machine:

| | |
|---|---|
| GPU | NVIDIA GeForce RTX 4070 Ti (12 GB), driver 610.88 |
| System | Windows 11 with WSL2 Ubuntu (kernel 6.18.58.1), 25 GB RAM, 24 cores |
| Python | 3.12.16 |
| Packages | torch 2.14.1, transformers 5.18.0, unsloth 2026.12.8, unsloth_zoo 2026.12.6, trl 1.19.0, peft 0.22.0, datasets 4.8.5, accelerate 1.16.0, bitsandbytes 0.51.0, triton 3.8.0, xformers 0.0.36, numpy 2.3.5 |

The same notebook also runs on Kaggle and Colab (`ml/llm/finetune.ipynb`); it records its own versions in
`run.json`.

## Using another model

Nothing in the method is tied to LFM3:

- **Training** (`ml/llm/finetune.py`, `train_cycle.py`): change `MODEL_ID` (and `MODEL_REVISION`) to any model
  Unsloth supports; the data is plain chat examples, the LoRA targets are found from the model's layers.
- **Loop and measurements** (`loop.py`, `learning_curve.py`, `compare_precision.py`): take any merged model
  folder that `transformers` can load.
- **Browser**: the export step is the limit. Liquid AI's exporter only handles Liquid AI's models; another model
  needs its own ONNX export (for example from the ONNX community) and runs through Transformers.js, which the
  speed test already supports (`apps/web/src/speedTest/models.ts`).
- Only LFM3-1.7B has been taken through every step. LFM2.5-1.2B and SmolLM3-3B were speed-tested only.

## Known gaps (and what would close them)

| Gap | Effect | To close it |
|---|---|---|
| GPU training is not bit-for-bit deterministic | A retrained model plays almost, not exactly, the same | Accept, and compare on the gate instead of by weights (done) |
| The loop's hands and labels, `lfm3-loop-02` and the learning-curve models existed only on the GPU PC | If that PC was lost, they were gone | **Closed 2026-12-15:** all records (hands, labels, arena results, logs, learning curve, 4-bit comparison) are in the private dataset `HugMamu/ai-poker-player-loop-records`; v2's 16-bit weights and LoRA adapter in `HugMamu/ai-poker-player-lfm3-v2-16bit`. The learning-curve models and `lfm3-loop-02` were deleted: their results are recorded and they can be retrained from the seeds |
| `auto-v1` ran with uncommitted changes (its log says so) | Its exact code is not in git | The network loop records this in every log; it could refuse to start instead |
| The language-model runs before 2026-12-15 afternoon did not record their code version (the GPU machine ran copied files, not a git checkout) | Their code had to be reconstructed | **Closed:** the confirmation, 4-bit comparison and learning curve are proven exact by comparing files with git; runs 1 to 4 are reconstructed by time ([loop log](../ml/runs/2026-12-14-llm-loop/log.md#code-versions-of-these-runs-reconstructed-2026-12-15)). Runs now record the commit, refuse uncommitted code unless `--allow-uncommitted`, and the GPU machine runs from a git checkout |
| The Kaggle pipeline test (Phase 5, step 2) has no `ml/runs` folder | Its record is only the roadmap text | Low impact: it was a test of the pipeline, not a model in use |
| Exact package versions of the GPU machine were not pinned in a lock file before 2026-12-15 | A later install may differ | Versions recorded above; a pinned `requirements` file for the GPU side would close it |
| The GitHub CI could not run on the last two merges (Actions billing) | Those merges were checked locally only | `npm run check` gives the same checks locally; re-run CI when Actions work |
