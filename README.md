# AI Poker Player

An educational, local browser poker project. The project starts with a transparent poker engine and grows toward baseline bots, reinforcement learning, and evolutionary generations.

## Current milestone status

The original roadmap labels are now covered incrementally:

| Milestone | Status | What is present |
| --- | --- | --- |
| M0 | Complete | pnpm/Vite/React/TypeScript foundation, repository guidance, tests, and deterministic seed utilities |
| M1a | Complete | Heads-up Hold'em cards, betting, streets, showdown, legal actions, and deterministic simulation |
| M1b | Complete | 2-8 seat setup, all-ins, side pots, odd-chip settlement, versioned events, replay reconstruction, and reference fixtures |
| M2 | Complete | Browser table, human/bot turns, hand history, import/export, replay controls, and visible settlement |
| M3 | Complete | Baseline agents, mirrored evaluation, 10,000-mirrored-hand benchmark (5,000 distinct deals), and browser Web Worker batching |
| M4 | Complete | Educational Kuhn CFR and Q-learning contrast; CFR is checked against the known `-1/18` value |
| M5 | Complete | Deterministic tournaments, bounded mutation, lineage, top-k diversity, and held-out confidence-aware selection |
| M6 | Complete foundation | Provider-neutral explanation adapter and an optional browser panel; external LLM providers remain intentionally out of scope |

The project is still educational rather than poker-strength. The next improvements should deepen validation and teaching material before adding production infrastructure.

The foundation includes:

- a TypeScript workspace layout;
- deterministic cards, shuffling, hand evaluation, and heads-up betting rules;
- a four-street hand model with a maximum of three raises per betting round;
- deterministic random, conservative, aggressive, and probability-aware baseline agents;
- decision telemetry and a reproducible agent evaluation CLI;
- mirrored-seat matchup evaluation that reports wins, ties, chip return, and average pot;
- mirrored matchup evaluation with per-agent action-frequency counts across both seat assignments;
- variance-aware matchup output with sample standard deviation and a 95% confidence interval;
- a deterministic heads-up round-robin tournament runner;
- tournament confidence intervals aggregated from matchup variance in total-chip units;
- a seeded simulation benchmark with an explicit CLI throughput target;
- bounded heuristic genomes with deterministic mutation and top-k parent selection;
- deterministic generation runner with elite preservation and lineage records;
- configurable deterministic 2-8 seat table setup with multiway blind/action rotation;
- browser table controls for deterministic seed and 2-8 seat replay;
- a first Kuhn poker CFR trainer with deterministic strategy output;
- deterministic evaluation of the learned Kuhn policy against a fixed cautious opponent;
- a small tabular Q-learning contrast trained against the fixed cautious opponent (not self-play);
- a complete deterministic hand simulator with payouts and event history;
- a small CLI simulation command;
- unit tests for ranking, blind order, legal actions, and deterministic seeds.
- committed hand-evaluation fixtures cross-checked with PokerKit, plus separate
  settlement fixtures for the project's side-pot and odd-chip policy;
- a provider-neutral, deterministic explanation adapter that cannot change game state;

The first engine uses reset-every-hand stacks of 100 big blinds and fixed blinds. It is an educational prototype, not a poker-strength system.
Chip values and the total chips at a table must fit JavaScript's safe integer range.
Matchup confidence intervals use a normal approximation and require at least two
distinct deals (four mirrored hands); small samples can still be misleading.
Each reported deal is played twice with the agents swapping seats. Matchup wins,
losses, and ties count the combined result of each mirrored pair, not individual hands.
Tournament standing intervals combine matchup variance in total-chip units, assuming
independent deal outcomes and using a normal approximation. Matchups use distinct
32-bit seeds, but this does not prove independence; small samples and selecting
parents based on the same estimates can make the intervals misleading.
Evolution rejects configurations whose training and held-out deal seed ranges
could overlap, including after the engine's 32-bit seed conversion.
Genome parameters and mutation rates must be finite values between zero and one.
The benchmark uses consecutive 32-bit deal seeds, wrapping at 2^32; each deal
is used twice for the two mirrored seat assignments.
Evaluation rejects batches that would exceed safe integer arithmetic or repeat
seeds within the engine's 32-bit seed period.

