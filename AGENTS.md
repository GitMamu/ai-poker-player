# Working in AI Poker Player

Start by reading the package README and existing tests. Keep the game engine pure TypeScript: no DOM, React, `Math.random()`, or network calls. Public state and events must be JSON-serializable and deterministic from an explicit seed.

Make focused changes, add or update tests for rule changes, and run `npm test` plus `npm run typecheck` before reporting completion. For simulation or learning work, record the seed and validation command. Do not change rewards, legal actions, payouts, or randomness without documenting the invariant in a test.

## Engine build output

The compiled `.js` files in `packages/poker-engine/src` are committed next to their `.ts` sources, and the tests load the `.js` when it exists. After you change an engine `.ts` file, compile it again with the command in `packages/poker-engine/src/compiled.test.ts`, or every test keeps running the old engine. That test fails when a `.js` has drifted from its source.

## Machine learning

Write all new machine-learning code in Python under `ml/`, with pinned requirements and its own tests. Python must never become a runtime dependency of the web app or of `npm test`. The TypeScript engine is the authority on rules: Python code that uses poker rules is checked against fixtures generated from it, and a model is promoted only on a TypeScript-engine evaluation with recorded seeds.

## Secrets safety

- Never commit or expose API keys or other secrets. Keep them in a `.env` file that is listed in `.gitignore`.
- Run `gitleaks detect` for secret scanning, and run it before the repository goes public. If a key was ever committed, revoke and rotate it.
- Never push, and never change repository visibility. The owner does both.
