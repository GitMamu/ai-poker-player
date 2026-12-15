"""Draws the loop's analysis charts as SVG from results.json (no packages needed).

Run from the repository root: python3 ml/runs/2026-12-14-llm-loop/charts.py
"""

import json
from html import escape
from pathlib import Path

HERE = Path(__file__).parent
DATA = json.loads((HERE / "results.json").read_text())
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


if __name__ == "__main__":
    main()
