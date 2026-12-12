# Training loop run 2026-12-12-auto-v1

- **Started:** 2026-12-12T15:50:24Z (commit `775b5f4`, with uncommitted changes)
- **Champion at the start:** league-v2
- **Candidate:** auto-v1, league training with seed 1
- **Decision:** not promoted
  - failed: beats the current champion heads-up (95% range above zero)
  - failed: beats thinker (Master) heads-up, so Grandmaster stays above Master (95% range above zero)

## Steps

| Step | Command | Seconds | Result |
|---|---|---|---|
| train | `ml/.venv/bin/python ml/train_league.py --out ml/models/auto-v1.json --seed 1` | 258 | ok |
| parity | `ml/.venv/bin/python ml/add_parity_samples.py ml/models/auto-v1.json` | 1 | ok |
| gate | `npm run network:gate -- ml/models/auto-v1.json --promote` | 59 | ok |

## Gate (2000 deals from seed 84177500, chips per hand, 95% range)

| Against | Heads-up | 3 seats | 6 seats |
|---|---|---|---|
| league-v2 (champion) | -0.12 to +0.09 | -0.12 to +0.06 | -0.07 to +0.06 |
| rule-based Champion | +0.33 to +0.62 | +0.73 to +1.15 | +0.80 to +1.35 |
| thinker (hall of fame) | -0.03 to +0.28 | | |
| selfplay-v1 (hall of fame) | +0.04 to +0.30 | | |
| evolved-v1 (hall of fame) | -0.05 to +0.21 | | |

## Settings

```json
{
  "cycles": 1,
  "seed": 1,
  "promote": true,
  "leagueOptions": "(the defaults)"
}
```
