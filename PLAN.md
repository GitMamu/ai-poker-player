# AI Poker Player Implementation Plan

**Plan date:** 2026-11-08


## The big picture

```mermaid
flowchart LR
    you(["You"]) --> game["Poker game<br/>in the browser"]
    game --> bots["Bots to play against"]
    train["Training on a computer<br/>(Python)"] --> test{"Passes<br/>the test?"}
    test -- yes --> bots
    class you,game,bots,train,test done
    classDef done fill:#1f883d,stroke:#116329,color:#ffffff
    classDef now fill:#bf8700,stroke:#7d4e00,color:#ffffff
    classDef later fill:#eaeef2,stroke:#6e7781,color:#24292f,stroke-dasharray:4 3
```

## Problem and proposed approach

The goal is to turn it into a beginner-friendly local browser application that demonstrates poker rules, bot decisions, reinforcement learning, and an evolutionary tournament loop without hiding the important concepts behind production-scale infrastructure.

The proposed approach is a staged TypeScript web application:

1. Build a deterministic, testable poker domain core first.
2. Add a replayable table UI that visualizes state, seats, cards, actions, pot, and hand history.
3. Add simple rule-based opponents and measurable bot evaluation.
4. Introduce game-theoretic learning in small educational steps, beginning with tabular CFR and Q-learning in TypeScript on a compact environment.
5. Add variance-aware tournaments and an explicit top-k parent/copy-with-mutation generation loop.
6. Add an optional explanation adapter later; it must consume recorded decisions and never replace the game engine or RL state transitions.

The initial implementation should use pnpm workspaces with a simple Vite + React + TypeScript frontend and a small in-browser simulation layer. M4 is explicitly tabular CFR plus a small Q-learning contrast in TypeScript for educational transparency. A separate Python training service using ecosystems such as PyTorch, RLCard, or OpenSpiel is deferred to a later milestone and must communicate through a documented, narrow API if it is ever needed.

## Todos

- Establishing the beginner-friendly repository structure and contributor workflow
- Defining the deterministic poker domain model and hand-resolution rules
- Building the replayable browser table prototype
- Adding baseline opponents and observable decision telemetry
- Introducing the staged reinforcement-learning environment
- Implementing tournaments and evolutionary bot generations
- Adding educational documentation, examples, and agent instructions
- Verifying behavior with unit, integration, and deterministic simulation tests

## Architecture

- `apps/web`: browser UI — table rendering plus a collapsible tab panel (Play, Bots, Learn, Evolve, Replay, Dev). Lab tabs call the `agents`, `rl`, and `evolution` packages through a pure, seeded runner (`lab.ts`) inside a Web Worker.
- `packages/poker-engine`: pure deterministic Hold'em rules, cards, deck, actions, betting state, legal-action validation, hand evaluation, showdown, side pots, and seeded randomness interfaces.
- `packages/agents`: human/manual agent, simple heuristic agents, random agent, and a pure data-in/data-out agent interface so agents can run in Web Workers later.
- `packages/rl`: separate Kuhn/Leduc environments, observation/action encoding, reward definitions, tabular CFR/Q-learning experiments, and evaluation harness. These environments do not initially plug into the Hold'em engine.
- `packages/evolution`: tournament runner, fitness metrics, parent selection, mutation/copying, generation metadata, and reproducible seeds.
- `docs`: glossary, architecture diagrams, milestone guides, experiment notes, and "how to work with AI agents" instructions.
- `tests` or colocated test files: engine invariants, UI-level flows, simulation regression tests, and seeded experiment snapshots.

Use explicit serializable types for public state and events so a hand can be saved, replayed, tested, and later explained. Every persisted event stream includes an `eventSchemaVersion` from day one. MVP replay policy is to support the current schema plus one explicit migration function when the schema changes; test a round-trip across a version bump. Keep rendering, decision-making, and rule enforcement separate. Define one master seed per experiment and derive deck, agent, tournament, and mutation seeds with a documented stable hash of `masterSeed + labeledPath`, then initialize a pure synchronous `mulberry32` PRNG. Agents receive RNG state through input data and return updated RNG state as output; no agent may call `Math.random()` or Web Crypto.

## Beginner learning path

1. **Foundation:** cards, deck, seats, blinds, legal actions, betting rounds, showdown, and a single hand.
2. **Replayable product:** human-controlled action selection, bot turns, table state, hand history, reset, and deterministic replay.
3. **Baselines:** random, fold/call, and simple probability/position heuristics; compare them using repeatable batches.
4. **RL concepts:** introduce state/observation, action space, reward, episode, policy, and evaluation with Kuhn first, then use Leduc as a stretch goal before scaling to Texas Hold'em.
5. **Evolution:** run bot tournaments, preserve metrics, copy top-k parents by default, mutate a small parameter set, and compare generations with a later single-winner experiment.
6. **Optional explanations:** turn structured decision events into plain-language explanations through a replaceable adapter, with clear labels when explanations are approximate.

