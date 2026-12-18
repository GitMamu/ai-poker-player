# Roadmap: beyond M7

This page plans the work after the tabbed browser lab ([PLAN.md](../PLAN.md),
M0–M7, all done). It is a plan, not a promise: each phase ships on its own, and
the order can change when something turns out to be harder than expected.

**How to read it**

- A **phase** is a theme that can ship on its own.
- Every feature has a number (`1.4` = Phase 1, feature 4). Numbers are in build
  order and are used in the [coverage checklist](#coverage-checklist).
- Every phase has the same parts: **Goal**, **Depends on**, **Features**,
  **Done when**.

## Contents

1. [Goals](#goals)
2. [Principles for every phase](#principles-for-every-phase)
3. [Phase map](#phase-map)
4. [Phase 0: Baseline and housekeeping](#phase-0-baseline-and-housekeeping)
5. [Phase 1: Product features on the current bots](#phase-1-product-features-on-the-current-bots)
6. [Phase 2: Smarter agents and analysis](#phase-2-smarter-agents-and-analysis)
7. [Phase 3: A learned policy network](#phase-3-a-learned-policy-network)
8. [Phase 4: League, hall of fame, and autonomous training](#phase-4-league-hall-of-fame-and-autonomous-training)
9. [Phase 5: Language model](#phase-5-language-model)
10. [Phase 6: Online play and shared data](#phase-6-online-play-and-shared-data)
11. [Decided](#decided)
12. [Open questions](#open-questions)
13. [Coverage checklist](#coverage-checklist)

## Goals

1. **A better product:** review, coaching, stats, and daily challenges.
2. **A stronger bot that learns:** a small learned policy that improves through
   imitation, self-play, and league training, and only ships when it beats the
   current champion on held-out deals.
3. **Bots that adapt and explain:** opponents that profile the human player
   after about ten hands, adjust, and can say why they acted.
4. **A language-model opponent:** a small fine-tuned language model you can play
   against in the browser, whose moves the engine checks like any bot's.
5. **Online play:** multiplayer tables and shared data, once the single-player
   product is solid.

This stays an educational project. Do not claim production-ready or strong
poker play; every strength claim needs a held-out evaluation with a seed and a
confidence interval.

## Principles for every phase

- **The engine stays pure.** `packages/poker-engine` keeps no DOM, React,
  `Math.random()`, or network calls. Everything new calls the engine; the engine
  never calls it. See [AGENTS.md](../AGENTS.md).
- **Determinism.** Every simulation, training run, daily challenge, and bot
  decision is reproducible from an explicit seed. A neural-network bot receives
  its RNG state as input and returns it as output, like the existing agents, so
  a replay always gives the same hand.
- **Models and generated text never change game state.** A model, including
  the language-model agent (5.3), only proposes an action; the engine validates
  it against the legal actions. Explanations and coach messages read recorded
  decision data and never write to it.
- **Ship on evidence.** A new model, bot, or setting replaces the current one
  only if it wins on held-out seeds that never influenced training or selection
  (the M5 rule, extended). The decision and its numbers are logged.
- **Data stays in the browser by default.** Profiles, stats, and settings live in
  `localStorage`. Anything sent anywhere is opt-in, anonymous, and documented
  before it is built. Every player is asked before their hands are used, and
  can decline or change their mind at any time. Stored formats are versioned, like `eventSchemaVersion`.
- **All new machine learning is written in Python** (PyTorch and the usual
  ecosystem), under a top-level `ml/` folder with its own pinned requirements
  and tests. Existing TypeScript learning code (Kuhn CFR, Q-learning, evolution
  of heuristic bots) stays as it is. Browsers load finished, exported model
  files and never train. Python is a development tool, like the PokerKit fixture
  generator, and is not needed to play, build, or run `npm test`.
- **The TypeScript engine is the authority.** Python training code must agree
  with it. Any rules logic used on the Python side is verified against fixtures
  generated from the TypeScript engine, and every promotion decision is measured
  in the TypeScript engine, not in Python.
- **Secrets stay out of git.** See the secrets rules in [AGENTS.md](../AGENTS.md).

## Phase map

| Phase | Theme | Needs a server? | State |
|---|---|---|---|
| 0 | Baseline and housekeeping | No | Done |
| 1 | Product features on the current bots | No | Done |
| 2 | Smarter agents and analysis | No | Done |
| 3 | A learned policy network (Python) | No (offline training) | Done |
| 4 | League, hall of fame, autonomous training (Python) | No (offline) | Done |
| 5 | Language model (LFM3-1.7B) | No (static model file) | Done 2026-12-14 (model v2 in the game, loaded from Hugging Face) |
| 6 | Online play and shared data | **Yes** | Planned |

```mermaid
flowchart LR
    p0["Setup"] --> p1["Game features"] --> p2["Smarter bots"] --> p3["Neural network"] --> p4["AI improves itself"]
    p2 --> p5["Talking AI"]
    p4 --> p6["Online play"]
    class p0,p1,p2,p3,p4,p5 done
    class p6 later
    classDef done fill:#1f883d,stroke:#116329,color:#ffffff
    classDef now fill:#bf8700,stroke:#7d4e00,color:#ffffff
    classDef later fill:#eaeef2,stroke:#6e7781,color:#24292f,stroke-dasharray:4 3
```

*Green = done, amber = in progress, grey = planned*

Phases 1–5 run entirely in the browser and deploy as static files, as today.
Phase 6 introduces the project's first server component.

---

## Phase 0: Baseline and housekeeping

**Goal:** record what exists, and finish the small items that should come before
any new feature.

**Depends on:** nothing.

**Already built (the starting point)**

| Area | What exists |
|---|---|
| Engine | Deterministic Texas Hold'em, 2–8 seats, side pots, three-raise cap, versioned event logs |
| Browser | Table, replay, import/export, odds helper, four languages, arcade intro |
| Bots | Check/call, random, conservative, aggressive, probability-aware heuristic bots |
| Learning | Kuhn CFR and Q-learning, a Hold'em Q-learning experiment (command line) |
| Evolution | Heads-up tournaments, top-k selection, mutation, lineage, held-out champion |
| Explanations | A provider-neutral explanation package, no model connected |
| Hosting | Static build on Vercel, deployed automatically from `main` |

**Features**

| # | Feature | Notes |
|---|---|---|
| 0.1 | License (done) | MIT, in `LICENSE`, so visitors may reuse the code. |
| 0.2 | Secret scan (done) | `gitleaks detect` 8.30.1 on the full history (112 commits, all refs) found no leaks on 2026-11-26. Re-run it right before any visibility change, and rotate any key that was ever committed. |

**Done when:** a license file exists and a clean `gitleaks detect` result has
been recorded.

---

## Phase 1: Product features on the current bots

**Goal:** make the existing app worth coming back to, with no new model.

**Depends on:** Phase 0. Builds on the engine, bots, replay format, odds worker,
and explanation package.

**Features, in build order**

| # | Feature | What it does | Builds on |
|---|---|---|---|
| 1.1 | **Hand review** (done) | Step through a hand with the pot, call cost, pot odds, and the acting player's win chance at every decision, plus a clickable list of all decisions. Any saved hand can be opened from the Stats tab. For a bot's move it also says why the bot chose it, from the reason the bot recorded (see 2.3). | Replay tab, `review.ts`, `handArchive.ts`, `odds.ts` |
| 1.2 | **Difficulty levels** (done) | Pick opponents from Beginner to a built-in evolved Champion, and since 2.1 the Thinker as Master. Levels are ordered by measured strength and re-checked by a test. | Baseline bots, Evolve champion |
| 1.3 | **Stats dashboard** (done) | Win rate, chips, how often you fold, check, call, and raise, preflop habits, results per opponent, bluff rate, and your biggest mistakes, from hands saved in your browser. | Event log, `localStorage`, coach (1.4) |
| 1.4 | **Coach mode** (done) | After each hand, says whether each decision was fine or a mistake, from pot odds and equity, and prices mistakes in chips. Also feeds the Stats coach section. | Odds worker, helper |
| 1.5 | **Opponent profile and "Exploit me" report** (done) | After 10 hands the Adaptive bot profiles you (how often you fold to bets and raise before the flop) and changes its bluff rate; the Stats tab report shows what it learned and how it would beat you. Built from the saved hands in `localStorage`, no backend. Only the bluff rate adapts, because it is the one change shown to help. | Stats (1.3), bot parameters |
| 1.6 | **Daily challenge** (done) | One fixed hand a day, the same cards for everyone, against an opponent that cycles through the six levels. Your first try counts; you copy your score to share. No server: the seed comes from the UTC date. | Deterministic engine, seed derivation |
| 1.7 | **Share a hand** (done) | A link that replays one hand: the seed, seat count and moves are encoded in the URL after `#`, so no server is involved, and the engine checks every move when the link is opened. | Serializable replays |
| 1.8 | **Bot builder** (done) | Three sliders (tightness, aggression, bluff rate) build a bot you can test against all six built-in bots, save, edit, play against, and compare with others. | Evolve genome parameters |
| 1.9 | **Tutorial hands** (done) | Four guided hands (the buttons, hand rankings, pot odds, bluffing), each a fixed seed against a fixed bot, with live numbers, move-by-move judgment from the coach's rules, and progress saved in the browser. | Seeded hands, helper, coach (1.4) |
| 1.10 | **Bot-vs-bot arena** (done) | Pick two to twelve bots and every one plays every other on the same deals; a table ranks them and lists every matchup. CFR cannot join: it plays Kuhn poker, not Hold'em, so the page points to the Learn tab for it. | Bots tab, lab worker, Learn tab |
| 1.11 | **Live evolution page** (done) | Each generation appears as it finishes, with a progress bar. A table gives the best bot's win rate and chips per deal (with a 95% range) against five fixed built-in bots on the same fresh deals, so generations can be compared, and how its strategy moved since the last generation. | Evolve tab, lab worker, evolution package |

**Rules for this phase**

- Coach and review figures come from recorded numbers (equity, pot odds), never
  from free-form generation.
- The opponent profile needs a minimum sample before it changes bot behaviour,
  and the report states how few hands it is based on.

**Done when:** each feature has tests for its core logic (profile math, stats
from a fixed event log, the daily seed being identical for everyone on a given
date, a share-link round trip), and all features work in the deployed app.

---

## Phase 2: Smarter agents and analysis

**Goal:** bots that think before they act, watch the player, and can justify
what they did.

**Depends on:** Phase 1 (stats and profile). All agents are pure data-in/data-out
agents in `packages/agents`, runnable in a Web Worker.

| # | Feature | What it does |
|---|---|---|
| 2.1 | **Strategy-search agent** (done) | Before each decision, simulates seeded random outcomes (Monte Carlo) with the engine to estimate its chance to win from its own cards **and the board**, and compares it with the pot odds. Every other bot scores only its two hole cards and ignores the board, so this is the first bot that plays the flop, turn and river on what is really there. Has an iteration budget and a seed taken from its RNG state, so it stays deterministic, and records its numbers as a reason (2.3). **Built as the Thinker**, the new top difficulty level Master: 200 run-outs per move, raises at 1.1 times a fair share (tuned from 1.3), calls at the pot odds plus 5 points, never bluffs. It beats every built-in bot, the Champion by about 1.6 to 1.9 chips per deal (see [The Thinker](project-reference.md#the-thinker-strategy-search)). |
| 2.2 | **Opponent-modelling agent** (done) | Watches a player live and tells the bot, for example, "this player bluffs the river too often". Extends the 1.5 profile. **Built as the Reader:** the Thinker (2.1) plus your profile, rebuilt after every hand. It bluffs 10% against a player who folds a lot (about +0.04 chips per deal; small, because the tuned Thinker already never bluffs and raises thin, which was the Reader's first edge against callers); each change was measured in paired deals and confirmed on seeds it was not chosen on (see [The Reader](project-reference.md#the-reader-opponent-modelling-roadmap-22)). Habits per street, such as river bluffs, are not tracked yet. |
| 2.3 | **Explain agent** (done) | Answers "why did you fold?" in plain language from the recorded decision data, so it cannot invent reasons. Every bot records a `BotReason` with each move, the reason is saved inside the move in the hand's event log, and the Replay decision panel explains it in four languages (see [Why a bot moved](project-reference.md#why-a-bot-moved)). A test plays hands with every built-in bot and fails if any explanation, in any language, quotes a number that is not in the record. Shared-hand links do not carry reasons, so their bot moves say none was saved. |
| 2.4 | **Self-critique agent** (done) | After each hand, reviews whether the bot played well and records flagged mistakes as training data for later rounds. Reuses the coach's rules (1.4) on the bot's own decisions rather than building a second judge. **Built** in the Bots tab: a bot plays seeded hands, the coach judges each of its decisions, and the flagged mistakes download as versioned JSON Lines records (see [Self-critique](project-reference.md#self-critique)). It found the Calculator folding when checking was free. |
| 2.5 | **Ask the coach** (moved to 5.4) | A chat about a hand needs a language model to be useful, so it is built with Phase 5 (5.4). The number stays so links do not break. |
| 2.6 | **Strategy visualiser** (done) | Hand charts showing which hands a bot raises or folds from each position. **Built** in the Bots tab: the 13 x 13 grid of starting hands for any bot, first to act or facing a raise, coloured by how often it raises, calls, checks or folds (see [Strategy charts](project-reference.md#strategy-charts)). Before the flop only; later streets depend on the board and are not charted. |
| 2.7 | **Exploitability meter** (done) | A score for how easily a bot can be beaten, which should fall as bots improve. Exact on Kuhn first; Hold'em uses an approximation with a clearly labelled method. **Built** in the Bots tab: a panel of ten exploiters plays the bot, the best is picked on one set of deals and re-measured on a fresh set, and the score is that lower bound in chips per deal (see [Exploitability meter](project-reference.md#exploitability-meter)). Kuhn's exact number stays in the Learn tab. |
| 2.8 | **Multi-player evaluation** (done) | Almost every measurement so far (the Thinker, the Reader, the difficulty levels) is heads-up, but online tables seat 2–8. Re-measure the bots, the difficulty order and the Reader's gain at 3 and 6 seats in mirrored deals, with seeds and 95% ranges, and record where a bot's strength does not hold up. Needed before 3.1, so the network's input spec handles any seat count from the start, and before 6.7, whose style labels come from bot play. **Built:** `evaluateTable` and `compareOnTable` in `packages/agents` play every deal once with the bot in each seat, and `npm run tables:evaluate` measures every level. From Expert up the order holds at every size, and the Thinker's lead grows (+0.68 heads-up to +2.10 chips per hand at 6 seats). Two things did not hold: Medium loses to Easy at 6 seats, and the Reader's bluffs lost chips at 3 and 6 seats, so it now bluffs only heads-up (see [Bigger tables](project-reference.md#bigger-tables)). |

**Done when:** each agent is covered by seeded tests, and the explain agent is
shown to use only recorded numbers (a test that fails if an answer cites a
figure not in the decision record).

---

## Phase 3: A learned policy network

```mermaid
flowchart LR
    a["Copy the<br/>best bot"] --> b["Practise against<br/>itself and others"] --> c{"Passes<br/>the test?"} -- yes --> d["Grandmaster"]
    class a,b,c,d done
    classDef done fill:#1f883d,stroke:#116329,color:#ffffff
    classDef now fill:#bf8700,stroke:#7d4e00,color:#ffffff
    classDef later fill:#eaeef2,stroke:#6e7781,color:#24292f,stroke-dasharray:4 3
```

**Goal:** the main bot is a tiny learned network, under 20 MB, running in a
browser worker. Training is written in Python (PyTorch) in `ml/`.

**Depends on:** Phase 2 (search and critique supply data and baselines), and
multi-player evaluation (2.8) before the spec (3.1) is written.

| # | Feature | What it does |
|---|---|---|
| 3.1 | **Observation and action spec** (done) | A versioned, written spec for Hold'em encoding (reusing the legal-action masking approach from `packages/rl`) that both Python and TypeScript implement, with a test that both produce identical encodings on shared fixtures. **Built:** [docs/observation-spec.md](observation-spec.md), version 1: 178 numbers (own cards, board, street, betting, and 8 seat slots ordered from the player, so any table of 2 to 8 seats fits) and 3 actions (fold, check or call, raise) with the engine's legal-action mask. `encodeObservation` in `packages/agents` and `ml/poker_ml/observation.py` give identical numbers on 220 shared decisions at 2, 3, 6 and 8 seats, short stacks included, and CI checks both. Betting history from earlier streets is left for a version 2 if training needs it. |
| 3.2 | **Python training environment** (done) | A fast Hold'em simulator for training, kept consistent with the TypeScript engine (see [Open questions](#open-questions)). This is the riskiest step of the phase, so it starts with a short spike: port only dealing, betting and hand ranking, check it against TypeScript fixtures, and measure hands per second against the TypeScript engine before committing to the full port. **Built** (see [ml/README.md](../ml/README.md)): the spike chose option (a), a Python port of the engine in `ml/poker_ml/engine.py`. It reproduces the TypeScript engine exactly on shared fixtures: seeds, shuffles, 609 hand rankings and 112 whole hands at 2 to 8 seats compared state by state, with side pots and odd chips. Speed on one core: 12,500 hands per second heads-up and 3,700 at 6 seats, against TypeScript's 56,000 and 7,000, after a direct seven-card hand ranking (tested against the step-for-step port). `HoldemEnv` in `ml/poker_ml/env.py` plays one hand at a time from the learner's seat with the 3.1 observation and mask, opponents in the other seats, and the net chips in big blinds as the reward. The TypeScript bots are not ported; 3.3 can take its teacher's decisions from TypeScript as data. |
| 3.3 | **Imitation training** (done) | Train the network to copy the best heuristic bot or a CFR-derived strategy. Gives a working baseline and checks the pipeline end to end. **Built:** the Thinker's decisions at tables of 2, 3 and 6 seats against a mixed field (`npm run imitation:data`, 216,000 decisions) train a network of two layers of 256 (112,000 weights, 0.6 MB) in PyTorch in about 10 seconds (`ml/train_imitation.py`). It agrees with the Thinker on 87% of held-out decisions. Run in TypeScript (`createNetworkAgent`, checked against PyTorch's scores to 1e-4) and measured on fresh seeds (`npm run network:evaluate`), it beats every level up to the Champion at 2, 3 and 6 seats, loses slightly to the Thinker heads-up (-0.24 chips per hand) and is level with it at 3 and 6 seats. The weights, seeds, data summary and results are versioned in `ml/models/imitation-v1.json`. |
| 3.4 | **Self-play fine-tuning** (done) | Continue training against past champions and fixed baselines, never only against itself. **Built:** PPO in `ml/train_selfplay.py`, starting from the imitation network, with opponents drawn in fixed shares: half the rule-based bots (ported to Python, move for move the same as TypeScript), a quarter the imitation network, a quarter the learner and its snapshots. 300 rounds of 5,000 hands take 11 minutes on one core. `selfplay-v1` is the first bot to beat the Thinker heads-up (+0.26 chips per hand, 95% range 0.13 to 0.39, on fresh seeds) and is level with it at 3 and 6 seats; it beats the Champion by more than the imitation network at every table size. A first try drew opponents evenly from a pool that filled with snapshots, so the learner ended up playing mostly itself and lost much of its edge over the rule-based bots; fixed shares fixed that (see [ml/README.md](../ml/README.md)). |
| 3.5 | **Browser agent** (done) | Run the network in the browser behind the same pure agent interface as every other bot. A parity test checks browser output against PyTorch on fixed inputs within a stated tolerance. **Decided (2026-12-07): no ONNX here.** The network is 0.6 MB and already runs in plain TypeScript (`createNetworkAgent`, matching PyTorch to 1e-4), so a runtime library of several megabytes would add download size and nothing else. If the language model brings ONNX into the app (5.2), the poker network can move to it then; both are tested against the same PyTorch scores. **Built:** `loadNetworkBot` in `apps/web/src/networkBot.ts` downloads the weights (`apps/web/src/models/network.json`, written by `npm run network:web` from `selfplay-v1`, about 0.45 MB compressed) only when the bot is first needed. **No worker:** a move takes about 0.16 ms, less than the Thinker (0.29 ms), which already runs on the page, so the network does the same. Tests check that the shipped weights equal the trained ones, that the app's loading path matches PyTorch's scores for both models to 1e-4, and that it plays exactly the moves of the tested agent. Not yet offered on the page; that is 3.7. |
| 3.6 | **Promotion gate** (done) | A new model ships only if it beats the current champion on held-out mirrored deals, measured in the TypeScript engine, with a stated confidence interval. The model file is versioned, with its training seed, data, and result recorded next to it. **Built:** `npm run network:gate -- ml/models/<model>.json [--promote]` (`scripts/promotion.ts`). A model must clearly beat the current champion heads-up, not clearly lose to it at 3 or 6 seats, and still clearly beat the rule-based Champion at 2, 3 and 6 seats (95% ranges, 2,000 deals each). Each candidate gets its own fresh seeds from a hash of its file, from 80,000,000 on, apart from every training range. The result is written next to the model (`<model>.gate.json`), and a test fails if the model the app ships has no passing record for that exact file. The champion is the shipped model once one has passed, else the Thinker. `selfplay-v1` passed against the Thinker (heads-up +0.17 to +0.42 chips per hand, and ahead at 3 and 6 seats too on these deals); `imitation-v1` fails against `selfplay-v1` (heads-up -0.75 to -0.52), as it should. |
| 3.7 | **Top difficulty level** (done) | The shipped network becomes the strongest opponent in the app (extends 1.2). **Built:** Grandmaster, an eighth level above Master, in four languages. Picking it downloads the network (about 0.45 MB compressed, a separate file; the main bundle grew by about 3 KB compressed), shows a loading note, and keeps the current opponent if the download fails. Its place above Master comes from the promotion gate (3.6). **Follow-up (2026-12-08):** it is now in the Bots tab's tools too: their worker loads the weights itself for each run that needs them (the browser downloads the file once and then caches it; the worker has its own copy of the file, so someone who uses both downloads it twice). Its moves now record a reason: how strongly its policy favoured each legal move (a softmax of its scores), which the Replay tab explains in four languages. |

**Done when:** the network beats the best heuristic bot on held-out deals with a
recorded interval, loads in under the size target, and a replay of any hand
against it is reproducible from its seed.

---

## Phase 4: League, hall of fame, and autonomous training

**Goal:** keep improving the network without it getting stuck or regressing.

```mermaid
flowchart LR
    a["Champion"] --> b["Train many copies"] --> c["Tournament"] --> d{"Beats every<br/>old champion?"}
    d -- yes --> e["New champion"] --> a
    d -- no --> b
    class a,b,c,d,e done
    classDef done fill:#1f883d,stroke:#116329,color:#ffffff
    classDef now fill:#bf8700,stroke:#7d4e00,color:#ffffff
    classDef later fill:#eaeef2,stroke:#6e7781,color:#24292f,stroke-dasharray:4 3
```

**Depends on:** Phase 3.

| # | Feature | What it does |
|---|---|---|
| 4.1 | **Hall of fame** (done) | Keeps past champions; every new candidate is evaluated against them so strength cannot quietly regress. **Built:** `ml/models/hall-of-fame.json` lists every champion in order, starting with the Thinker (the champion before any network) and then `selfplay-v1`; the newest member is the current champion. The promotion gate (3.6) now also plays the candidate heads-up against every earlier member and fails it if it clearly loses to any of them (top of the 95% range below zero), and `--promote` adds a passing model to the hall. A test checks that the shipped model is the newest member and that every network member is the exact file that passed the gate. Re-gated under the new rules, `imitation-v1` also fails against the Thinker (-0.35 to -0.18 chips per hand). |
| 4.2 | **Evolve network weights** (done) | Agents play each other, the worst are removed, and the best survive, applied to network weights or fine-tuned copies. Kept/eliminated and lineage tracking carry over from the heuristic evolution. **Built:** `ml/evolve_networks.py` (`npm run network:evolve`): six copies of the champion train with PPO in parallel, each with its own learning rate and entropy bonus, against the rule-based bots, two fixed networks and each other. After each generation they play a tournament on fresh mirrored deals (every member against every other heads-up, and against the champion heads-up and at 6 seats); the better half is kept and each of the rest is replaced by a copy of a kept member with mutated settings. Every member's parent, settings and scores are recorded, and a run repeats exactly from its seed (a shared optimizer state first made it drift; a test-sized run now matches byte for byte). The first run (6 generations, 9 minutes in 6 processes) produced `evolved-v1`, which passed the gate against `selfplay-v1` (heads-up +0.09 to +0.27 chips per hand, level at 3 and 6 seats) and the Thinker, and now plays as Grandmaster. |
| 4.3 | **League mode** (done) | Agents with different styles (tight, loose, bluffer, exploiter) compete. The exploiter's job is to find weaknesses in the current champion. **Built:** `ml/train_league.py` (`npm run network:league`). Each round has three steps: exploiters, copies of the champion, train only to beat it (find); the champion trains against the league of rule-based bots, the hall of fame, three style agents (itself shifted to play tight, loose or bluffer) and every exploiter so far (fix); then each exploiter plays it again on fresh deals to see whether the weakness is closed (check). Why: a network trained on fixed opponents can have blind spots none of them hits, and exploiters look for them on purpose. The first run produced `league-v1`, which beat `evolved-v1` but was only level with the Thinker heads-up (-0.20 to +0.07 chips per hand); since Grandmaster sits above Master, the promotion gate now also requires clearly beating the Thinker, and `league-v1` was not shipped. The second run added `imitation-v1` (the Thinker's copy) to the pool and produced `league-v2`, which passed every rule: heads-up +0.04 to +0.27 against `evolved-v1` (level at 3 and 6 seats) and +0.13 to +0.42 against the Thinker. It now plays as Grandmaster. Exploiters still found small weaknesses (about +0.05 to +0.13 big blinds per hand) and only some were closed in their own round, so the champion is stronger, not unexploitable; see `ml/README.md`. |
| 4.4 | **Autonomous training loop** (done) | A Python script runs the whole cycle (generate data, train, tournament, ship only if better) with readable logs. The tournament step runs in the TypeScript engine on the exported model, so the gate measures exactly what ships. Each run records seeds, parameters, and the decision. **Built:** `ml/autonomous_loop.py` (`npm run network:loop`): league training from the current champion makes a candidate (its self-play hands are the data), reference scores are added, the promotion gate measures the exported file in TypeScript, and only a pass is promoted. Each run writes `ml/runs/<date>-<candidate>/` with `run.json` and a readable `log.md` (commit, seeds, settings, commands, times, the gate's numbers, the decision and the rules failed). Why: every earlier model was trained and promoted by hand; the loop does it the same way every time and writes down why. The first run, `auto-v1`, was not promoted: level with `league-v2` and only level with the Thinker, so `league-v2` stays champion. |
| 4.5 | **Critique feedback** (done) | Mistakes flagged by the self-critique agent (2.4) become training data for the next round. **Built:** `npm run critique:data` writes the champion's flagged mistakes with the network's view and the better move; league training learns them as an extra pull on every policy update, and the loop does it with `--train-on-critique`. Every loop run also compares champion and candidate on critique deals no model trained on. **Result:** the first run cut the flagged mistakes on fresh deals from 2.63 to 0.31 per 100 decisions but lost to the champion heads-up (-0.42 to -0.13 chips per hand), and the gate refused it. Almost all the "mistakes" were folds that the coach's yardstick (equity against a random hand) calls wrong, though a bettor's hand is stronger than random, so learning them made the network call too much. Critique training is therefore off by default until the yardstick accounts for what the opponent's bet says; see `ml/README.md`. |

**Done when:** one full loop has run end to end, logged, and either promoted a
new champion or recorded why not. **Met** on 2026-12-12: `ml/runs/2026-12-12-auto-v1/log.md`
records a full cycle that did not promote, and why. With 4.5 built, Phase 4 is complete.

---

## Phase 5: Language model

```mermaid
flowchart LR
    a["Teach a small<br/>language model"] --> b["It runs in<br/>your browser"] --> c["Opponent that talks"]
    b --> d["Coach you can ask"]
    class a,b,c,d done
    classDef done fill:#1f883d,stroke:#116329,color:#ffffff
    classDef now fill:#bf8700,stroke:#7d4e00,color:#ffffff
    classDef later fill:#eaeef2,stroke:#6e7781,color:#24292f,stroke-dasharray:4 3
```

**Goal:** three ways to use the language model, all running on the player's own
device:

- **Play against it:** an opponent whose moves come from the language model, and
  who talks at the table (5.3).
- **Ask the coach:** a chat about a hand, such as "why was my call bad?" (5.4).
- **Plain-language explanations:** "why did the bot fold?" in natural sentences (5.4).

**The model:** Liquid AI's **LFM3-1.7B** (released October 2026), the newest
small model from Liquid AI. It is trained from the full file and shipped
shrunk to 4 bits, so players download about 1 GB instead of 3.5 GB and keep
almost all of the quality.

### The plan (decided 2026-12-13)

The model is trained on Kaggle GPUs, and every step after the training data runs
there or on GitHub, so the whole chain can later run as an automated loop. The
order is chosen so the riskiest step is tested first.

```mermaid
flowchart LR
    s["1. Speed test<br/>in the browser"] --> p["2. Pipeline test<br/>on Kaggle"] --> d["3. Training data<br/>from our bots"] --> t["4. Fine-tune<br/>on Kaggle"] --> g["5. LLM gate<br/>in our engine"] --> h["6. Upload to<br/>Hugging Face"] --> w["7. In the game"]
    w -. later .-> r["8. Reward training<br/>(GRPO), optional"]
    class s,p,d,t,g,h,w done
    class r later
    classDef done fill:#1f883d,stroke:#116329,color:#ffffff
    classDef now fill:#bf8700,stroke:#7d4e00,color:#ffffff
    classDef later fill:#eaeef2,stroke:#6e7781,color:#24292f,stroke-dasharray:4 3
```

| Step | What happens | Why |
|---|---|---|
| 1. Speed test (done) | LFM3-1.7B answers a poker move in the browser in 0.94 s | Proves the model is fast enough before any training |
| 2. **Pipeline test** (done 2026-12-14) | **Part 1, the browser side (done 2026-12-13):** see below. **Part 2 (done 2026-12-14), see below:** one Kaggle notebook trains a tiny LoRA (about 50 examples), merges it into the full model, exports it with Liquid AI's exporter (LiquidONNX) as **ONNX** at 4 bits and with Unsloth as **GGUF** (the backup), and uploads both to Hugging Face; the speed-test page then loads the ONNX file. | Unsloth exports LoRA, merged 16-bit and GGUF, **not ONNX**, so the ONNX step needs another tool and has never been tried on a fine-tuned LFM3. If it fails, nothing after it matters, so it is tested first, with almost no data. It also checks LFM3's chat template and layer names, which the Unsloth docs only give for LFM2.5. |
| 3. Training data (v1 and v2 done 2026-12-14) | A script plays hands in our engine and writes examples: the position as text, league-v2's move, and a reason built from the Thinker's numbers. v1 has moves with reasons only. **v2** (`LLM_DATA_VERSION = 2`) adds a line of table talk to every move ("Says: ...") and three more jobs: natural wording of a bot's explanation, coach answers about a hand record, and chat replies between hands: 17,112 training and 4,426 held-out examples. Every answer may use only numbers that are in its question, and no talk or chat names a card; the script throws if one does. 20% is held back for testing. | Our engine knows the cards, legal moves and numbers, so every example can be checked by code. A reason that contradicts the move (the lesson of 4.5) is dropped. |
| 4. Fine-tune (v1 and v2 done 2026-12-14) | LoRA in 16 bits on Kaggle (or an own NVIDIA GPU) with Unsloth, from the full `LiquidAI/LFM3-1.7B` weights. Start settings: rank 16, alpha 16 to 32, learning rate 2e-4, 1 to 3 epochs, effective batch 16, seed 3407, loss on the answers only ("train on completions"), thinking mode off. | These are the Unsloth docs' recommended starting points. Training only on answers stops the model from learning to repeat the position. |
| 5. **LLM gate** (v1 and v2 passed 2026-12-14) | The 4-bit model plays in the TypeScript engine against the bots, on recorded seeds. It must answer with a legal move almost always and earn its difficulty level in chips. The 16-bit model is measured on the same positions. | Training loss alone does not show playing strength: in 4.5 a model looked better on its own measure and lost. Comparing 16 and 4 bits shows what shrinking costs. |
| 6. Upload (done 2026-12-14, `HugMamu/ai-poker-player-lfm3-v1` and `-v2`; public) | The model, its settings, data version, seed and Liquid AI's licence go to Hugging Face. | Hugging Face serves the file to every player's browser; the licence must stay with any model made from LFM3. |
| 7. In the game (built 2026-12-14, v2 the same day) | 5.3 and 5.4 below. In Settings, "Language model (beta)" loads the model on request (1.4 GB, only where WebGPU with 16-bit shaders works) and adds it to the opponents, heads-up only. Its first line is the move, checked against the legal moves (a non-answer checks or folds); with explanations on, its own sentence is shown, marked as written by the model. With v2 it also talks at the table (shown at its seat and in Replay), chats between hands, can word the bots' explanations, and answers "Ask the coach" questions; an explanation or coach answer with a number its question does not contain is not shown, and talk that names a card is dropped. A full answer takes 1.5 s (90% under 2.8 s) on an Apple M-series GPU. | The game loads the Hugging Face repository, which players can reach once it is public; until then `?llm=local-export` on a page served from this computer loads a local export. |
| 8. Reward training (optional; tried 2026-12-14, made it worse) | GRPO from the fine-tuned model with small checkable rewards: a legal move, the right answer format, the computed value of the move. Tried inside the self-play loop on the RTX 4070 Ti: in both runs the reward fell and the model lost more to the rule bots, so it is off. The loop without GRPO found no model clearly better than v2 either (see below). | The Unsloth docs advise small verifiable rewards over one big one; chips won in a single hand is too noisy to learn from. |

**Two separate halves.** Training is private and happens once per model; playing
happens in each player's own browser and never touches the training side.

```mermaid
flowchart LR
    subgraph train["Training: private, only the owner"]
        k["Kaggle notebook<br/>(private, GPU)"]
    end
    subgraph pub["Public"]
        hf["Hugging Face<br/>model file"]
        v["Vercel<br/>the game"]
    end
    subgraph play["Playing: on each player's device"]
        b["Browser with WebGPU<br/>runs the model"]
    end
    k -- "upload the finished model" --> hf
    v -- "page" --> b
    hf -- "download once (~1 GB)" --> b
    classDef private fill:#fff1e5,stroke:#bc4c00,color:#24292f
    class k private
```

- **Kaggle is only for training.** The notebooks and the training data are
  **private** (a Kaggle notebook is private unless shared, and the notebook
  settings keep it so); nobody else can open them, run them or use the GPU
  hours. Players never connect to Kaggle.
- **Players run the model themselves.** The game, from Vercel, downloads the
  finished model file once from Hugging Face and runs it **in the player's own
  browser with WebGPU**. No server answers for the model, and the game holds
  no keys.
- **The finished model is public**, because every player's browser must be
  able to download it. The training data and run records are public too, so others
  can check and repeat the training.

**Where each part runs:**

| Service | Job |
|---|---|
| **Kaggle** | Training and export only, on a GPU, in private notebooks. Notebooks can be started from the command line, so GitHub can start them later. |
| **Hugging Face** | Stores the training data and the finished models, all public; each player's browser downloads the model from it. |
| **The player's browser** | Runs the model with WebGPU (Transformers.js); about 1 s a move in the speed test. |
| **GitHub** | The code, the data script, the tests and the LLM gate; later it starts each step of the loop. |
| **Vercel** | Publishes the game, as now. |
| Google Colab | Backup only, when Kaggle's weekly GPU quota is used up. The notebook runs on both: data and models come from and go to Hugging Face, and it reads its key from whichever platform it runs on. |
| Cloudflare | Not used: Hugging Face already serves the model file. Only worth adding if downloads prove too slow. |

The keys this needs (a Kaggle API key and a Hugging Face write token) are kept in
the platforms' secret stores, never in the repository.

**Training data v1 (2026-12-14).** `npm run llm:data -- --hands 3000 --out ml/llm/data/v1`
(seed 190,000,000): league-v2 against a rotation of six opponents, both seats.

| v1 | Count |
|---|---|
| Examples | 9,595 training, 2,552 held out (whole hands) |
| Moves | call 3,431, bet 3,261, raise 2,561, check 1,962, fold 932 |
| Reasons | 9,929 from the Thinker's numbers, 2,218 fell back to the price and preference because the numbers pointed to another move |

The fallback share (18%) is itself a finding. It is mostly bets (994) and folds (882), then
checks (179), raises (152) and calls (11). Almost every fold (882 of 932) falls back: the
network folds hands that win often enough against a *random* hand, because a player who
bets holds a better hand than a random one. That is the yardstick problem of 4.5 again,
so a fold is never explained by equity against a random hand; the bets are bluffs and
semi-bluffs, which that yardstick cannot explain either. A later version should estimate
equity against the hands the opponent's moves suggest.

**Fine-tune v1 and the gate (2026-12-14): passed.** The notebook trained one pass over the
v1 data (600 steps, 13 minutes on an RTX 4070 Ti; record in `ml/runs/2026-12-14-llm-v1/`),
then the 4-bit ONNX model played the gate in the browser on WebGPU (`/llm-gate.html`,
seed 195,000,000, 100 deals per opponent, each from both seats; 18 minutes, 0.46 s a
decision). league-v2, its teacher, played the same deals.

| Against | Decisions | Legal | Same move as teacher | Model, chips per hand (95% range) | Teacher | Model minus teacher |
|---|---|---|---|---|---|---|
| Thinker | 770 | 100% | 83% | +0.76 (+0.11 to +1.40) | +0.57 | +0.19 (-0.32 to +0.70) |
| Evolved rule bot | 695 | 100% | 83% | +0.90 (+0.13 to +1.66) | +1.06 | -0.16 (-0.80 to +0.48) |
| Calculator | 739 | 100% | 81% | +0.68 (-0.07 to +1.42) | +0.28 | +0.40 (-0.26 to +1.06) |

Training lifted agreement with the teacher on 100 held-out positions from 19 to 90 (16
bits); held-out loss fell from 0.157 at step 100 to 0.114. In play the 4-bit model never
gave an illegal answer in 2,204 decisions, won chips against all three bots and was never
clearly worse than its teacher, so it passes. Its own wins are clear against the Thinker
and the evolved rule bot; against the Calculator the range still touches zero. The
differences from the teacher are all within the ranges: the model plays as well as
league-v2, as far as 100 deals can tell, not better.

What the fine-tuning did shows when the untuned base model plays the same gate
(`ml/runs/2026-12-14-llm-v1/gate-base-model.json`): it fails every check.

| Against | Legal, base to tuned | Same move as teacher | Chips per hand, base to tuned |
|---|---|---|---|
| Thinker | 94.9% to 100% | 27% to 83% | -3.44 (-3.89 to -2.98) to +0.76 |
| Evolved rule bot | 95.7% to 100% | 32% to 83% | -1.33 (-1.98 to -0.68) to +0.90 |
| Calculator | 94.9% to 100% | 36% to 81% | -1.47 (-2.24 to -0.69) to +0.68 |

The base model's illegal answers are moves that were not allowed ("Call 2" when nothing was
bet) and answers that start thinking aloud (`<think>`) although thinking is switched off.
Against every opponent the ranges of base and tuned model do not overlap.

**Pipeline test, part 2: a fine-tuned model runs in the browser (2026-12-14).**
The notebook trained a LoRA for 30 steps on 274 examples, merged it, and exported it with
Liquid AI's exporter (ONNX, 4 bits) and Unsloth (GGUF). The run used an RTX 4070 Ti, since
Kaggle's queue was long that day; the notebook is the same file on both. The speed-test page
loaded the exported folder through the "Local export" entry.

| Fine-tuned LFM3-1.7B, ONNX q4f16 (1.4 GB), our loop, WebGPU | Result |
|---|---|
| Training | 97 s; loss 3.13 to 0.11, held-out loss 0.11 |
| Same move as the teacher, 8 held-out positions | 2 before, **5 after** (all 8 legal both times) |
| Median move (target 3 s) | **1.70 s**, passes |
| Answer | `Call 2` and a one-line reason, the trained format |

So every link holds: data, training, merge, ONNX export, browser. The numbers say only that
the chain works; 30 steps on 60 hands teach the format, not the game. Next is step 3, real
training data.

**Pipeline test, part 1: the browser can run the exporter's format (2026-12-13).**
The community ONNX files that passed the speed test were made with a tool that is not
public, so a fine-tuned model cannot be converted the same way. The public route is
Liquid AI's own exporter, LiquidONNX. Its graphs failed in the first speed test, and
comparing the two graphs showed why: they ask for two more inputs (`position_ids` and
`logits_to_keep`) that Transformers.js does not send. So the app now has its own
generation loop on ONNX Runtime Web (`apps/web/src/llm/onnxDecoder.ts`). It sends every
input a graph declares, keeps the caches on the GPU between steps and picks each token
greedily. The tokenizer and chat template still come from Transformers.js. The loop drives
both graph styles.

| Liquid AI's LFM3-1.7B ONNX (q4f16, 1.38 GB), our loop, WebGPU | Result |
|---|---|
| Median move (target 3 s) | **1.37 s**, passes |
| First word | 0.24 s |
| Speed after the first word | 29.6 tokens a second |
| Answers | 3 of 3 legal ("Call 2" with a one-sentence reason), ending on their own at the end-of-turn token |
| First load, with the download | 63 s |

It is slower than the community file (0.94 s a move, 67 tokens a second), whose graph fuses
more operations, but well inside the target. Our fine-tuned model will be exported the same
way, so it should load in the game the same way. Part 2 checks that on a real fine-tuned
model.

**If the ONNX export fails (plan B, in this order):**

1. **LFM2.5-1.2B**, the backup model: an older design that is easier to convert.
2. **GGUF with wllama** (llama.cpp in the browser): Unsloth exports GGUF directly, so no conversion step, but it runs on the CPU and answers more slowly. Kept in any case as the fallback for browsers without WebGPU.
3. **Another model family** whose ONNX export is well tested, giving up Liquid AI.

Other runtimes were compared: WebLLM is the fastest but needs its own compile
step and support for LFM3's new design is unclear; MediaPipe only runs selected
models. Transformers.js stays the main runtime because it is the only one shown
to run LFM3 here.

**Training data from elsewhere:** a public bot-vs-bot dataset (1.5 million
heads-up no-limit hands between six simple rule-based bots, MIT licence) was
checked on 2026-12-13 and not used: it records actions, pots and results but no
cards at all, so a model cannot learn why a move was made; its bots are far
weaker than league-v2; and 64% of its hands end with the first player folding.
Its dataset card is a good model for publishing ours.

**A bigger model as a writer (later):** a larger model on Kaggle may rewrite the
reasons and table talk in better sentences for the training data. It only writes
words: the move and every number still come from our engine and are checked by
code.

**v2 (2026-12-14):** data version 2 adds table talk to every move and three more jobs
(explanations, coach answers, chat). Trained on the RTX 4070 Ti in 20 minutes (1,070 steps), it
chose the teacher's move on 90 of 100 held-out positions, as v1 did, and kept to the question's
numbers in all 60 checked answers of the new jobs. In the gate it gave 100% legal answers in 2,189
decisions and was not clearly worse than its teacher against any opponent (+0.32, +1.09 and +0.25
chips per hand against +0.57, +1.06 and +0.28 for the teacher). On the same deals v1 averaged
+0.78 and v2 +0.55 chips per hand, inside the 95% ranges, so v2 replaced v1 as the game's model.
Records: `ml/runs/2026-12-14-llm-v2`.

**Self-play loop (2026-12-14 to 15):** the model played 2,500 hands a cycle against itself,
league-v2 and the rule bots; every decision was valued by playing each move out against the
opponent's likely hands, the better moves were trained on, and each candidate played the champion
on duplicate deals (`ml/llm/loop.py`, handbook "The self-play loop"). Four runs, 15 cycles. GRPO
made it worse; labels from league-v2 alone made it lose to the rule bots; reading each
opponent's range with its own style fixed that. One candidate passed on 400 deals but not on
1,200 fresh deals (+0.02 chips a hand, 90% range -0.01 to +0.05), so **v2 stays the game's
model**. Full log, failures included: `ml/runs/2026-12-14-llm-loop/log.md`; charts in [`ml/analysis/`](../ml/analysis/README.md).

**Open problems, most urgent first:**

| # | Problem | Handled by |
|---|---|---|
| 1 | Reasons use equity against a random hand, so folds and bluffs fall back to a plain reason (18% of v1) | Built 2026-12-14 (`llm_values.reason`: equity against the hands the opponent's moves suggest, fold equity for bets), used for the loop's labels. The game's model (v2) was trained before it, so it reaches players only with the next model that is promoted |
| 2 | ~~What shrinking to 4 bits costs is not measured on the same positions~~ | Measured 2026-12-15 on the gate's 2,189 positions: 16 and 4 bits pick the same move 95.7% of the time, both 100% legal |
| 3 | ~~The gate reads only the move (6 tokens); a full answer with its reason is longer and slower~~ | Measured 2026-12-14 with v2: a full answer with reason and talk takes 1.5 s (median), 2.8 s (90%), under the 3-second target |
| 4 | The coach's mistake rule compares equity against a random hand (see 4.5) | Later; the reasons in step 3 do not rely on it |
| 5 | Chat replies to phrasings the model was not trained on can miss | Data version 3 (2026-12-14) adds many more ways to ask each question; it was used in the loop's training, so it reaches players with the next promoted model |
| 6 | Self-play found no model clearly better than v2 (gains about 0.02 chips a hand); a copy cannot pass its teacher | Planned: [a stronger offline teacher and expert iteration](plan-stronger-than-grandmaster.md), first tested on the small network |

| Model | Role | Full file | In the browser (4 bits) |
|---|---|---|---|
| **LFM3-1.7B** (Liquid AI) | Chosen | ~3.5 GB | 1.09 GB, most laptops |
| LFM2.5-1.2B-Instruct (Liquid AI) | Backup for weaker devices | ~2.4 GB | 0.76 GB, most laptops |
| SmolLM3-3B (Hugging Face) | Dropped after the speed test: too slow and twice the download | ~6 GB | 2.14 GB, good laptops |

Bigger Liquid AI models (2.6B, 8B, 24B) are left out: they download too
slowly or do not fit in most browsers. Full 16-bit files in the browser are
also left out for now; a "high quality" option may come later for strong
devices.

**Depends on:** the Grandmaster network (league-v2, Phase 4), whose moves the
model learns; the strategy-search agent (2.1) and the explain agent (2.3), whose
recorded numbers become the reasons; and the TypeScript engine, which builds and
checks every training example.

| # | Feature | What it does |
|---|---|---|
| 5.1 | **Model choice, fine-tuning and hosting** (done) | **LFM3-1.7B** from Liquid AI (first choice, see the table above), confirmed by the speed test of 5.2 (about 1 s a move). Fine-tuned with **Unsloth** and LoRA (decided) on **Kaggle** GPUs (decided 2026-12-13, see the plan above), starting from the full 16-bit weights of `LiquidAI/LFM3-1.7B` (3.46 GB), not the 4-bit file: training on full weights gives a better result, and the model is shrunk to 4 bits only after training. Unsloth Studio, which supports LFM3 (checked 2026-12-10), stays useful for trying a trained model by hand. The training text is built by Python scripts in `ml/` from recorded decision data. The base model, the training data, the settings and the seed are recorded next to the exported model. The model file is hosted on Hugging Face (decided, see Decided), which only serves the file; the model runs on the player's device, with no server for inference. |
| 5.2 | **In-browser runtime** (done) | Loads in the browser with WebGPU where available. Off by default, with a download-size warning and a plain-text fallback when WebGPU is missing. **Planned runtime:** Transformers.js running the model as ONNX, quantised to 4 bits (about 1 GB for LFM3-1.7B), in a worker. Starts with a speed spike: one poker move from LFM3-1.7B, and from the backups if needed, timed against the 3-second target. It passed, so WebLLM, once the fallback for a slow result, is not needed; the fallback for a failed ONNX export is plan B above. **Speed test built:** the page `/speed-test.html` (not linked from the game) loads LFM3-1.7B or a backup with Transformers.js on WebGPU, asks one poker position from the engine (seed 1, a flop decision facing a bet), and times a warm-up and three answers against the 3-second target; results can be copied as JSON. **First result (2026-12-10, a recent laptop, Chrome):** LFM3-1.7B from the community ONNX files loads with Transformers.js 4.3.2 and passes. The median move took 0.94 s (target 3 s), the first word came after 0.23 s, it wrote about 67 tokens a second, and all three answers were a legal move ("Call 2"). The first load, with the 1.09 GB download, took 41 s. The answers were identical each time, as greedy decoding should give. The answer was cut at the test's 48-token limit, so a full reason needs a somewhat higher limit; at this speed that still fits well under 3 s. **All candidates compared (same laptop and day, downloaded fresh each time):** <br>• LFM3-1.7B, community ONNX: 1.09 GB, first load 41 s, move 0.94 s, 67 tokens/s, 3 of 3 legal. Passes. <br>• LFM3-1.7B, Liquid AI's own ONNX: 1.40 GB, loads in 57 s but fails on the first answer ("Missing the following inputs: logits_to_keep"), as Liquid AI's docs say: Transformers.js cannot run those files. <br>• LFM2.5-1.2B-Instruct: 0.76 GB, first load 31 s, move 0.41 s, 75 tokens/s, 3 of 3 legal. Passes; its move looks faster only because it answered in 16 tokens instead of 48, and per token it runs at about the same speed as LFM3. <br>• SmolLM3-3B: 2.14 GB, first load 89 s, move 2.37 s, 27 tokens/s, 3 of 3 legal. Only just passes on a fast laptop, so weaker devices would miss the target. <br>**Decision:** LFM3-1.7B, as fast as the smaller model per token, newer and stronger; LFM2.5-1.2B-Instruct is the backup for weaker devices; SmolLM3-3B is dropped. |
| 5.3 | **Play against the language model** (done) | An opponent you pick like any bot, whose moves come from the fine-tuned model instead of fixed rules. On its turn it gets a text description of what its seat may see (its own cards, the board, the pot, the cost of a call, the moves so far, and the legal moves), never another player's hidden cards, and answers with one move and a short reason. The engine checks the move: an answer that cannot be read or is not legal falls back to check, or fold when checking is not possible, and the fallback is counted. The move and reason are saved with the hand like a bot's reason (2.3), so the Replay tab shows why it moved and a replay never needs the model again. Decoding is greedy or seeded, so the same model and position give the same move on the same device; different GPUs may round differently, which is why the move is recorded. **Table talk:** with each move it says a short line in character ("I'll raise, the flop missed you"), and between hands you can chat with it. Talk never changes its moves, and it only knows what its seat may see, so it cannot leak hidden cards; its lines are saved with the hand. **Training data:** the model learns from the strongest bot available, never from the heuristic bots alone, because a model can only be as good as its teacher: its moves from the current Grandmaster network (league-v2, 4.3) or whatever has replaced it, and its reasons from the Thinker's recorded numbers (2.1, 2.3), since the network records none. A later round may add reinforcement learning (GRPO in Unsloth) with several small checkable rewards rather than chips won alone (see step 8 of the plan). **Speed and size:** a move should take under 3 seconds on a recent laptop; the download size is shown before loading, and the opponent is offered only where WebGPU works. Its strength is measured in the arena (1.10) against the built-in bots, and it is listed at the difficulty level it earns. Labelled experimental. |
| 5.4 | **Natural wording for explanations, and Ask the coach** (done) | The model rephrases recorded decision data for the explain agent (2.3), and answers questions about a hand in a chat (moved here from 2.5), with every figure tied to recorded equity and pot-odds numbers. It does not decide actions or invent numbers. |

**Done when:** the app works fully with the model turned off; tests use a mock
model through the existing provider-neutral interface; tests confirm the agent
only ever plays legal moves (including when the mock answers nonsense), that its
prompt never contains another player's hidden cards, and that explanation text
never changes game state.

---

## Phase 6: Online play and shared data

**Goal:** play with other people, and learn from how people play.

How people's play makes the AI better, round after round, like reinforcement learning with people in the loop:

```mermaid
flowchart LR
    a(["You play"]) --> b["Your hands are sorted<br/>into a play style"]
    b --> c["The AI trains against<br/>each style"]
    c --> d["The AI gets better"]
    d --> e["New, stronger<br/>opponents"]
    e --> a
    class a,b,c,d,e later
    classDef done fill:#1f883d,stroke:#116329,color:#ffffff
    classDef now fill:#bf8700,stroke:#7d4e00,color:#ffffff
    classDef later fill:#eaeef2,stroke:#6e7781,color:#24292f,stroke-dasharray:4 3
    classDef styles fill:#ddf4ff,stroke:#0969da,color:#0a3069
```

**Depends on:** Phases 1–4. This is the first phase that needs something beyond
static files, because the static host cannot hold long-lived WebSocket
connections. It needs a small realtime service. Candidates include Cloudflare
Durable Objects and PartyKit. Because the engine is pure TypeScript, the same
code can run inside the service.

**Design rules**

- **Server-authoritative tables:** the server runs the engine, validates every
  action, and deals from a server-held seed. Clients only send intended actions.
- **Play money only.** No real-money features.
- **Rooms by code**, so friends can join without accounts. Nicknames are
  anonymous.
- **Keep the service small and replaceable:** the message protocol and event
  schema version are documented, so the provider can change without touching the
  engine or the UI.
- **Players choose whether their data is used.** Before any hand is stored
  for training or classified (6.6, 6.7), the player is asked in plain words
  what is kept and what it is used for. Declining is one click and costs
  nothing: they play the same game, and none of their hands are stored or
  classified. A player can change their answer at any time, and deleting their
  data deletes their style labels too. Because classifying how someone plays is
  profiling under Swiss and EU data-protection law, the choice is never
  pre-ticked.
- **Before building:** write down what is stored, for how long, how a player
  opts out and deletes their data, how nicknames are moderated, and how rate
  limiting works. Keep keys and tokens in environment variables, never in the
  repository.

| # | Feature | Notes |
|---|---|---|
| 6.1 | **Realtime service and protocol** | The foundation for everything below. |
| 6.2 | **Multiplayer rooms** | Room codes, 2–8 seats matching the engine, bots fill empty seats. |
| 6.3 | **Spectator mode** | Read-only view of bots or friends playing, with hole cards hidden. |
| 6.4 | **Tournaments** | Sit-and-go first, then scheduled events, with bots filling seats. |
| 6.5 | **Leaderboard** | Anonymous nicknames and play-money rankings, with basic abuse limits. |
| | *6.6–6.10 are optional extras: multiplayer (6.1–6.5, 6.11) can ship without them.* | |
| 6.6 | **Crowd data** | Opt-in, anonymous hand logs. The server replays each hand through the engine and rejects any that do not verify, which blocks poisoned data. |
| 6.7 | **Player-style classifier** | Cleans and structures the crowd data (6.6) before anything trains on it. Offline Python in `ml/`, never shown in the app. See [the classifier](#player-style-classifier-67) below. |
| 6.8 | **Human-vs-AI counter** | Public count of hands played against the model and who is winning. |
| 6.9 | **Human-style opponents** | Built from the crowd data, with retraining done offline in Python. Trains one opponent per style from the classifier's (6.7) per-style sets. |
| 6.10 | **Human-vs-AI study** | Publish what players got wrong most often. |
| 6.11 | **Collusion checks** | Needed as soon as real multiplayer is live, not before. |

**Done when:** a full table of humans and bots plays a hand to settlement with
every chip accounted for, a poisoned log is rejected in a test, and the data
policy is written and linked from the app.

### Player-style classifier (6.7)

```mermaid
flowchart TB
    a(["You play about 10 hands"]) --> b{"You agreed to<br/>share your hands?"}
    b -- no --> n["Nothing is kept"]
    b -- yes --> c["Classifier looks at how you play"]
    c --> styles
    subgraph styles["Your play style"]
        direction LR
        s1["Caller"] ~~~ s2["Careful"] ~~~ s3["Aggressive"] ~~~ s4["Maniac"] ~~~ s5["Calculator"] ~~~ s6["Thinker"] ~~~ s7["Mixed"]
    end
    styles --> d["Training data for the AI"]
    class a,b,n,c,d later
    class s1,s2,s3,s4,s5,s6,s7 styles
    classDef done fill:#1f883d,stroke:#116329,color:#ffffff
    classDef now fill:#bf8700,stroke:#7d4e00,color:#ffffff
    classDef later fill:#eaeef2,stroke:#6e7781,color:#24292f,stroke-dasharray:4 3
    classDef styles fill:#ddf4ff,stroke:#0969da,color:#0a3069
```

*The blue boxes are the app's own bot styles, so the classifier learns them from bots playing each other, with no hand labelling.*

Raw crowd hands are noisy: short sessions, scripted players, and every style
mixed together. Before they are used to train or fine-tune any model (the
policy network in Phase 3, the language model in Phase 5, human-style opponents
in 6.9), a classifier labels each player and the dataset is cleaned.

- **Categories are the app's bot styles:** Caller, Careful, Aggressive,
  Maniac, Calculator, Thinker and its variants (bluffing, value, loose), and so
  on. A player who fits none well enough is labelled `mixed`. Because the
  styles are bots, training labels come for free: bots play each other in the
  TypeScript engine with recorded seeds, and each hand's style is known. The
  classifier is scored on held-out seeds it never trained on, and its accuracy
  is logged. When the bot roster changes, the classifier is retrained and its
  version goes up. Labels are per session, not per player, because people
  change style between sessions.
- **Checked without labelling anything by hand:**
  - **Human-like bots:** bots with random Bot builder settings, bots that
    switch style mid-session, and bots that play looser after losing a big pot.
    Their style is known at every hand, so this tests whether the classifier
    copes with inconsistent players.
  - **Split-half check:** each human session is split in two and both halves
    are classified. A session whose halves disagree is labelled `mixed`.
  - **Move agreement:** the bot a player was matched to should predict that
    player's moves better than the other bots do. If it does not, the label is
    not trusted.
  - **The `mixed` share:** its threshold is measured, not guessed. A large or
    growing `mixed` group, or a cluster no bot matches, points to a human style
    the bots lack: a hint to add a bot, not to label people.
- **Input:** a player's session stats, the same ones `stats.ts` and
  `profile.ts` compute (plays and raises before the flop, folds when facing a
  bet, raises per call), plus how often they bet, raise and fold on each
  street. The game is fixed-limit, so there are no bet sizes to read. Python reads
  them from the engine's event logs, checked against fixtures generated from
  the TypeScript engine, like all rules logic on the Python side.
- **Stored with the data:** every player session gets a row with its style,
  the classifier's confidence, the classifier version, and the number of hands
  it is based on. The raw hands are kept, so the data can be re-labelled when
  the classifier changes.
- **Cleaning:**
  - Sessions with too few hands are labelled `not-enough-data` and left out
    of training sets. The minimum is set by measuring how many hands it takes
    to classify bots reliably.
  - Sessions that look scripted (for example the same decisions at the same
    speed every hand) or like collusion (shared with 6.11) are flagged and
    left out.
- **Output:** a versioned, structured dataset split by style, ready for
  training and fine-tuning.

**The classifier is done when** it labels held-out bot hands with a logged accuracy
and seed, a too-short session is labelled `not-enough-data` in a test, a
flagged scripted session is left out of the training sets in a test, and every
stored label records its classifier version.

---

## Suggested order of work

1. Phase 0, then Phase 1 in numbered order (1.1 first).
2. Phase 2, starting with 2.1 and 2.3 (they reuse the odds code and recorded
   decisions).
3. Multi-player evaluation (2.8), then Phase 3 and Phase 4 together, starting
   with the 3.2 spike. The promotion gate (3.6) and hall of fame (4.1) should
   exist before the first network is trained for real.
4. Phase 5 after 2.1 (its teacher) and 2.3 (its training data). The speed
   test is done; next is the pipeline test on Kaggle, then the training data,
   fine-tuning and the LLM gate (see the plan in Phase 5).
5. Phase 6 once there is a bot and a product worth playing online.

## Decided

- All new machine learning is written in Python (`ml/`).
- Online tables support 2–8 seats.
- The language model is small enough to run in a browser: LFM3-1.7B, about
  1 GB at 4 bits (see 5.1).
- The language model is fine-tuned with Unsloth and LoRA on **Kaggle** GPUs
  (decided 2026-12-13, replacing local training): training runs on a
  dedicated GPU, in private notebooks, and Kaggle notebooks can be started
  from the command line, so the chain can later run as a loop with GitHub
  and Hugging Face. Google Colab is the backup.
  The first step is a pipeline test (Phase 5, step 2) of the one untested
  part: turning a fine-tuned LFM3 into ONNX for the browser.
- Phases, not milestones, structure this roadmap.
- Crowd data is labelled by a player-style classifier (6.7) before any model
  trains on it. It is offline Python, sorts players into the app's bot styles,
  and drops sessions that are too short or look scripted.
- The daily challenge is one fixed hand a day, scored in chips (the first try
  counts). A short session per day stays possible later if one hand proves too
  luck-driven to compare.
- The poker network runs in plain TypeScript in the browser, not through ONNX
  (3.5, decided 2026-12-07): it is small and already matches PyTorch, so a
  runtime library would only add download size. It runs on the page like the
  other bots, not in a worker: a move takes about 0.16 ms.
- Decided 2026-12-07, closing open questions:
  - The game stays **fixed-limit** (three raises per street) through Phases 3
    to 5. No-limit is reviewed once before Phase 6, and if it comes, it comes
    as a second game mode, not a replacement: its own engine rules, a version 2
    observation spec with bet sizes, and newly trained bots.
  - The Python training simulator is a port of the TypeScript engine, checked
    against fixtures (3.2 built it; the TypeScript engine stays authoritative).
  - The first network is two hidden layers of 256 (0.6 MB, far under 20 MB);
    3.3 and 3.4 trained it. Bigger only if a promotion gate (3.6) shows it pays.
  - No early hand donations: hand data is collected only from Phase 6, when
    there is a server for it, with the same consent rule (asked first, easy to
    decline).
  - The language model is fine-tuned with **LoRA**, not QLoRA: LFM3-1.7B is
    small enough. QLoRA only if the training machine runs out of memory.
- The language model runs in the browser with Transformers.js and ONNX on
  WebGPU, quantised to 4 bits (5.2, decided 2026-12-07). The website stays on
  Vercel; the model file (about 1 GB, too big for Vercel or GitHub) is hosted on
  Hugging Face. Hugging Face only serves the file and the model runs on the
  player's own device; hosted inference (for example Inference Endpoints) is
  not used. If ONNX cannot be made from the fine-tuned model, plan B in
  Phase 5 applies (the smaller backup model, then GGUF with wllama). If ONNX
  enters the app this way, the poker network may move to it too.
- The language model comes from **Liquid AI**, first choice **LFM3-1.7B**
  (5.1, decided 2026-12-10). Its licence (LFM Open License v1.0) allows use
  by anyone under US$10M yearly revenue, which covers this project. The speed
  test confirmed it (2026-12-10): it loads in the browser with
  Transformers.js and answers a move in about 1 second, well under the
  3-second target. LFM2.5-1.2B-Instruct stays as the backup for weaker
  devices; SmolLM3-3B was dropped after the speed test (2.4 s a move on the
  same laptop, and a 2.1 GB download).

## Open questions

These need a decision before the phase that depends on them starts.

- **No-limit as a second mode (review before Phase 6):** the game stays
  fixed-limit for now (see Decided). Before online play starts, decide whether
  to add no-limit as a second game mode, since most real players expect it and
  switching after crowd data exists is costly.
- **Realtime provider (Phase 6):** Cloudflare or PartyKit, and how nicknames,
  rate limits, and data deletion are handled.

## Coverage checklist

Every item from the original feature lists, mapped to where it lives. `exists`
means it is already built (Phase 0 baseline).

| Original item | Where |
|---|---|
| Texas Hold'em engine, side pots, deterministic | exists (note: 2–8 seats, not 2–4) |
| Browser table, replay, heuristic bots | exists |
| Evolution and RL experiments (tournaments, mutation, Q-learning, CFR) | exists |
| Hosting on Vercel as static files | exists |
| Tiny policy network, under 20 MB, ONNX, browser worker | 3.5 |
| Fine-tuning: imitate best bot or CFR, then self-play | 3.3, 3.4 |
| Optional small LLM (LFM3-1.7B, Hugging Face, WebGPU) as an agent opponent and for explanations | 5.1–5.4 |
| Agents play each other, worst die, best survive (network weights) | 4.2 |
| Hall of fame of past champions | 4.1 |
| League mode with an exploiter agent | 4.3 |
| Training offline; a new model ships only if it beats the champion | 3.6 and the "ship on evidence" principle |
| Autonomous training loop | 4.4 |
| Profile after about 10 hands, adjusts; kept in `localStorage` | 1.5 |
| Opponent-modelling agent that points out habits | 2.2 |
| "Exploit me" report / play the AI's style | 1.5 |
| Monte Carlo simulation before big decisions | 2.1 |
| Self-critique agent | 2.4, 4.5 |
| Strategy visualiser (hand charts by position) | 2.6 |
| Exploitability meter | 2.7 |
| Bots measured at 3 and 6 seats, not only heads-up | 2.8 (done) |
| Multiplayer: room codes, server-authoritative, bots fill seats, play money | 6.1, 6.2 |
| Crowd data: opt-in, anonymous, replay-verified | 6.6 |
| Player-style classifier that cleans and labels crowd data | 6.7 |
| Human-style opponents from crowd data | 6.9 |
| Public counter of human vs AI hands / human vs AI score | 6.8 |
| Human vs AI study | 6.10 |
| Coach mode | 1.4 |
| Explain agent ("why did you fold?") | 2.3 (wording: 5.4) |
| Ask-the-coach chat | 2.5 (wording: 5.4) |
| Tutorial hands | 1.9 |
| Hand replay and review | 1.1 |
| Difficulty levels | 1.2, 3.7 |
| Stats dashboard | 1.3 |
| Daily seeded challenge | 1.6 |
| Bot builder | 1.8 |
| Live evolution page | 1.11 |
| Bot-vs-bot arena (champion vs older bots or CFR) | 1.10 |
| Leaderboard with nicknames | 6.5 |
| Tournaments (sit-and-go, scheduled) | 6.4 |
| Spectator mode (bots or friends) | 6.3 |
| Share-a-hand links | 1.7 |
| Collusion checks | 6.11 |
| Play against a language-model agent | 5.3 |
