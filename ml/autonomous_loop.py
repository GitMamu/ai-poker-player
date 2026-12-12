"""The autonomous training loop (roadmap 4.4): train a candidate, measure it, and ship it only if it is better.

Each cycle:

0. **Critique.** The self-critique (roadmap 2.4) reviews the champion's heads-up play on deals no model trains on,
   for the comparison in step 5. With --train-on-critique it also writes the champion's flagged mistakes on other
   deals, with the better move, as training data (npm run critique:data, roadmap 4.5). That is off by default: the
   first run with it (2026-12-12-auto-v2) cut the flagged mistakes from 2.6 to 0.3 per 100 decisions but lost to the
   champion, because the coach's yardstick (equity against a random hand) calls many correct folds mistakes.
1. **Train.** League training (ml/train_league.py, roadmap 4.3) from the current champion, the newest member of the
   hall of fame, makes a candidate. Its self-play hands are the training data.
2. **Reference scores.** ml/add_parity_samples.py adds the PyTorch scores the app's parity test checks.
3. **Gate.** The promotion gate (npm run network:gate) plays the exported file in the TypeScript engine, the same
   file and engine the app uses, so it measures exactly what would ship.
4. **Decide.** A candidate that passes every rule is promoted (copied into the app and added to the hall of fame);
   one that fails is not, and the log lists the rules it failed.
5. **Critique again.** The candidate is reviewed on that second set of deals, so the log compares both models on
   hands neither learned from. This is reported, not a rule of the gate.

Every run gets a folder, ml/runs/<date>-<candidate>/, with run.json (seeds, settings, commands, times, the gate's
numbers and the decision) and log.md, the same as a page to read. A candidate that is not promoted is moved there
too, so ml/models holds only shipped models and the records of earlier milestones. Nothing is committed or pushed:
the owner reviews the result and does that.

    ml/.venv/bin/python ml/autonomous_loop.py [--cycles 1] [--seed N] [--no-promote] [-- league options]

Options after `--` go to ml/train_league.py, for example `-- --rounds 8`. Each new cycle starts from whatever is
the champion then, so a promotion in one cycle is the starting point of the next.
"""

from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

from poker_ml.loop import decision, default_seed, name_from_folder, next_name, render_log

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parent
MODELS = ROOT / "models"
RUNS = ROOT / "runs"
HALL = MODELS / "hall-of-fame.json"


def git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=REPO, capture_output=True, text=True, check=True).stdout.strip()


def earlier_runs() -> list[dict]:
    return [json.loads(path.read_text()) for path in sorted(RUNS.glob("*/run.json"))]


def taken_names(runs: list[dict]) -> set[str]:
    hall = {m["name"] for m in json.loads(HALL.read_text())["members"]}
    models = {path.stem for path in MODELS.glob("*.json")}
    # Folders count too: a run that crashed before writing its record still holds its name.
    folders = {name for path in RUNS.glob("*") if path.is_dir() and (name := name_from_folder(path.name))}
    return hall | models | folders | {run["candidate"] for run in runs}


def run_step(record: dict, folder: Path, name: str, command: list[str], ok_codes=(0,)) -> int:
    """Runs one step from the repository root, keeps its output in <folder>/<name>.log and records it."""
    start = time.time()
    with open(folder / f"{name}.log", "w") as out:
        code = subprocess.run(command, cwd=REPO, stdout=out, stderr=subprocess.STDOUT).returncode
    shown = " ".join(str(Path(part).relative_to(REPO)) if Path(part).is_absolute() and Path(part).is_relative_to(REPO) else part
                     for part in command)
    record["steps"].append({"name": name, "command": shown, "seconds": round(time.time() - start),
                            "result": "ok" if code in ok_codes else f"exit code {code}", "exitCode": code})
    return code


def promoted_in_hall(candidate: str) -> bool:
    return json.loads(HALL.read_text())["members"][-1]["name"] == candidate


