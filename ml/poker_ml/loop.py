"""The bookkeeping of the autonomous training loop (roadmap 4.4), kept apart from PyTorch so it can be tested.

One cycle: train a candidate with league training, add its reference scores, measure it with the promotion gate
in the TypeScript engine (so the gate measures exactly the file that would ship), and promote it only if it
passes. Every run gets a folder in ml/runs with a machine-readable record and a log a person can read.
"""

from __future__ import annotations

import re

NAME_PREFIX = "auto-v"


def next_name(taken: set[str]) -> str:
    """The next free candidate name: auto-v1, auto-v2, ... after the highest one already used anywhere."""
    numbers = [int(m.group(1)) for name in taken if (m := re.fullmatch(rf"{NAME_PREFIX}(\d+)", name))]
    return f"{NAME_PREFIX}{max(numbers, default=0) + 1}"


def default_seed(runs: list[dict], champion: str) -> int:
    """A seed not yet used from this champion: one above the highest used so far, 1 for the first run. Training is
    repeatable, so running a used seed from the same champion again would only repeat the same result."""
    return 1 + max((run["seed"] for run in runs if run.get("champion") == champion and "seed" in run), default=0)


def name_from_folder(folder: str) -> str | None:
    """The candidate name in a run folder's name, <YYYY-MM-DD>-<candidate>, or None for another folder."""
    match = re.fullmatch(r"\d{4}-\d{2}-\d{2}-(.+)", folder)
    return match.group(1) if match else None


def decision(gate: dict, promote: bool) -> dict:
    """What the loop decided, and why, from the gate's record."""
    failed = [check["rule"] for check in gate["checks"] if not check["passed"]]
    if failed:
        return {"promoted": False, "outcome": "not promoted", "reasons": failed}
    if not promote:
        return {"promoted": False, "outcome": "passed, not promoted (--no-promote)", "reasons": []}
    return {"promoted": True, "outcome": "promoted", "reasons": []}


def _range(values) -> str:
    low, high = values
    return f"{low:+.2f} to {high:+.2f}"


def render_log(record: dict) -> str:
    """The run as Markdown: what ran, the gate's numbers and the decision, with the reasons."""
    gate = record.get("gate")
    lines = [
        f"# Training loop run {record['id']}",
        "",
        f"- **Started:** {record['started']} (commit `{record['commit']}`{', with uncommitted changes' if record['dirty'] else ''})",
        f"- **Champion at the start:** {record['champion']}",
        f"- **Candidate:** {record['candidate']}, league training with seed {record['seed']}",
        f"- **Decision:** {record['decision']['outcome']}",
    ]
    for reason in record["decision"]["reasons"]:
        lines.append(f"  - failed: {reason}")
    lines += ["", "## Steps", "", "| Step | Command | Seconds | Result |", "|---|---|---|---|"]
    for step in record["steps"]:
        lines.append(f"| {step['name']} | `{step['command']}` | {step['seconds']} | {step['result']} |")
    if gate:
        lines += ["", f"## Gate ({gate['deals']} deals from seed {gate['seed']}, chips per hand, 95% range)", "",
                  "| Against | Heads-up | 3 seats | 6 seats |", "|---|---|---|---|"]
        vc, vr = gate["vsChampion"], gate["vsRuleBased"]
        lines.append(f"| {gate['champion']} (champion) | {_range(vc['2'])} | {_range(vc['3'])} | {_range(vc['6'])} |")
        lines.append(f"| rule-based Champion | {_range(vr['2'])} | {_range(vr['3'])} | {_range(vr['6'])} |")
        for member, values in gate.get("vsHall", {}).items():
            lines.append(f"| {member} (hall of fame) | {_range(values)} | | |")
    critique = record.get("critique") or {}
    if critique.get("champion") or critique.get("candidate"):
        lines += ["", "## Self-critique on fresh deals (mistakes the coach's rules flag, heads-up against the Thinker and the rule-based Champion)", "",
                  "| Model | Decisions | Mistakes per 100 decisions | Chips lost per 100 decisions |", "|---|---|---|---|"]
        for role in ("champion", "candidate"):
            if critique.get(role):
                c = critique[role]
                lines.append(f"| {c['model']} ({role}) | {c['decisions']} | {c['mistakesPer100']:.2f} | {c['chipsLostPer100']:.2f} |")
    for role in ("champion", "candidate"):
        if critique.get(f"{role}Error"):
            lines.append(f"\n{critique[role + 'Error']}")
    trained = next((s for s in record["steps"] if s["name"] == "train"), None)
    if critique.get("trainedOn") and trained and trained["result"] == "ok":
        lines += ["", f"The candidate also learned the better move in {critique['trainedOn']['mistakes']} mistakes the "
                      "champion made on other deals."]
    lines += ["", "## Settings", "", "```json", record["settingsJson"], "```", ""]
    return "\n".join(lines)