Each milestone should include a short README lesson, a runnable example, and one test that demonstrates the concept.

## GitHub and AI-agent workflow

- Keep `main` stable and use one focused branch/PR per milestone.
- Make small commits with educational messages; link each milestone to a README or issue.
- Every change should state its purpose, touched area, validation command, and any experiment seed.
- Add a concise `AGENTS.md` or equivalent repository instruction file in M0 (about one page): inspect existing types/tests first, make narrow changes, explain trade-offs, avoid silent dependencies, and report validation. Keep process overhead proportional to the change; detailed seed/experiment reporting is required for engine, bot, RL, and evolution work, not typo fixes.
- Prefer agents for bounded tasks: one agent can inspect a candidate library, another can propose tests, and an implementation agent can make the smallest reviewed change. The human should approve architecture and merge PRs.
- Require agents to report files changed, commands run, failures, and follow-up risks. Do not let an LLM directly modify rewards or rules without tests.
- Add issue templates or milestone checklists only after the first working vertical slice exists, so project management does not become the project.

## MVP milestones

### M0: Project foundation

Replace the placeholder README with the product goal, setup instructions, glossary, repository map, coding conventions, and milestone list. Add a pnpm workspace, Vite/React/TypeScript skeleton, Vitest, a minimal test command, and a concise one-page `AGENTS.md`. Define the pure serializable agent interface and stable seed-derivation helper before Web Worker work begins.

### M1a: Heads-up engine foundation

Implement a deliberately scoped heads-up simplified no-limit Texas Hold'em prototype with a maximum of three raises per betting round and a complete four-street hand (preflop, flop, turn, river). Include cards, deck handling, hand evaluation, seeded randomness, legal actions, minimum-raise enforcement, showdown, and a pure data-in/data-out agent interface. The button posts the small blind and acts first preflop but last on later streets; make this an explicit test. Use reset-every-hand stacks of 100 big blinds and fixed blinds so metrics stay easy to interpret. Define the action space and capped-raise rule explicitly. Add hand-ranking and showdown fixtures to the Vitest suite and use a small CLI runner for deterministic single-hand and batch checks.

### M1b: Multiway accounting and persistence

Extend the engine to 2-4 seats with all-in handling, side-pot construction, odd-chip splitting, versioned event logs, replay serialization, and multiway settlement. Add the CLI batch runner for thousands of seeded hands here. Include conservation-of-chips as an explicit property test across randomized hands. Cross-check hand evaluation, showdown, side pots, and odd-chip payouts by generating a fixture corpus once with a pinned PokerKit version and a dev-only Python script, committing the resulting JSON fixtures, and testing the TypeScript engine against those fixtures. Cross-check legal-action sequences only when they stay below the three-raise cap. Document a fixed odd-chip convention (award remainder chips clockwise from the button among eligible winners) and ensure the fixture generator uses the same convention. Do not make runtime Python/PokerKit execution part of the MVP. Add a one-line fixture regeneration command.

### M2: Browser table vertical slice

Render the dark table, seats, cards, pot, current action, controls, and hand history. Add replay controls and a deterministic demo hand so the UI can be verified without a trained model.

### M3: Simple opponents and evaluation

Add random, conservative, aggressive, and probability-aware baseline agents. Run seeded batches and show win rate, chip return, action frequencies, confidence intervals, and limitations in the UI or experiment output. Use duplicate/mirrored deals so each bot plays both seats of the same deal, reducing variance. Move large batches into Web Workers so tens of thousands of hands do not block the browser main thread. Define a measurable performance target, such as 10,000 heads-up hands in under 5 seconds in the CLI and under 10 seconds in a production browser build, then benchmark and revise only with evidence.

### M4: Small game-theoretic learning environment

Ship Kuhn first inside `packages/rl`; treat Leduc as a stretch goal. Define observations, legal-action masking, rewards, episode termination, and a baseline training/evaluation loop. Implement tabular CFR first because it demonstrates imperfect-information reasoning and has verifiable behavior; validate convergence against Kuhn's known first-player game value of -1/18 and an exploitability threshold. Add tabular Q-learning/self-play as a contrast, not as a claim of poker-strength play. Compare it with CFR using fixed seeds, tolerances, and a generated report rather than a brittle pass/fail claim. A Hold'em adapter is a later milestone, and a Python RL service is explicitly out of scope for M4.

### M5: Tournament and evolutionary loop

