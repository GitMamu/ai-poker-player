# The game's networks: every candidate and why it was or was not promoted

The bots above the rule-based ones are small neural networks (Phases 3 and 4 of the
[roadmap](../../docs/roadmap.md)). Each candidate had to pass a **gate**: 2,000 duplicate deals measured in the
TypeScript engine with recorded seeds, against the champion of its day, the rule-based Champion and the hall of
fame. The current Grandmaster is **league-v2** (since 2026-12-10).

![Each network candidate against the champion of its day, heads-up, 95% range](charts/networks.svg)

| Candidate | Champion then | Gate seed | Heads-up vs champion (95%) | Heads-up vs rule-based Champion | Result | Record |
|---|---|---|---|---|---|---|
| imitation-v1 | selfplay-v1 | 86,377,500 | -0.75 to -0.52 | +0.51 to +0.87 | not promoted; failed: beats the current champion heads-up (95% range above zero); does not clearly lose to it at 6 seats (top of the range above zero); does not clearly lose to past champion thinker heads-up (top of the range above zero) | [imitation-v1.gate.json](../models/imitation-v1.gate.json) |
| selfplay-v1 | thinker | 86,142,500 | +0.17 to +0.42 | +0.60 to +0.94 | **promoted** | [selfplay-v1.gate.json](../models/selfplay-v1.gate.json) |
| evolved-v1 | selfplay-v1 | 89,817,500 | +0.09 to +0.27 | +0.51 to +0.83 | **promoted** | [evolved-v1.gate.json](../models/evolved-v1.gate.json) |
| league-v1 | evolved-v1 | 87,022,500 | +0.03 to +0.26 | +0.18 to +0.53 | not promoted; failed: beats thinker (Master) heads-up, so Grandmaster stays above Master (95% range above zero) | [league-v1.gate.json](../models/league-v1.gate.json) |
| league-v2 | evolved-v1 | 86,120,000 | +0.04 to +0.27 | +0.49 to +0.78 | **promoted** | [league-v2.gate.json](../models/league-v2.gate.json) |
| auto-v1 | league-v2 | 84,177,500 | -0.12 to +0.09 | +0.33 to +0.62 | not promoted; failed: beats the current champion heads-up (95% range above zero); beats thinker (Master) heads-up, so Grandmaster stays above Master (95% range above zero) | [auto-v1.gate.json](../runs/2026-12-12-auto-v1/auto-v1.gate.json) |
| auto-v2 | league-v2 | 85,820,000 | -0.42 to -0.13 | +0.45 to +0.78 | not promoted; failed: beats the current champion heads-up (95% range above zero); beats thinker (Master) heads-up, so Grandmaster stays above Master (95% range above zero) | [auto-v2.gate.json](../runs/2026-12-12-auto-v2/auto-v2.gate.json) |

## Why

- **imitation-v1 only copied the Thinker**, so it inherited its mistakes and added its own (87% agreement means
  13% different moves, mostly worse ones). It cannot beat the bot it copies; the same reason the language model
  stops at its teacher ([learning curve](llm-learning-curve.md)).
- **selfplay-v1 learned from results, not from a teacher** (PPO against past champions and fixed bots), so it
  could find moves the Thinker never made. That is how it became the first network to beat the Thinker.
- **evolved-v1**: six copies competed and only the best survived each round, which kept improvements that
  helped against the whole field.
- **league-v1 beat evolved-v1 but not the Thinker**, and Grandmaster must stay above Master, so it was not
  shipped. **league-v2** trained against "exploiters" (networks whose only job is to find its weaknesses), which
  closed the holes league-v1 had, and passed every rule.
- **auto-v1 and auto-v2** (the autonomous loop, 4.4, and critique data, 4.5) were measured fairly and lost to
  league-v2: more league training from the same starting point did not find anything better. Record note:
  auto-v1 ran with uncommitted changes in the working tree (stated in its log), so its exact code is not in git.

Gate code: `npm run network:gate`; training scripts and commands: [ml/README.md](../README.md). The runs'
logs: [`ml/runs/2026-12-12-auto-v1`](../runs/2026-12-12-auto-v1/log.md),
[`ml/runs/2026-12-12-auto-v2`](../runs/2026-12-12-auto-v2/log.md).
