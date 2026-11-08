# AI Poker Player

A local, educational poker project for learning how a game engine, simple
opponents, reinforcement learning, and evolutionary experiments fit together.
Play hands in your browser, replay decisions, and run repeatable experiments.

**This is a teaching prototype, not a poker-strength player.** Its rules and
learning environments are intentionally simplified, and it is not intended for
real-money play.

## Get started

Install Node.js 22 and npm, then open a terminal in the repository folder:

```bash
npx --yes pnpm@10.4.1 install --frozen-lockfile
npm run dev
```

Open the **Local** address printed in the terminal, usually
`http://localhost:5173`. Keep the terminal open while using the app; press
`Ctrl+C` to stop it. The first startup builds the poker engine automatically.
Everything runs locally without an account or external service.
For prerequisites and platform-specific commands, see
[Windows, macOS, and Linux setup](docs/setup.md).

Start with [Your first poker experiment](docs/getting-started.md) for a guided
hand, a poker glossary, and examples of working with an AI coding agent.

## What works today

The browser page has six tabs in a right-hand panel, which you can hide with
**Hide »** and reopen with **« Menu**:

- **Play:** pick the number of players and your opponent bot, or turn off
  **Play against bots** to control every seat yourself. Actions appear under the
  table; **New hand** deals the next seed.
- **Bots:** compare any two bots on mirrored deals.
- **Learn:** train CFR and Q-learning on Kuhn poker and watch exploitability fall.
- **Evolve:** run generations of heuristic bots, see who is kept or eliminated,
  and play against the champion.
- **Replay:** step through the current hand, or auto-play it at 1x, 4x, or 16x.
- **Dev:** hand seed, show all cards, decision explanations, benchmark,
  event export/import, and the raw hand history.

Every run shows its seed and runs in a background Web Worker, so the page stays
responsive.

- **Poker table:** play or watch deterministic Hold'em hands with 2–8 seats,
  legal actions, community cards, side pots, hand history, and replay import/export.
  Turn off **Play against bots** to control every seat.
- **Simple opponents:** compare seeded rule-based bots using mirrored deals,
  action counts, chip returns, and approximate confidence intervals.
- **Learning experiments:** explore Kuhn poker with CFR and Q-learning, or run
  an early heads-up Hold'em Q-learning experiment against a fixed baseline.
  The Hold'em learner is separate from the browser bots.
- **Evolution:** run reproducible heads-up tournaments, select top parents, and
  create mutated heuristic bots; held-out deals are used for evaluation.
- **Explanations:** an optional, provider-neutral explanation layer displays
  structured decision information. No external LLM provider is connected.

The engine resets stacks each hand, uses fixed blinds and a three-raise cap.
Opponents' cards stay face down until a contested showdown; the Replay tab and
**Show all cards** on the Dev tab reveal them. New hands award odd chips
starting left of the button; older version 1 replays retain their original
button-inclusive rule. Imported hands stay paused until you choose an action or
select **Resume live play**. See [project details](docs/project-reference.md)
for rule, replay, and evaluation limitations.

## Try an experiment

Run commands from the repository folder:

```bash
npm run agents:evaluate -- 1000
npm run rl:compare -- 1000 1000 42
npm run agents:learn-holdem -- 1000 500 42 1000042
npm run evolution:run -- 2 10
```

The Hold'em example trains on seed range starting at `42` and evaluates on a
separate range starting at `1000042`. Its coarse observations and fixed
check-or-call opponent make it a learning exercise, not evidence of strong
play. Small samples and confidence intervals can be misleading. The
[beginner guide](docs/getting-started.md) explains the output and limitations.

## Development

```bash
npm test
npm run typecheck
npm run build
```

The engine is pure TypeScript and uses explicit seeds. Python is optional and
needed only to regenerate PokerKit verification fixtures; see the
[setup guide](docs/setup.md#optional-fixture-regeneration).

| Path | Purpose |
| --- | --- |
| `apps/web` | Local browser table, replays, and benchmark |
| `packages/poker-engine` | Deterministic poker rules and settlement |
| `packages/agents` | Baseline bots, simulations, evaluation, and Hold'em experiment |
| `packages/rl` | Separate Kuhn poker learning experiments |
| `packages/evolution` | Tournaments, selection, mutation, and lineage |
| `packages/explanations` | Optional explanation interfaces |

## Direction

The original milestones establish a replayable poker engine, baseline agents,
small learning examples, evolutionary tournaments, and an explanation
foundation. Next steps deepen learning and evaluation without claiming a
production-ready or strong poker player. A richer Hold'em learner, broader
opponent evaluation, and external LLM integration remain future work.

Read [PLAN.md](PLAN.md) for the architecture, milestones, learning path, and
testing strategy. [AGENTS.md](AGENTS.md) describes the repository's rules for
AI-assisted changes.
