# Analysis of this run

The charts and their explanations moved to [`ml/analysis/`](../../analysis/README.md), where all analyses of the
project are kept together:

- [Self-play loop: results and why](../../analysis/llm-self-play-loop.md)
- [Learning curve: strength against training data](../../analysis/llm-learning-curve.md)

This folder keeps the run's own records: [log.md](log.md) (every step, failures included),
[results.json](results.json) and [curve.json](curve.json).

The raw records of every run (hands, labels, arena results, logs) are in the private Hugging Face dataset
`HugMamu/ai-poker-player-loop-records`.
