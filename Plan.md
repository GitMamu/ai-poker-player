# AI Poker Player Plan

**Plan date:** 2026-11-08

This is the implementation plan agreed for this repository and used during
the current coding session. Status labels below distinguish what is complete,
what is being implemented now, and what remains upcoming.

This project is an educational poker laboratory: first make the rules
transparent and replayable, then add bots, reinforcement learning, and
evolutionary experiments. The goal is not to hide complexity behind a black
box. Every important decision should be inspectable, testable, and reproducible
from an explicit seed.

## Product goals

- Run locally in a browser with no required network service.
- Show a dark, readable poker table with seats, cards, actions, pot, and hand history.
- Start with a simple educational prototype before optimizing playing strength.
- Support deterministic replays so a learner can reproduce an experiment.
- Grow from simple opponents to tournaments and evolving bot generations.
- Add an optional LLM explanation layer later; it must explain the engine and
  never change rewards, legal actions, payouts, or randomness.

## Architecture

The repository is a pnpm workspace:

| Area | Responsibility |
| --- | --- |
| `apps/web` | Local React/Vite table and replay controls |
| `packages/poker-engine` | Pure TypeScript cards, rules, state, events, and settlement |
| `packages/agents` | Serializable deterministic bot policies and evaluation |
| `packages/evolution` | Tournaments, genomes, mutation, lineage, and generations |
| `packages/rl` | Small learning environments, CFR, Q-learning, and comparisons |
| `docs` | Future lessons, experiment notes, and worked examples |

The engine has no DOM, React, network calls, or `Math.random()`. Public state and
events are JSON-serializable. Randomness comes from explicit seeds and stable
seed derivation.

## Roadmap

### Completed foundation

- Workspace setup, repository instructions, and beginner README.
- Deterministic cards, shuffling, hand evaluation, blinds, betting, streets,
  events, side pots, payouts, and odd-chip handling.
- Baseline random, conservative, aggressive, and probability-aware agents.
- Deterministic hand simulation, mirrored-seat matchup evaluation, confidence
  metrics, and round-robin tournaments.
- Explicit heuristic genomes, bounded seeded mutation, top-k parent selection,
  lineage records, and multi-generation runs.
- Kuhn poker state transitions, tabular CFR, policy evaluation, and a small
  tabular Q-learning contrast.
- Deterministic multiway table setup for 2–8 seats, including blind and action
  rotation.
- Browser controls for seed and seat count, plus a replay hand-history panel.

### In progress

1. Human-vs-bot interaction in the browser, using the existing deterministic
   agent contract and keeping the bot decision visible in hand history.

### Upcoming engine and browser milestones

1. Expand hand history into structured, versioned events that can be copied and
   replayed.
2. Integrate multiway action and all-in settlement into complete browser hands.
3. Add a Web Worker batch runner so larger experiments do not block the UI.

### Learning milestones

1. Compare CFR and Q-learning on Kuhn with the same seed and opponent pool.
2. Add a held-out evaluation pool and mirrored seating to reduce positional bias.
3. Introduce Leduc as a stretch environment after Kuhn is understood.
4. Connect learned policies to the common agent interface only after their
   rewards and action semantics are documented.

### Evolution milestones

1. Preserve top performers as elites and mutate bounded heuristic genomes.
2. Record generation number, parent IDs, mutation seed, and genome values.
3. Evaluate generations on fixed and held-out pools.
4. Add selection reports that distinguish score from uncertainty.
5. Later, experiment with learned policies as parents without changing the
   deterministic tournament contract.

## Beginner learning path

1. Change a seed and observe that the same hand can be replayed.
2. Read the engine tests before changing a rule.
3. Run a hand simulation and inspect JSON state/events.
4. Compare baseline agents in a mirrored matchup.
5. Run a tournament and inspect standings and chip conservation.
6. Train Kuhn CFR, then compare it with Q-learning.
7. Evolve a small population and inspect lineage.
8. Only then scale to larger environments or stronger agents.

## GitHub and AI-agent workflow

- Keep changes small and milestone-focused.
- Use one branch or worktree per coherent change.
- Ask an AI agent to inspect the relevant README, tests, and source before editing.
- Require the agent to state the invariant it is preserving.
- Review diffs before committing; do not accept generated code without reading it.
- Use clear commits with the required Copilot co-author trailer.
- Push or open a pull request only after tests and type-checking pass.
- Never copy candidate-project code blindly. Review its license and use it as
  reference material only.

Useful commands:

```bash
npm test
npm run typecheck
npx pnpm --filter @ai-poker/web build
npm run hand:simulate -- 42
npm run tournament:run -- 10
npm run rl:compare -- 1000 1000 42
```

## Testing and invariants

Every rule or learning change should add a focused test. Important invariants:

- The same explicit seed produces the same state, actions, and output.
- Illegal actions are rejected.
- Legal actions remain consistent with stack, commitments, folds, and raise caps.
- Chips are conserved through settlement and tournaments.
- Side pots exclude folded players from eligibility but include their chips.
- Events and experiment results survive JSON serialization.
- Mirrored evaluations record both seats when positional variance matters.
- Learning experiments record their seed and validation command.

## Current status

The repository is a working educational prototype. The deterministic engine,
baseline agents, evolutionary runner, Kuhn learning experiments, multiway setup,
and browser replay UI are implemented. Human-vs-bot interaction is in progress;
richer event replay and complete multiway hands are upcoming. The project is
intentionally not yet a production-strength poker bot.
