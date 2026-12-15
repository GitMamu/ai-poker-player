"""Draws every analysis chart in ml/analysis/charts as SVG from the runs' recorded results (no packages needed).

Run from the repository root: python3 ml/analysis/charts.py
"""

import json
from html import escape
from pathlib import Path

HERE = Path(__file__).parent
RUN = HERE.parent / "runs" / "2026-12-14-llm-loop"
MODELS = HERE.parent / "models"
DATA = json.loads((RUN / "results.json").read_text())
CURVE = json.loads((RUN / "curve.json").read_text())
OUT = HERE / "charts"

STYLE = """<style>
.bg{fill:#ffffff}.ink{fill:#191919}.sub{fill:#666666}.grid{stroke:#e7e7e7}.axis{stroke:#c2c2c2}
.s1{fill:#257de0;stroke:#257de0}.s2{fill:#f47230;stroke:#f47230}.ring{stroke:#ffffff}
@media (prefers-color-scheme: dark){.bg{fill:#191919}.ink{fill:#efefef}.sub{fill:#9c9c9c}
.grid{stroke:#303030}.axis{stroke:#474747}.s1{fill:#338ced;stroke:#338ced}.s2{fill:#e76624;stroke:#e76624}
.ring{stroke:#191919}}
text{font-family:-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
</style>"""


def svg(width, height, body, title):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
            f'viewBox="0 0 {width} {height}" role="img" aria-label="{escape(title)}">{STYLE}'
            f'<rect class="bg" width="{width}" height="{height}" rx="8"/>{body}</svg>\n')


def text(x, y, s, cls="ink", size=13, anchor="start", weight=400):
    return (f'<text x="{x:.1f}" y="{y:.1f}" class="{cls}" font-size="{size}" '
            f'text-anchor="{anchor}" font-weight="{weight}">{escape(s)}</text>')


def header(title, subtitle):
    return text(24, 34, title, size=17, weight=600) + text(24, 56, subtitle, "sub", 13)


def ranges_chart(name, title, subtitle, rows, lo, hi, step, axis_label, legend):
    """Dots with ranges around zero, one row each: (label, [mean, low, high], series, note)."""
    width, left, right, top, row_h = 820, 250, 110, 104, 30
    height = top + row_h * len(rows) + 64
    x = lambda v: left + (v - lo) / (hi - lo) * (width - left - right)
    body = header(title, subtitle)
    # legend
    lx = 24
    for cls, label in legend:
        body += f'<circle cx="{lx + 6}" cy="78" r="5" class="{cls} ring" stroke-width="2"/>'
        body += text(lx + 16, 82, label, "sub", 12)
        lx += 30 + 7 * len(label)
    for i in range(round((hi - lo) / step) + 1):
        v = round(lo + i * step, 6)
        cls = "axis" if v == 0 else "grid"
        body += f'<line x1="{x(v):.1f}" x2="{x(v):.1f}" y1="{top - 10}" y2="{top + row_h * len(rows)}" class="{cls}" stroke-width="1"/>'
        body += text(x(v), top + row_h * len(rows) + 18, f"{v:+.2f}" if v else "0", "sub", 12, "middle")
    body += text((left + width - right) / 2, top + row_h * len(rows) + 42, axis_label, "sub", 12, "middle")
    for i, (label, (mean, low, high), cls, note) in enumerate(rows):
        y = top + i * row_h + row_h / 2
        tip = f"{label}: {mean:+.3f} ({low:+.3f} to {high:+.3f}){' · ' + note if note else ''}"
        body += f'<g><title>{escape(tip)}</title>'
        body += f'<rect x="0" y="{y - row_h / 2:.1f}" width="{width}" height="{row_h}" fill="transparent"/>'
        body += text(left - 14, y + 4, label, "ink", 13, "end")
        body += f'<line x1="{x(max(low, lo)):.1f}" x2="{x(min(high, hi)):.1f}" y1="{y:.1f}" y2="{y:.1f}" class="{cls}" stroke-width="2" stroke-linecap="round"/>'
        body += f'<circle cx="{x(mean):.1f}" cy="{y:.1f}" r="5" class="{cls} ring" stroke-width="2"/>'
        if note:
            body += text(x(min(high, hi)) + 10, y + 4, note, "sub", 12)
        body += "</g>"
    (OUT / name).write_text(svg(width, height, body, title))


