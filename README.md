# AI Poker Player

An educational, local browser poker project. The project starts with a transparent poker engine and grows toward baseline bots, reinforcement learning, and evolutionary generations.

## Current milestone

The foundation includes:

- a TypeScript workspace layout;
- deterministic cards, shuffling, hand evaluation, and heads-up betting rules;
- a four-street hand model with a maximum of three raises per betting round;
- deterministic random, conservative, aggressive, and probability-aware baseline agents;
- decision telemetry and a reproducible agent evaluation CLI;
- mirrored-seat matchup evaluation that reports wins, ties, chip return, and average pot;
- variance-aware matchup output with sample standard deviation and a 95% confidence interval;
- a deterministic heads-up round-robin tournament runner;
- a seeded simulation benchmark with an explicit CLI throughput target;
- bounded heuristic genomes with deterministic mutation and top-k parent selection;
- deterministic generation runner with elite preservation and lineage records;
- configurable deterministic 2-8 seat table setup with multiway blind/action rotation;
- browser table controls for deterministic seed and 2-8 seat replay;
- a first Kuhn poker CFR trainer with deterministic strategy output;
- deterministic evaluation of the learned Kuhn policy against a fixed cautious opponent;
- a small tabular Q-learning contrast against the same fixed opponent;
- a complete deterministic hand simulator with payouts and event history;
- a small CLI simulation command;
- unit tests for ranking, blind order, legal actions, and deterministic seeds.
- committed hand-evaluation and settlement fixtures with an optional PokerKit regeneration boundary;
- a provider-neutral, deterministic explanation adapter that cannot change game state;

The first engine uses reset-every-hand stacks of 100 big blinds and fixed blinds. It is an educational prototype, not a poker-strength system.

## Repository map

| Path | Purpose |
| --- | --- |
| `apps/web` | Browser table UI (next milestone) |
| `packages/poker-engine` | Pure deterministic Hold'em rules |
| `packages/agents` | Serializable bot policies (next milestone) |
| `packages/rl` | Separate Kuhn/Leduc learning environments (later milestone) |
| `packages/evolution` | Tournament and mutation experiments (later milestone) |
| `packages/explanations` | Optional pure explanation adapters |
| `docs` | Beginner lessons and experiment notes |

## Setup

The repository is configured as a pnpm workspace. If pnpm is not installed, `npx pnpm install` works without changing the repository.

```bash
npx pnpm install
npm test
npm run typecheck
npm run engine:simulate
npm run agents:evaluate -- 1000
npm run agents:benchmark -- 10000 42
npm run fixtures:generate
npm run hand:simulate -- 42
npm run tournament:run -- 10
npm run evolution:run -- 2 10
npm run rl:kuhn -- 1000 42
npm run rl:evaluate -- 1000 1000 42
npm run rl:q-learning -- 1000 1000 42
npm run rl:compare -- 1000 1000 42
```

## Learning path

1. Learn the deterministic engine and replayable events.
2. Add a visible browser table.
3. Compare simple rule-based opponents.
4. Implement Kuhn CFR before trying larger RL environments.
5. Evolve heuristic bots in variance-aware heads-up tournaments.
6. Add optional LLM explanations that can never change game state.