Create reproducible heads-up round-robin tournaments of independent reset-stack hands with a fixed small population and at least 10,000 mirrored hands per matchup as a sanity-check target (5,000 distinct deals when each deal is played in both seats). Use measured variance to derive the required sample size for a target confidence interval; record the estimate and runtime. Evolve rule-based heuristic agents first, not RL policies. Select parents using only a training seed/deal pool; evaluate the resulting generation on a held-out pool that never influences selection. Record confidence intervals, keep the top-k parents as the default product behavior to preserve diversity, copy selected parents, and apply bounded mutations only to named parameters such as aggression, bluff frequency, and hand-strength thresholds. Treat literal single-winner copying as a later comparison experiment. The selection policy must be encoded and tested, not implied by UI behavior.

### M6: Optional explanation layer

Add a provider-neutral explanation interface that reads structured decision events, probabilities, and selected actions. Keep it disabled by default, cache or mock it in tests, and never permit generated text to change game state.

### M7: Tabbed browser lab

Bring every milestone into one page so a visitor can play, compare bots, watch learning, and watch evolution without a terminal.

- **Play:** 2–8 players, choice of opponent bot or pass-and-play, action buttons under the table, and **New hand** (next seed). Opponents' hole cards stay face down until a contested showdown; a folded-out winner never reveals.
- **Bots:** seeded mirrored-deal comparison of any two bots, with a 95% range and action mix.
- **Learn:** Kuhn CFR and Q-learning with an exploitability learning curve, tests against a cautious opponent on a separate evaluation seed, and the learned CFR strategy.
- **Evolve:** generations that appear live as each finishes, a table of how each generation's best bot does against fixed built-in bots and how its strategy changed, kept/eliminated marks, mutated children with parent lineage, and a held-out champion that can be played at the table.
- **Replay:** read-only stepping and 1x/4x/16x auto-play over the current hand; bots pause while it is open.
- **Dev:** seed, show all cards, explanations, benchmark, event export/import, settlement details, and raw history.

Every lab run is deterministic from an explicit seed, validated against browser-size limits, and executed in a Web Worker. No engine rules, rewards, or payouts change in this milestone; tests cover tab behavior, hidden cards, replay, and the lab runners.

## Status (2026-12-08)