def bars_chart(name, title, subtitle, rows, top_value, fmt, axis_label, ticks):
    """Horizontal bars from zero: (label, value, series, tooltip)."""
    width, left, right, top, row_h, bar = 820, 250, 90, 84, 30, 16
    height = top + row_h * len(rows) + 60
    x = lambda v: left + v / top_value * (width - left - right)
    body = header(title, subtitle)
    for t in ticks:
        cls = "axis" if t == 0 else "grid"
        body += f'<line x1="{x(t):.1f}" x2="{x(t):.1f}" y1="{top - 6}" y2="{top + row_h * len(rows)}" class="{cls}" stroke-width="1"/>'
        body += text(x(t), top + row_h * len(rows) + 18, fmt(t), "sub", 12, "middle")
    body += text((left + width - right) / 2, top + row_h * len(rows) + 40, axis_label, "sub", 12, "middle")
    for i, (label, value, cls, tip) in enumerate(rows):
        y = top + i * row_h + (row_h - bar) / 2
        w = max(x(value) - left, 1)
        body += f'<g><title>{escape(tip)}</title>'
        body += f'<rect x="0" y="{y - (row_h - bar) / 2:.1f}" width="{width}" height="{row_h}" fill="transparent"/>'
        body += text(left - 14, y + bar / 2 + 4, label, "ink", 13, "end")
        # rounded data end, square at the baseline
        body += (f'<path d="M{left},{y:.1f} h{w - 4:.1f} a4,4 0 0 1 4,4 v{bar - 8} a4,4 0 0 1 -4,4 '
                 f'h{-(w - 4):.1f} z" class="{cls}"/>')
        body += text(left + w + 8, y + bar / 2 + 4, fmt(value), "ink", 12)
        body += "</g>"
    (OUT / name).write_text(svg(width, height, body, title))


def line_chart(name, title, subtitle, series, xs, ylo, yhi, yticks, yfmt, y_label, x_label, reference=None):
    """Lines over the number of training examples (log scale, 0 drawn at the left edge).
    series: (label, cls, [(x, y, low, high)]); reference: (label, y) drawn dashed."""
    import math
    width, height, left, right, top, bottom = 820, 470, 84, 150, 84, 70
    plot_w, plot_h = width - left - right, height - top - bottom
    positive = [x for x in xs if x > 0]
    lo_log, hi_log = math.log10(min(positive)), math.log10(max(positive))
    gap = 56

    def x(v):
        if v <= 0:
            return left
        return left + gap + (math.log10(v) - lo_log) / (hi_log - lo_log) * (plot_w - gap)

    y = lambda v: top + (yhi - v) / (yhi - ylo) * plot_h
    body = header(title, subtitle)
    for t in yticks:
        body += f'<line x1="{left}" x2="{left + plot_w}" y1="{y(t):.1f}" y2="{y(t):.1f}" class="{'axis' if t == ylo or t == 0 else 'grid'}" stroke-width="1"/>'
        body += text(left - 10, y(t) + 4, yfmt(t), "sub", 12, "end")
    for v in xs:
        body += text(x(v), top + plot_h + 20, f"{v:,}", "sub", 12, "middle")
    body += text(left + plot_w / 2, top + plot_h + 46, x_label, "sub", 12, "middle")
    body += f'<text x="20" y="{top + plot_h / 2:.1f}" class="sub" font-size="12" text-anchor="middle" transform="rotate(-90 20 {top + plot_h / 2:.1f})">{escape(y_label)}</text>'
    if reference:
        label, value = reference
        body += f'<line x1="{left}" x2="{left + plot_w}" y1="{y(value):.1f}" y2="{y(value):.1f}" class="s2" stroke-width="2" stroke-dasharray="6 5"/>'
        body += text(left + plot_w + 8, y(value) + 4, label, "ink", 12)
    for label, cls, points in series:
        points = sorted(points)
        if all(p[2] is not None for p in points):
            band = [(x(p[0]), y(p[3])) for p in points] + [(x(p[0]), y(p[2])) for p in reversed(points)]
            body += '<path d="M' + " L".join(f"{a:.1f},{b:.1f}" for a, b in band) + f' Z" class="{cls}" style="fill-opacity:0.15;stroke:none"/>'
        body += '<path d="M' + " L".join(f"{x(p[0]):.1f},{y(p[1]):.1f}" for p in points) + f'" class="{cls}" style="fill:none" stroke-width="2"/>'
        for px, py, plo, phi in points:
            tip = f"{label}, {px:,} examples: {yfmt(py)}" + (f" (range {yfmt(plo)} to {yfmt(phi)})" if plo is not None else "")
            body += f'<g><title>{escape(tip)}</title><circle cx="{x(px):.1f}" cy="{y(py):.1f}" r="10" fill="transparent"/>'
            body += f'<circle cx="{x(px):.1f}" cy="{y(py):.1f}" r="4.5" class="{cls} ring" stroke-width="2"/></g>'
        last = points[-1]
        body += text(x(last[0]) + 10, y(last[1]) + 18, label, "ink", 12)
    (OUT / name).write_text(svg(width, height, body, title))


