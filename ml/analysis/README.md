# Analysis

Every analysis of the project's AI in one place: what was measured, the charts, and **why** each result came
out as it did. The runs themselves keep their own records in [`ml/runs/`](../runs) (logs, settings, raw
results); the pages here read those records and never replace them.

| Page | Question it answers | Data it reads |
|---|---|---|
| [networks.md](networks.md) | How did the game's networks get stronger, and why were some candidates rejected? | `ml/models/*.gate.json`, `ml/runs/2026-12-12-auto-v*/` |
| [llm-learning-curve.md](llm-learning-curve.md) | How does the language model's strength grow with training data, and where does it stop? | `ml/runs/2026-12-14-llm-loop/curve.json` |
| [llm-self-play-loop.md](llm-self-play-loop.md) | Did self-play make the language model stronger? GRPO? What does 4-bit cost? | `ml/runs/2026-12-14-llm-loop/results.json` |

The language model's v1 and v2 training records (before and after, gate results) are in
[`ml/runs/2026-12-14-llm-v1`](../runs/2026-12-14-llm-v1/run.json) and
[`ml/runs/2026-12-14-llm-v2`](../runs/2026-12-14-llm-v2/run.json).

## Charts

All charts in [`charts/`](charts) are drawn by one script from the recorded results, with no packages needed:

```bash
python3 ml/analysis/charts.py
```

Each chart is an SVG that follows the reader's light or dark theme, has a tooltip on every mark when opened on its
own, and has its numbers in a table on its page. Ranges are 95% unless a chart says 90%.

## Rules for a new analysis

1. The data comes from a recorded run (`ml/runs/<date>-<name>/`), never typed in by hand.
2. Add the chart to `charts.py`, so it can be drawn again from the data.
3. Show the numbers in a table beside the chart, and say why the result came out as it did, including when
   a result was bad. Mark guesses as guesses ("most likely").
4. Add a row to the table above.