def gate_outcome(code: int, gate_file: Path, candidate: str, promote: bool) -> tuple[dict | None, dict]:
    """The gate's record and the decision, or an error. The gate exits with 1 both when a model fails (with
    --promote) and when it crashes, so 1 counts as a decision only if it wrote a record that failed a rule; a
    promotion counts only if the candidate really joined the hall of fame."""
    if not gate_file.exists() or code not in (0, 1):
        return None, {"promoted": False, "outcome": "stopped by an error", "reasons": ["the gate wrote no record; see gate.log"]}
    gate = json.loads(gate_file.read_text())
    result = decision(gate, promote)
    if code == 1 and (not promote or gate["passed"]):
        return gate, {"promoted": False, "outcome": "stopped by an error", "reasons": ["the gate measured the model but then failed; see gate.log"]}
    if result["promoted"] and not promoted_in_hall(candidate):
        return gate, {"promoted": False, "outcome": "stopped by an error", "reasons": ["the gate passed but the model is not in the hall of fame; see gate.log"]}
    return gate, result


# The self-critique's deal ranges (scripts/critique-data.ts): the champion's mistakes to train on come from the
# first, and both models are compared on the second, which no model trained on.
CRITIQUE_DATA_SEED = 180_000_000
CRITIQUE_CHECK_SEED = 185_000_000


def last_json_line(path: Path) -> dict | None:
    """The JSON summary npm run critique:data prints last, or None when there is none to read."""
    for line in reversed(path.read_text().splitlines()):
        if line.startswith("{"):
            try:
                return json.loads(line)
            except json.JSONDecodeError:
                return None
    return None


def cycle(args, league_args: list[str], dirty: bool) -> dict:
    runs = earlier_runs()
    champion = json.loads(HALL.read_text())["members"][-1]["name"]
    candidate = next_name(taken_names(runs))
    seed = args.seed if args.seed is not None else default_seed(runs, champion)
    started = datetime.now(timezone.utc)
    run_id = f"{started.strftime('%Y-%m-%d')}-{candidate}"
    folder = RUNS / run_id
    folder.mkdir(parents=True, exist_ok=False)
    model = MODELS / f"{candidate}.json"
    gate_file = MODELS / f"{candidate}.gate.json"
    settings = {"cycles": args.cycles, "seed": seed, "promote": not args.no_promote,
                "critiqueDeals": None if args.no_critique else args.critique_deals,
                "trainOnCritique": args.train_on_critique,
                "critiqueSeeds": None if args.no_critique else {"trainOn": CRITIQUE_DATA_SEED if args.train_on_critique else None,
                                                                 "compareOn": CRITIQUE_CHECK_SEED},
                "leagueOptions": " ".join(league_args) or "(the defaults)"}
    record = {
        "id": run_id, "started": started.strftime("%Y-%m-%dT%H:%M:%SZ"), "commit": git("rev-parse", "--short", "HEAD"),
        "dirty": dirty, "champion": champion, "candidate": candidate, "seed": seed,
        "settings": settings, "settingsJson": json.dumps(settings, indent=2), "steps": [], "gate": None,
        "decision": {"promoted": False, "outcome": "stopped by an error", "reasons": []}, "critique": {},
    }
    critique_file = folder / "critique.jsonl"
    print(f"[{run_id}] champion {champion}; training {candidate} with seed {seed}", flush=True)

    python = sys.executable
    try:
        critique = lambda path, seed, *out: ["npm", "run", "-s", "critique:data", "--", "--model", str(path.relative_to(REPO)),
                                             "--deals", str(args.critique_deals), "--seed", str(seed), *out]
        steps = []
        if args.train_on_critique:
            steps.append(("critique", critique(MODELS / f"{champion}.json", CRITIQUE_DATA_SEED, "--out", str(critique_file))))
        if not args.no_critique:
            steps.append(("critique-champion-check", critique(MODELS / f"{champion}.json", CRITIQUE_CHECK_SEED)))
        steps += [
            ("train", [python, str(ROOT / "train_league.py"), "--out", str(model), "--seed", str(seed), *league_args,
                       *(["--critique", str(critique_file)] if args.train_on_critique else [])]),
            ("parity", [python, str(ROOT / "add_parity_samples.py"), str(model)]),
            ("gate", ["npm", "run", "network:gate", "--", str(model.relative_to(REPO)), *([] if args.no_promote else ["--promote"])]),
        ]
        if not args.no_critique:
            steps.append(("critique-candidate-check", critique(model, CRITIQUE_CHECK_SEED)))
        for name, command in steps:
            code = run_step(record, folder, name, command, (0, 1) if name == "gate" else (0,))
            print(f"[{run_id}] {name}: {record['steps'][-1]['result']} ({record['steps'][-1]['seconds']} s)", flush=True)
            if name == "gate":
                record["gate"], record["decision"] = gate_outcome(code, gate_file, candidate, promote=not args.no_promote)
                if record["decision"]["outcome"] == "stopped by an error":
                    break
            elif name == "critique" and code == 0:
                record["critique"]["trainedOn"] = last_json_line(folder / f"{name}.log")
            elif name.endswith("-check"):
                role = "champion" if name == "critique-champion-check" else "candidate"
                summary = last_json_line(folder / f"{name}.log") if code == 0 else None
                record["critique"][role] = summary
                if summary is None:
                    record["critique"][f"{role}Error"] = f"the {role}'s critique gave no result; see {name}.log"
            if code != 0 and name not in ("gate", "critique-champion-check", "critique-candidate-check"):
                record["decision"]["reasons"] = [f"the {name} step failed; see {name}.log"]
                break
    except BaseException as error:  # noqa: BLE001 - the record is written below whatever stopped the run
        record["decision"] = {"promoted": False, "outcome": "stopped by an error", "reasons": [f"{type(error).__name__}: {error}"]}
        raise
    finally:
        if not record["decision"]["promoted"]:
            # Only shipped models stay in ml/models; everything else is kept with its run.
            for path in (model, gate_file):
                if path.exists():
                    shutil.move(str(path), str(folder / path.name))
        (folder / "run.json").write_text(json.dumps({k: v for k, v in record.items() if k != "settingsJson"}, indent=2) + "\n")
        (folder / "log.md").write_text(render_log(record))
    print(f"[{run_id}] {record['decision']['outcome']}" +
          "".join(f"\n  failed: {reason}" for reason in record["decision"]["reasons"]) +
          f"\n  log: {(folder / 'log.md').relative_to(REPO)}", flush=True)
    return record