def main():
    OUT.mkdir(exist_ok=True)
    runs, confirm, precision = DATA["runs"], DATA["confirm"], DATA["precision"]

    # 1. Every candidate's pooled gain, then the confirmation on fresh deals.
    rows = []
    for run in runs:
        for c in run["cycles"]:
            note = "promoted" if c["promoted"] else ""
            rows.append((f"{run['name']}, cycle {c['cycle']}", c["pooled"], "s1", note))
    rows.append(("loop-02 on 1,200 fresh deals", confirm["pooled"], "s2", "not confirmed"))
    ranges_chart(
        "pooled-gain.svg", "Every candidate against its champion",
        "Pooled gain (head-to-head and against three references), 90% range; a candidate needs the whole range above 0",
        rows, -0.6, 0.2, 0.1, "chips per hand, candidate minus champion",
        [("s1", "400 deals, in the loop"), ("s2", "1,200 fresh deals, confirmation")])

    # 2. The confirmation, opponent by opponent.
    names = {"league-v2": "against league-v2", "champion": "against the Champion bot",
             "probability": "against the Calculator"}
    rows = [("head-to-head vs v2", confirm["h2h"], "s2", "")]
    rows += [(names[k], v, "s2", "") for k, v in confirm["refs"].items()]
    rows.append(("pooled (90%)", confirm["pooled"], "s2", "range includes 0"))
    ranges_chart(
        "confirmation.svg", "lfm3-loop-02 minus v2 on 1,200 fresh deals",
        "Mean and 95% range (pooled: 90%); slightly ahead everywhere, clearly ahead nowhere",
        rows, -0.25, 0.25, 0.05, "chips per hand",
        [("s2", "lfm3-loop-02 minus v2")])

    # 3. How many of the champion's moves the labels changed.
    rows = []
    for run in runs:
        for c in run["cycles"]:
            share = c["label"]["changed"] / c["label"]["decisions"]
            rows.append((f"{run['name']}, cycle {c['cycle']}", share * 100, "s1",
                         f"{c['label']['changed']:,} of {c['label']['decisions']:,} decisions changed"))
    bars_chart(
        "labels-changed.svg", "Moves the labels changed, per cycle",
        "Run 1 changed many moves from league-v2's view alone; requiring every view to agree cut that to about 2%",
        rows, 20, lambda v: f"{v:.0f}%" if v == int(v) else f"{v:.1f}%", "share of the champion's decisions",
        [0, 5, 10, 15, 20])

    # 4. GRPO: reward at the first and last step.
    rows = []
    for run in runs:
        for c in run["cycles"]:
            if c.get("grpo"):
                first, last = c["grpo"]
                rows.append((f"{run['name']}, first steps", first, "s1", f"{run['name']}: reward {first:.3f} at the start"))
                rows.append((f"{run['name']}, last steps", last, "s2", f"{run['name']}: reward {last:.3f} at the end"))
    bars_chart(
        "grpo-reward.svg", "GRPO: the reward fell in both runs",
        "Mean reward at the first and the last steps; it should rise, so reward training was turned off",
        rows, 0.16, lambda v: f"{v:.2f}", "mean reward (higher is better)", [0, 0.04, 0.08, 0.12, 0.16])

    # 5. 4 bits against 16 bits on the same positions.
    changes = precision["all"]["changes16to4"]
    total, same = precision["all"]["positions"], precision["all"]["sameMove"]
    rows = [(k.replace("->", "to"), v, "s1", f"{v} positions: 16 bits {k.split(' -> ')[0]}, 4 bits {k.split(' -> ')[1]}")
            for k, v in sorted(changes.items(), key=lambda kv: -kv[1])]
    bars_chart(
        "precision.svg", f"4 bits and 16 bits pick the same move {same / total:.1%} of the time",
        f"The {total - same} of {total:,} gate positions where they differ, by change (16 bits to 4 bits); both 100% legal",
        rows, 30, lambda v: f"{v:.0f}", "positions", [0, 10, 20, 30])

    # 6. Learning curve: strength against the number of training examples, from the untrained base model.
    points = CURVE["points"]
    xs = [p["examples"] for p in points]
    line_chart(
        "learning-curve-chips.svg", "More teacher examples, more strength, up to the teacher",
        f"Chips per hand against league-v2, the Champion bot and the Calculator (average, 95% range), {CURVE['deals']} fresh deals",
        [("trained model", "s1", [(p["examples"], *p["bots"]["average"]) for p in points])],
        xs, -2.5, 1.0, [-2.5, -2.0, -1.5, -1.0, -0.5, 0, 0.5, 1.0], lambda v: f"{v:+.1f}" if v else "0",
        "chips per hand", "training examples (moves of the teacher), log scale",
        reference=(f"teacher {CURVE['teacher']['average'][0]:+.2f}", CURVE["teacher"]["average"][0]))
    line_chart(
        "learning-curve-moves.svg", "Same move as the teacher: a jump, then a slow climb",
        "Share of 600 held-out positions where the model picks the teacher's move; every answer was legal",
        [("same move", "s1", [(p["examples"], 100 * p["heldout"]["sameMove"] / p["heldout"]["positions"], None, None) for p in points])],
        xs, 0, 100, [0, 20, 40, 60, 80, 100], lambda v: f"{v:.0f}%",
        "same move as the teacher", "training examples (moves of the teacher), log scale")

    # 7. Self-play: more of the loop's own labels on top of v2 did not make it clearly better.
    series = []
    for run, cls in (("Run 3", "s1"), ("Run 4", "s2")):
        cycles = [c for r in runs if r["name"] == run for c in r["cycles"] if c["cycle"] < 3]
        series.append((run, cls, [(c["trainedLabels"], *c["pooled"]) for c in cycles]))
    line_chart(
        "self-play-data.svg", "More self-play data on top of v2: no clear gain",
        "Pooled gain over v2 (90% range) against the self-play labels a candidate trained on; 0 is v2's level",
        series, [9495, 19093, 28497], -0.2, 0.2, [-0.2, -0.1, 0, 0.1, 0.2], lambda v: f"{v:+.2f}" if v else "0",
        "chips per hand over v2", "self-play labels trained on, log scale")

    # 8. The game's networks (Phases 3 and 4): every candidate against the champion of its day, heads-up.
    gates = [("imitation-v1", MODELS / "imitation-v1.gate.json"), ("selfplay-v1", MODELS / "selfplay-v1.gate.json"),
             ("evolved-v1", MODELS / "evolved-v1.gate.json"), ("league-v1", MODELS / "league-v1.gate.json"),
             ("league-v2", MODELS / "league-v2.gate.json"),
             ("auto-v1", HERE.parent / "runs" / "2026-12-12-auto-v1" / "auto-v1.gate.json"),
             ("auto-v2", HERE.parent / "runs" / "2026-12-12-auto-v2" / "auto-v2.gate.json")]
    rows = []
    for name, path in gates:
        gate = json.loads(path.read_text())
        low, high = gate["vsChampion"]["2"]
        rows.append((f"{name} vs {gate['champion']}", [(low + high) / 2, low, high], "s1" if gate["passed"] else "s2",
                     "promoted" if gate["passed"] else "not promoted"))
    ranges_chart(
        "networks.svg", "The game's networks: each candidate against the champion of its day",
        "Heads-up chips per hand, 95% range, 2,000 deals each; promoted only if it passed every gate rule",
        rows, -0.8, 0.5, 0.1, "chips per hand, candidate minus champion",
        [("s1", "promoted"), ("s2", "not promoted")])


if __name__ == "__main__":
    main()
