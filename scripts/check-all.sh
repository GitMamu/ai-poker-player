#!/usr/bin/env bash
# Every check the GitHub CI runs (.github/workflows/ci.yml), on your own computer: `npm run check`.
# GitHub CI is a convenience, not a requirement: this script is the same gate without GitHub, so work can go on
# when Actions are unavailable (for example no minutes left on a private repository). Run it before every push.
# Python packages for the checks go in .check-venv/ (not committed), made on the first run.
set -euo pipefail
cd "$(dirname "$0")/.."
VENV=.check-venv
if [ ! -x "$VENV/bin/python" ]; then
  python3 -m venv "$VENV"
fi
"$VENV/bin/python" -m pip install -q -r scripts/requirements-fixtures.txt -r ml/requirements-tests.txt
export PATH="$PWD/$VENV/bin:$PATH"   # the fixture generator calls python3

step() { printf '\n== %s\n' "$1"; }
step "TypeScript tests";   npm test
step "Type check";         npm run typecheck
step "Build";              npm run build
step "Engine fixtures (pokerkit)"; npm run fixtures:generate
step "Script tests";       python -m unittest discover -s scripts -p "test_*.py"
step "Fixtures unchanged"; git diff --exit-code -- fixtures/poker-engine-fixtures.json
step "Python ML tests";    python -m unittest discover -s ml/tests -t ml
printf '\nAll checks passed.\n'