def main():
    argv = sys.argv[1:]
    league_args = argv[argv.index("--") + 1:] if "--" in argv else []
    own = argv[:argv.index("--")] if "--" in argv else argv
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--cycles", type=int, default=1, help="how many train-measure-decide cycles to run")
    parser.add_argument("--seed", type=int, default=None,
                        help="league training seed; by default a fresh one for each run from the same champion")
    parser.add_argument("--no-promote", action="store_true", help="measure and log, but never ship")
    parser.add_argument("--no-critique", action="store_true", help="skip the self-critique comparison entirely")
    parser.add_argument("--train-on-critique", action="store_true",
                        help="also train on the champion's flagged mistakes (roadmap 4.5); off by default, see the docstring")
    parser.add_argument("--critique-deals", type=int, default=1000, help="deals per critique opponent")
    args = parser.parse_args(own)
    # The loop sets these itself and records them; a second value after -- would silently win in train_league.
    for option in ("--seed", "--out", "--start", "--critique"):
        if any(arg == option or arg.startswith(option + "=") for arg in league_args):
            raise SystemExit(f"{option} cannot be passed to league training here: the loop sets and records it")
    if args.cycles < 1:
        raise SystemExit("--cycles must be at least 1")
    if args.critique_deals < 1:
        raise SystemExit("--critique-deals must be at least 1")
    if args.no_critique and args.train_on_critique:
        raise SystemExit("--no-critique and --train-on-critique cannot be used together")
    if args.seed is not None and args.cycles > 1:
        raise SystemExit("--seed fixes one run; leave it out with --cycles above 1 so each cycle gets a fresh seed")
    # Read once: later cycles see the files earlier cycles wrote, which are not changes to the code.
    dirty = bool(git("status", "--porcelain"))
    for _ in range(args.cycles):
        record = cycle(args, league_args, dirty)
        if record["decision"]["outcome"] == "stopped by an error":
            raise SystemExit(1)


if __name__ == "__main__":
    main()
