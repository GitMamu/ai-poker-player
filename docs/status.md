# Project status (2026-12-15)

One page to see where everything stands: what the game has, which AI plays at each level, which models exist,
where every file lives, and what is open. Details are linked; this page is kept short on purpose.

## The game

Live at [ai-poker-player.vercel.app](https://ai-poker-player.vercel.app), deployed by Vercel from `main` on
every merge. Fixed-limit Texas Hold'em for 2 to 8 seats in the browser, with no server: every bot runs on the
player's device.

| Area | What it is | Status |
|---|---|---|
| Table and tabs | Play, replay, stats, coach, poker helper, four languages | Done (Phase 1) |
| Bot arena | Pick 2 to 12 bots; every one plays every other on the same deals and a table ranks them | Done (1.10) |
| Live evolution | Breed rule-based bots generation by generation in the page and watch them improve | Done (1.11) |
| Bot builder, daily challenge, tutorial, share a hand | Product features | Done (Phase 1) |
| Thinker, Reader, explanations, self-critique, strategy charts, exploitability meter | Smarter agents and analysis | Done (Phase 2) |
| Language-model opponent and coach (beta) | Plays, talks at the table, chats, answers questions about a hand | Done (Phase 5), needs the model to be public on Hugging Face (see below) |
| Online play | Multiplayer rooms, spectators, tournaments, leaderboard | Not started (Phase 6) |

## Who plays at each difficulty level

Each level beats the one below it on measured deals ([README](../README.md#the-opponents-from-simple-rules-to-a-learning-ai)).

| Level | Bot | How it decides |
|---|---|---|
| Beginner | Random | Any legal move |
| Easy | Careful | Plays only good cards |
| Medium | Caller | Always calls |
| Hard | Aggressive | Raises a lot |
| Expert | Calculator (`probability`) | Rates its cards by their chance to win |
| Champion | Best evolved rule bot | Bred by evolution from many rule bots |
| Master | Thinker | Plays the hand out about 200 times in its head before each move |
| **Grandmaster** | **league-v2** (neural network) | Trained by self-play, evolution and a league with exploiters; champion since 2026-12-10 |
| Language model (beta, separate from the ladder) | **LFM3-1.7B fine-tuned, v2** | Learned league-v2's moves; close to it in strength, and it can talk |

## The AI models

| Model | Kind | Role now | Where | Record |
|---|---|---|---|---|
| league-v2 | Network (JSON weights) | **Grandmaster**, teacher of the language model | GitHub `ml/models/league-v2.json` | [gate](../ml/models/league-v2.gate.json) |
| imitation-v1, selfplay-v1, evolved-v1, league-v1 | Networks | Past candidates; selfplay-v1 and evolved-v1 are in the hall of fame | GitHub `ml/models/` | [networks analysis](../ml/analysis/networks.md) |
| auto-v1, auto-v2 | Networks | Rejected by the autonomous loop | Not committed (weights ignored by git); retrainable from the seed and command in the run log | `ml/runs/2026-12-12-auto-v*` |
| **lfm3-v2** | Language model, LoRA on LFM3-1.7B, 1.4 GB at 4 bits | **The game's language model** | Hugging Face `HugMamu/ai-poker-player-lfm3-v2` (browser, 4-bit) and `HugMamu/ai-poker-player-lfm3-v2-16bit` (full 16-bit weights and the LoRA adapter), both **private** | `ml/runs/2026-12-14-llm-v2` |
| lfm3-v1 | Language model | First version, moves only; kept to compare | Hugging Face `HugMamu/ai-poker-player-lfm3-v1`, **private** | `ml/runs/2026-12-14-llm-v1` |
| lfm3-loop-02 | Language model from the self-play loop | Not confirmed (+0.02, could be luck); not used | Deleted 2026-12-15 (its hands, labels and results are in the loop-records dataset) | [loop log](../ml/runs/2026-12-14-llm-loop/log.md) |
| Learning-curve models (6) | Language models from the base, 250 to 9,595 examples | Measurement only | Deleted 2026-12-15; results in the loop-records dataset and the repo | [learning curve](../ml/analysis/llm-learning-curve.md) |

The hall of fame (`ml/models/hall-of-fame.json`): thinker, selfplay-v1, evolved-v1, league-v2. Every new
network must hold its own against all of them.

## Where everything lives

| Thing | Where | Why there |
|---|---|---|
| Code, docs, network models, run records, analysis | GitHub `GitMamu/ai-poker-player` (private) | Small text files, versioned |
| Language-model weights (ONNX q4f16) | Hugging Face, private | Gigabytes; the browser downloads them from there |
| Language-model training data (v1, v2, v3) | Hugging Face dataset `HugMamu/ai-poker-player-llm-data`, **private** (with a dataset card and hashes); also rebuildable from a seed with `npm run llm:data` | Others can train on it with `load_dataset(...)`; rebuilds byte for byte ([reproducibility](reproducibility.md)) |
| Self-play loop and learning-curve records (hands, labels, arena results, logs) | Hugging Face dataset `HugMamu/ai-poker-player-loop-records`, **private** (personal paths removed) | The raw evidence behind the loop log and the charts |
| 16-bit originals of v1 and v2, LoRA adapters, GGUF backups | GPU PC (`~/poker-llm/`); v2's 16-bit weights and adapter also on Hugging Face | Large; not needed by the game |
| The fine-tuning recipe | `ml/llm/finetune.py` (also as a Kaggle notebook), settings recorded in each `run.json` | [LLM handbook](llm-handbook.md) |

## Checks

`npm run check` runs every check of the GitHub CI on your own computer (tests, type check, build, engine
fixtures, Python tests). GitHub CI runs the same on Ubuntu, macOS and Windows when Actions minutes are available.

## Open

1. **Make the game's language model public** on Hugging Face (`HugMamu/ai-poker-player-lfm3-v2`), or the live
   site cannot download it for players; the dataset (`HugMamu/ai-poker-player-llm-data`) too, if others should
   train on it. The owner does this.
2. **A stronger language model needs a stronger teacher.** It copies league-v2 and reaches close to its level;
   more data and self-play did not pass it ([why](../ml/analysis/llm-learning-curve.md#why-it-looks-like-this)); the plan to get past it: [stronger than the Grandmaster](plan-stronger-than-grandmaster.md).
3. **GitHub Actions** are blocked by billing; `npm run check` covers it meanwhile.
4. Phase 6 (online play) has not started. Full list: [roadmap](roadmap.md).
