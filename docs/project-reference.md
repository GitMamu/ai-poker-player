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

## Saved hands and stats

Every hand you finish against the computer is saved in this browser (`localStorage`, key
`ai-poker-hands`) as its event log, together with the opponent. Nothing is sent anywhere. The
format is versioned (`ARCHIVE_VERSION` in `handArchive.ts`); data in another version is ignored
rather than misread. At most 100 hands are kept, oldest dropped first, and the same hand is never
saved twice. Only a hand played from its first move against one computer opponent is saved:
pass-and-play hands, hands loaded from text, and hands where you switched the opponent or turned the
computer off partway are not. Saving merges with what is already stored, so a second open tab does
not wipe the first tab's hands. If a future version changes the format, the old data is copied to
`ai-poker-hands.backup` before it is replaced. If the browser blocks storage, the Stats tab says so
and the hands last only until the page is closed. **Clear saved hands** in the Stats tab asks
before deleting, and also removes that backup.

Stats are counted from the saved logs by `stats.ts`, always for seat 0 (you). Chips won are what
you were paid minus what you put in. "Plays before the flop" is the share of hands where you
called or raised before the flop (a big-blind check does not count); "Folds when facing a bet" is
folds divided by the decisions where a call cost chips; "Raises per call" is raises divided by
calls. Hands that cannot be replayed are left out and counted as unreadable.

## Coach

The coach judges each of your decisions from two numbers: your chance to win from your own cards
against random hidden hands (the same Monte Carlo as the Joker helper, 3,000 seeded deals), and the
pot odds a call needs (`call / (pot + call)`). It is an estimate, not a solver: real opponents do not
hold random cards, and bets still to come are ignored, so it only calls a decision a mistake when the
numbers are clearly against it. The rules are in `coach.ts`:

- A call is judged only when equity and pot odds differ by more than 5 percentage points; closer
  than that is "close". A call when equity falls short of the pot odds is a mistake, priced as the
  average chips lost: `call - equity x (pot + call)`.
- A fold is blamed later: it is a mistake only when equity beats the pot odds by more than 15
  points (`FOLD_MARGIN`), because someone who bets usually holds better than a random hand, so
  equity against random hands is too high exactly when you face a bet. Between -5 and +15 points
  it is "close"; below -5 it is a good fold. A mistaken fold is priced as `equity x (pot + call) - call`.
- Folding when checking was free is always a mistake (it gives away `equity x pot`).
- A check is never judged. A raise is a bluff when equity is below 80% of your fair share of the pot
  (`1 / players left`); a bluff is not a mistake.

After a hand is saved, its equities are worked out in the background, one hand at a time, newest first,
and stored with the hand (`equities`, one number per decision of yours, four decimals). Hands saved
earlier are filled in the same way. The coach panel (Coach mode, Game tab) and the Stats coach section
read those numbers; hands still waiting are left out and the Stats tab says how many. If no web worker
can answer (missing, blocked, or failing), the same numbers are worked out on the page, one hand per
timer tick; a hand that cannot be worked out is skipped for the visit and never blocks the others. The verdict rules can change without
recomputing anything, because only the raw equities are stored.

## Difficulty levels

The Game tab offers six levels. Each is one built-in bot, ordered by measured strength:

| Level | Bot | Beats the level below by (chips per mirrored deal) |
| --- | --- | --- |
| Beginner | Random | n/a |
| Easy | Careful (conservative) | about 2.6 |
| Medium | Caller (check/call) | about 0.2 |
| Hard | Aggressive | about 0.8 to 1.1 |
| Expert | Calculator (probability-aware) | about 0.7 to 1.0 |
| Champion | Champion (evolved) | about 0.5 to 0.6 |

The figures are heads-up results on 2,000 mirrored deals from two fresh seed ranges, with every
95% range above zero. `apps/web/src/difficulty.test.ts` re-checks the order on every test run.
The Champion is the best bot of a seeded evolution run on the Evolve tab's own settings
(8 generations, 3 survivors, 3 children each, 200 deals per duel, mutation 0.15, seed 21); its
genome is stored in `apps/web/src/bots.ts`; `npm run champion:verify` re-runs that evolution
(about 20 seconds) and checks that the stored genome matches. The levels rank bots against each other in heads-up
play, not against human players, and a lower level can still beat a stronger one in a short session.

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
npm run champion:verify
npm run rl:kuhn -- 1000 42
npm run rl:evaluate -- 1000 1000 42
npm run rl:q-learning -- 1000 1000 42
```

## Fixture regeneration

Hand-evaluation fixtures are cross-checked with pinned PokerKit; settlement
fixtures document the project's payout policy separately. Python and PokerKit
are development-only and are not runtime dependencies. Follow the
[platform-specific fixture setup](setup.md#optional-fixture-regeneration).
