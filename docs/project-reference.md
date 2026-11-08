# Project reference

This page records behavior and commands behind the concise [README](../README.md).

## Rules and replay

The educational engine resets stacks to 100 big blinds each hand, uses fixed
blinds and a maximum of three raises per betting round. Chip values and total
table chips must fit JavaScript's safe integer range. All-in players, completed
hands, and completed betting rounds have no legal actions.

Short all-in raises do not individually reopen betting, but cumulative short
raises reopen it for a player who faces at least a full raise since their last
action. A player who checked may raise a short opening all-in. When all remaining
opponents are all-in, the last player may only fold or call an outstanding bet;
once it is matched, the remaining cards are dealt without further betting. Side
pots are awarded only to eligible winners; invalid winner lists are rejected.

New hands award odd chips clockwise beginning with the first eligible tied winner
left of the button. Version 1 replays retain the earlier button-inclusive rule;
version 2 uses the new rule, including when a hand is resumed. Older software
cannot read version 2 streams.

Invalid replay input is retained with an error. Successful import updates the
seed and seat controls, so **Reset hand** starts that configuration again.
Recorded street and settlement events must agree with the reconstructed hand.
Imported hands remain paused when changing the bot setting; choose an available
action or use **Resume live play** to continue. Replay seeds must be safe integers.

## Evaluation limitations

Each mirrored deal is played twice with the agents swapping seats. Matchup wins,
losses, and ties count the combined result of each pair, not individual hands.
Matchup intervals use a normal approximation and require at least two distinct
deals. Tournament standing intervals combine matchup variance in total-chip
units, assuming independent deal outcomes; distinct seeds do not prove
independence. Small samples and selecting parents on the same estimates can make
intervals misleading.

Evolution rejects configurations whose training and held-out deal seed ranges
could overlap, including after 32-bit conversion. Genome parameters and mutation
rates must be finite values between zero and one. The benchmark uses consecutive
32-bit seeds with wraparound; evaluation rejects unsafe ranges and batches
exceeding the seed period.

## Additional commands

```bash
npm run engine:simulate
npm run hand:simulate -- 42
npm run agents:benchmark -- 5000 42
npm run tournament:run -- 10
npm run rl:kuhn -- 1000 42
npm run rl:evaluate -- 1000 1000 42
npm run rl:q-learning -- 1000 1000 42
```

## Fixture regeneration

Hand-evaluation fixtures are cross-checked with pinned PokerKit; settlement
fixtures document the project's payout policy separately. Python and PokerKit
are development-only and are not runtime dependencies.

```bash
python3 -m pip install -r scripts/requirements-fixtures.txt
npm run fixtures:generate
python3 -m unittest discover -s scripts -p 'test_*.py'
```