Short all-in raises do not individually reopen betting, but cumulative short raises
reopen it for a player who faces at least a full raise since their last action.
A player who checked may raise a short opening all-in. The three-raise cap still applies.
Once a betting round is complete, the engine accepts no further actions until
the next street is dealt.
All-in players and completed hands have no legal actions.
When all remaining opponents are all-in, the last player may only fold or call
an outstanding bet; once it is matched, the remaining community cards are dealt
without further betting. Each side pot is awarded only to eligible winners;
invalid winner lists are rejected rather than silently adjusted.
For tied pots, odd chips go clockwise starting with the first eligible winner left
of the button. Version 1 replays retain the earlier button-inclusive rule; new
version 2 replays use the left-of-button rule, including when a hand is resumed.

## Repository map

| Path | Purpose |
| --- | --- |
| `apps/web` | Browser table UI, replay controls, benchmark, and optional explanations |
| `packages/poker-engine` | Pure deterministic Hold'em rules |
| `packages/agents` | Serializable bot policies, simulation, evaluation, and benchmark |
| `packages/rl` | Separate Kuhn learning environment, CFR, and Q-learning experiments |
| `packages/evolution` | Tournament, held-out evaluation, mutation, and lineage experiments |
| `packages/explanations` | Optional pure explanation adapters |
| `PLAN.md` | Roadmap, learning path, and experiment milestones |

## Setup

The repository is configured as a pnpm workspace. If pnpm is not installed, `npx pnpm install` works without changing the repository.

### Start the browser app

From the repository folder, install dependencies and start the local development server:

```bash
npx pnpm install
npx pnpm dev
```

Open the **Local** address printed in the terminal (usually `http://localhost:5173`).
Leave that terminal running while you use the app; press `Ctrl+C` there to stop it.
The first startup builds the poker engine automatically. The server is local to your
computer; no account or external service is required. Turn off **Bot seat** to
choose actions manually for every seat. Replay seeds must be whole numbers in
JavaScript's safe integer range; invalid input leaves the current hand unchanged.

### Tests and experiments

Run these commands from another terminal in the repository folder:

```bash
npm test
npm run typecheck
npm run engine:simulate
npm run agents:evaluate -- 1000
npm run agents:benchmark -- 5000 42
npm run hand:simulate -- 42
npm run tournament:run -- 10
npm run evolution:run -- 2 10
npm run rl:kuhn -- 1000 42
npm run rl:evaluate -- 1000 1000 42
npm run rl:q-learning -- 1000 1000 42
npm run rl:compare -- 1000 1000 42
```

Fixture regeneration is optional and is the only workflow that needs Python.
Install its pinned, development-only verifier before running the fixture command:

```bash
python3 -m pip install -r scripts/requirements-fixtures.txt
npm run fixtures:generate
python3 -m unittest discover -s scripts -p 'test_*.py'
```

## Learning path

Start with [Your first poker experiment](docs/getting-started.md) for a guided
hand, a poker glossary, and an explanation of the learning and evolution examples.

When importing replay JSON, validation errors are announced beside the input without
discarding the pasted text. A successful import updates the seed and seat controls,
so **Reset hand** starts the imported configuration again. Recorded street and
settlement events must agree with the reconstructed hand. Imported hands remain
paused when changing the bot setting; choose an available action or use **Resume
live play** to continue, including when a bot or automatic runout is next.

1. Learn the deterministic engine and replayable events.
2. Add a visible browser table.
3. Compare simple rule-based opponents.
4. Implement Kuhn CFR before trying larger RL environments.
5. Evolve heuristic bots in variance-aware heads-up tournaments.
6. Add optional LLM explanations that can never change game state.