| Milestone | State |
|---|---|
| M0–M6 | Done |
| M7: Tabbed browser lab | Done, merged into `main` |
| Hosting | Done: `main` deploys automatically to [ai-poker-player.vercel.app](https://ai-poker-player.vercel.app) as static files |
| Web polish | Done: 8-bit arcade restyle, fit-to-screen layout, English/German/French/Italian |
| Onboarding | Done: coin-machine intro (`apps/web/src/Intro.tsx`) that scales to any screen, accepts a click or a mouse/touch drag into the slot, honours reduced motion, can be skipped, shows once per session, and has its own tests |
| Roadmap | Phases 0 to 4 done (Phase 4: hall of fame, evolved networks, league, training loop and critique feedback; Grandmaster is `league-v2`); Phase 5 done 2026-12-14 (LFM3-1.7B chosen and speed-tested; fine-tuned model v2 passed the language-model gate in the browser (100% legal moves, plays as well as league-v2) and is the game's "Language model (beta)": it plays, talks at the table, chats between hands, words the bots' explanations and answers Ask the coach; uploaded to Hugging Face (private); next: make the model public, see docs/roadmap.md); Phase 6 planned; see [docs/roadmap.md](docs/roadmap.md) |
| Odds | Done: per-seat win chance on the table (only when every live seat is face up) and the Joker helper (own cards only), both seeded Monte Carlo in a Web Worker (`apps/web/src/odds.ts`) |

```mermaid
flowchart LR
    a["Game + bots"] --> b["Smarter bots"] --> c["Neural network"] --> d["AI improves itself"] --> e["Talking AI"] --> f["Online play"]
    class a,b,c,d,e done
    class f later
    classDef done fill:#1f883d,stroke:#116329,color:#ffffff
    classDef now fill:#bf8700,stroke:#7d4e00,color:#ffffff
    classDef later fill:#eaeef2,stroke:#6e7781,color:#24292f,stroke-dasharray:4 3
```

*Green = done, amber = in progress, grey = planned*

Next, in order (the full plan, with features and open questions, is in [docs/roadmap.md](docs/roadmap.md)):

1. **Product features on the current bots:** done (roadmap Phase 1, all of 1.1 to 1.11; the MIT license in `LICENSE` is done).
2. **Smarter agents:** done (roadmap Phase 2): the strategy-search Thinker, the Reader, the explain agent, self-critique, strategy charts and the exploitability meter. Ask the coach (2.5) moved to Phase 5.
3. **Deeper learning:** a small learned policy network (imitation first, then self-play), evolving learned policies alongside heuristic bots, hall of fame and league mode (Phases 3-4).
4. **Optional language model:** an agent opponent you can play against, whose moves the engine checks, and natural wording for explanations (Phase 5) The model is Liquid AI's LFM3-1.7B: fine-tuned from the full file, then shrunk to 4 bits (about 1 GB) so it runs in the player's browser.
5. **Online play:** server-authoritative multiplayer, leaderboard, and opt-in crowd data on a small realtime service (Phase 6).
6. **Offline training in Python:** all new machine learning is written in Python under `ml/`, runs on a developer machine, and ships finished exported model files. The TypeScript engine stays authoritative, and a hosted training service stays out of scope unless it is documented behind a narrow API.

## RL and evolution design notes

- Separate training from evaluation; never use the same random seeds or opponents for both without documenting it.
- Start with tabular policies and observable metrics before introducing complex algorithms.
- Use legal-action masks and explicit reward definitions to avoid accidental invalid moves or reward leakage.
- Preserve checkpoints and experiment metadata in a simple local format first.
- Mutation should change a small, named set of parameters with a recorded seed and parent identifier.
- Compare generations against fixed baselines and a held-out evaluation pool to reduce self-play overfitting.

## Testing strategy

- Unit tests for card/deck invariants, hand rankings, tie splitting, legal actions, betting transitions, and seeded determinism.
- Property-style or table-driven tests for malformed actions, all-in/fold edge cases, empty/partial boards, and multi-way pots.
- An explicit conservation-of-chips property: total chips before a hand equals total chips after settlement, including side pots, folds, all-ins, ties, and odd-chip distribution.
- Integration tests for a complete hand and replay round-trip from serialized events.
- Simulation regression tests with fixed seeds and expected aggregate ranges, confidence intervals, and payout invariants—not brittle single-game outcomes.
- RL tests for observation shapes, action masks, terminal rewards, deterministic environment resets, and CFR exploitability/regret trends on small known games.
- Evolution tests for top-k preservation, mutation bounds, parent lineage, master-seed derivation, reproducible tournaments, and metric serialization.
- Browser smoke tests only after the core engine is stable; UI tests should assert visible state and controls rather than implementation details.
- Use Vitest as the default unit/integration test runner because it fits the Vite toolchain; add browser-level testing only when the first UI slice exists.

## Borrow versus implement

| Candidate | Use in this project | License / caution |
|---|---|---|
| RLCard | Reference its environment/agent abstractions and possibly use it for a later educational benchmark or adapter. Do not make it the browser engine. | Current repository metadata reports MIT; it is not a primary MVP dependency and appears less actively maintained, so pin any later comparison and retain notices if code is reused. |
| PyPokerEngine | Study its game-loop and player callback ideas; consider it only as a comparison or backend experiment. | Current repository metadata reports MIT; treat it as historical reference rather than a maintained dependency, and review the exact version before reuse. |
| PokerKit | Use as a reference for comprehensive poker rules and variants and as a one-time Python fixture generator for M1b. | Current repository metadata reports MIT and recent activity; preserve attribution/license if code is incorporated, but commit generated JSON so the TypeScript MVP has no runtime Python dependency. |
| OpenSpiel | Use for research comparisons, Kuhn/Leduc/CFR concepts, and algorithm validation. Avoid coupling the beginner UI to its C++/Python framework initially. | Current repository metadata reports Apache-2.0 and recent activity; retain license/notice requirements and review bundled third-party licenses. |

Implement ourselves: the project-specific serializable event model, educational UI, milestone examples, baseline agents, tournament/evolution policy, documentation, and the narrow RL adapter. Before copying any code, inspect the source license, notices, dependencies, and maintenance status; prefer concepts and small independently written implementations over wholesale copying.

## Notes and boundaries

- Do not include the referenced personal course files or presentation in the repository; summarize only ideas that are appropriate to share.
- Do not promise poker-strength performance. The first success criterion is a transparent, replayable educational prototype with reproducible experiments.
- Avoid authentication, server deployment, distributed training, databases, and production observability until a local vertical slice proves they are needed. Serving the built page as static files is fine because everything still runs in the visitor's browser. This boundary holds through roadmap Phases 1-5; Phase 6 (multiplayer, leaderboard, crowd data) deliberately adds a small realtime service, which must reuse the pure engine and keep a documented, provider-neutral protocol.
- The first tournament format is heads-up round-robin with a small fixed population and reset stacks; multiway evaluation and 2-8-seat tournament formats follow after the variance and side-pot behavior are trustworthy.
- The engine's fixed money model for the MVP is 100-big-blind stacks reset every hand with fixed blinds; "tournament" initially means repeated independent matches, not elimination or bust-out play.
- New hands award odd chips clockwise beginning with the first eligible tied winner left of the button. Version 1 event streams retain the earlier button-inclusive rule; version 2 streams use the new rule.
- Performance targets refer to mirrored hands: 10,000 mirrored hands means 5,000 distinct deals, and population/runtime estimates must state both numbers.
