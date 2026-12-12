# Training loop run 2026-12-12-auto-v2

- **Started:** 2026-12-12T16:04:35Z (commit `899d519`)
- **Champion at the start:** league-v2
- **Candidate:** auto-v2, league training with seed 2
- **Decision:** not promoted
  - failed: beats the current champion heads-up (95% range above zero)
  - failed: beats thinker (Master) heads-up, so Grandmaster stays above Master (95% range above zero)

## Steps

| Step | Command | Seconds | Result |
|---|---|---|---|
| critique | `npm run -s critique:data -- --model ml/models/league-v2.json --deals 1000 --seed 180000000 --out ml/runs/2026-12-12-auto-v2/critique.jsonl` | 18 | ok |
| critique-champion-check | `npm run -s critique:data -- --model ml/models/league-v2.json --deals 1000 --seed 185000000` | 18 | ok |
| train | `ml/.venv/bin/python ml/train_league.py --out ml/models/auto-v2.json --seed 2 --critique ml/runs/2026-12-12-auto-v2/critique.jsonl` | 304 | ok |
| parity | `ml/.venv/bin/python ml/add_parity_samples.py ml/models/auto-v2.json` | 1 | ok |
| gate | `npm run network:gate -- ml/models/auto-v2.json --promote` | 60 | ok |
| critique-candidate-check | `npm run -s critique:data -- --model ml/models/auto-v2.json --deals 1000 --seed 185000000` | 21 | ok |

## Gate (2000 deals from seed 85820000, chips per hand, 95% range)

| Against | Heads-up | 3 seats | 6 seats |
|---|---|---|---|
| league-v2 (champion) | -0.42 to -0.13 | -0.16 to +0.06 | -0.10 to +0.04 |
| rule-based Champion | +0.45 to +0.78 | +0.60 to +1.01 | +0.64 to +1.17 |
| thinker (hall of fame) | -0.15 to +0.05 | | |
| selfplay-v1 (hall of fame) | -0.23 to +0.04 | | |
| evolved-v1 (hall of fame) | -0.23 to +0.03 | | |

## Self-critique on fresh deals (mistakes the coach's rules flag, heads-up against the Thinker and the rule-based Champion)

| Model | Decisions | Mistakes per 100 decisions | Chips lost per 100 decisions |
|---|---|---|---|
| league-v2 (champion) | 14545 | 2.63 | 7.96 |
| auto-v2 (candidate) | 17027 | 0.31 | 0.67 |

The candidate also learned the better move in 378 mistakes the champion made on other deals.

## Settings

```json
{
  "cycles": 1,
  "seed": 2,
  "promote": true,
  "critiqueDeals": 1000,
  "critiqueSeeds": {
    "trainOn": 180000000,
    "compareOn": 185000000
  },
  "leagueOptions": "(the defaults)"
}
```
