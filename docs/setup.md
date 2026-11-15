# Setup on Windows, macOS, and Linux

AI Poker Player is a local web application, not a native desktop installer.
The three operating systems use the same code and browser interface.

## Prerequisites

- Install [Node.js 22 LTS](https://nodejs.org/) (which includes npm and npx) and
  [Git](https://git-scm.com/downloads). Open a new terminal after installing.
- Check `node --version`, `npm --version`, and `git --version`. The setup below
  uses pnpm 10.4.1 through npx; it does not require a global pnpm installation.
- Use PowerShell on Windows, or Terminal on macOS/Linux. Install Python 3.12 only
  if you want to regenerate the optional reference fixtures.

Clone the repository if you do not already have it, then enter its folder:

```text
git clone https://github.com/GitMamu/AI-Poker-Player.git
cd AI-Poker-Player
```

In PowerShell, if execution policy blocks `npm` or `npx`, use `npm.cmd` and
`npx.cmd` instead (for example, `npx.cmd --yes pnpm@10.4.1 install --frozen-lockfile`).
These commands still require the installed Node.js tools to be on PATH.

## Install and start

Run these commands in the repository folder on any of the three systems:

```text
npx --yes pnpm@10.4.1 install --frozen-lockfile
npm run dev
```

Open the address printed in the terminal. To just play, use
[ai-poker-player.vercel.app](https://ai-poker-player.vercel.app) instead.
Leave the terminal running while you use the app; press `Ctrl+C` there to stop it.
The startup command builds the poker engine automatically. No account or external
service is needed to play locally.

## Test and build

From another terminal in the repository folder:

```text
npm test
npm run typecheck
npm run build
```

The production browser build is written to `apps/web/dist`. The
[learning guide](getting-started.md) and [README](../README.md) include runnable
experiments.

## Optional fixture regeneration

The committed fixtures are used by normal tests, so Python and PokerKit are not
needed for playing, building, or `npm test`. To regenerate them, install Python
3.12 with pip and create a virtual environment from the repository folder.
These commands install the pinned development-only PokerKit dependency into
`.venv`, not into your global Python installation.

### Windows (PowerShell)

Install Python 3.12 from [python.org](https://www.python.org/downloads/) with
the Python launcher (`py`), then run:

```powershell
py -3.12 -m venv .venv
$env:Path = "$PWD\.venv\Scripts;$env:Path"
python -m pip install -r scripts/requirements-fixtures.txt
npm run fixtures:generate
python -m unittest discover -s scripts -p "test_*.py"
```

The PATH change applies only to this PowerShell window; reopen the terminal to
undo it. If needed, use `npm.cmd` as described above.

### macOS and Linux

Ensure `python3` is Python 3.12 with the `venv` and `pip` modules available
(some Linux distributions package `venv` separately), then run:

```bash
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r scripts/requirements-fixtures.txt
npm run fixtures:generate
python3 -m unittest discover -s scripts -p 'test_*.py'
deactivate
```

The fixture command selects `python` on Windows and `python3` on macOS/Linux,
so keep the virtual environment active or on PATH while running it. Regeneration
rewrites `fixtures/poker-engine-fixtures.json`; review any changes with `git diff`.
The cross-platform CI workflow runs tests, typecheck, build, and fixture
regeneration on Windows, macOS, and Linux when the workflow is executed.
