# Contributing

Thank you for looking. This is a teaching project about how game AIs make decisions, so small, well-explained
changes are the best kind. For a larger idea, open an issue first so we can agree on it.

## Set up

```bash
npx --yes pnpm@10.4.1 install --frozen-lockfile   # Node 22 or newer
npm run dev         # the web app
npm run check       # every check the CI runs: tests, type check, build, fixtures, Python tests
```

The README has the full list of commands, and [AGENTS.md](AGENTS.md) describes the working rules in detail.

## Rules of the house

- **The engine stays pure and deterministic.** `packages/poker-engine` has no DOM, no React, no network and no
  `Math.random()`: every result follows from an explicit seed.
- **Rule changes need a test.** Do not change rewards, legal actions, payouts or randomness without a test that
  states the invariant. The compiled `.js` files in `packages/poker-engine/src` are committed; recompile them after
  changing a `.ts` file (the command is in `packages/poker-engine/src/compiled.test.ts`).
- **A bot is only "better" if it is proven better:** same deals, seats swapped, a stated confidence range, and a
  record of the seed and the command.
- **Machine learning lives in Python under `ml/`,** with pinned requirements and its own tests. Python is never a
  runtime dependency of the web app or of `npm test`.
- **Run `npm run check` before you open a pull request.**

## Secrets

- Never commit an API key, token or password. Keep them in a `.env` file; `.env*` is already in `.gitignore`.
- Run `gitleaks detect` before you push anything you are unsure about.
- If a key was ever committed, treat it as leaked and revoke it.

## Your commit email

Use your GitHub noreply address so your personal email stays out of the history:

```bash
git config user.email "<your id>+<your username>@users.noreply.github.com"
```

In GitHub, Settings, Emails, also tick "Keep my email addresses private" and "Block command line pushes that
expose my email".

## Pull requests

Work on a branch and open a pull request against `main`. The three CI jobs (Ubuntu, macOS, Windows) must pass.
`main` is protected: no force-pushes, and changes come in through a passing pull request.
