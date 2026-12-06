# Observation and action spec (version 1)

This is what the learned bot of Phase 3 sees and what it can do (roadmap 3.1). Two implementations follow it:

- TypeScript: `packages/agents/src/observationSpec.ts` (`encodeObservation`, `legalActionMask`, `actionForIndex`)
- Python: `ml/poker_ml/observation.py` (`encode_observation`, `legal_action_mask`)

(`packages/agents/src/observation.ts` is older and different: `observeHoldem` gives a readable object for
the TypeScript Q-learning experiment, not numbers for a network.)

Both must give **identical** numbers on the shared fixtures in `ml/fixtures/observation-v1.json`. The fixtures
are written by the TypeScript side (`npm run observation:fixtures`). `scripts/observation-fixtures.test.ts`
fails if they no longer match the TypeScript encoder, and `ml/tests/test_observation.py` fails if Python
differs from them (`python -m unittest discover -s ml/tests -t ml`). Both run in CI.

## Rules

- **Only what the player can see.** The encoding reads the player's own hole cards and public information. It
  never reads the deck or another player's hole cards; the fixtures store states with both removed, and a
  test checks that removing them changes nothing.
- **Any table size, one shape.** There are 8 seat slots. Slot 0 is the player, slot 1 the next seat in turn
  order, and so on, so a slot always means the same position relative to the player. Slots past the table
  size are all zero. This is why multi-player evaluation (2.8) came first: the bots' strength changes with
  the number of players, so the network has to see it.
- **Fixed-limit.** The engine is fixed-limit with three raises per street, so a raise has one size and the
  action space needs no amounts. A no-limit game would need a new version of this spec.
- **Chips are scaled** by 100 big blinds (a full starting stack), so they are about 0 to 1.
- **Versioned.** Any change to the layout raises `OBSERVATION_VERSION`, with new fixtures
  (`observation-v2.json`), in both languages together. A trained model records the version it was trained on.

## Observation: 178 numbers

| Offset | Size | Feature |
|---|---|---|
| 0 | 52 | The player's hole cards: 1 at each card's index |
| 52 | 52 | The board: 1 at each card's index |
| 104 | 4 | Street, one-hot: preflop, flop, turn, river |
| 108 | 1 | Pot (scaled) |
| 109 | 1 | Chips to call (scaled): the current bet minus what the player has put in this street, at least 0 |
| 110 | 1 | Pot odds: to call / (pot + to call), or 0 when there is nothing to call |
| 111 | 1 | Raises this street / 3 |
| 112 | 1 | Opponents not folded / 7 |
| 113 | 1 | Seats at the table / 8 |
| 114 | 64 | 8 seat slots of 8 numbers each, below |

**Card index:** `(rank - 2) * 4 + suit`, with ranks 2 to 14 (ace) and suits in the order clubs 0, diamonds 1,
hearts 2, spades 3. So the two of clubs is 0 and the ace of spades 51.

**Each seat slot** (seat = (player + slot) mod seats):

| Index in slot | Feature |
|---|---|
| 0 | Present: 1 for a seat at the table, 0 for an unused slot |
| 1 | Folded |
| 2 | Stack (scaled) |
| 3 | Chips put in this hand (scaled) |
| 4 | Chips put in this street (scaled) |
| 5 | Has the button |
| 6 | Has acted this street |
| 7 | All-in: stack 0 and not folded |

## Actions: 3 outputs

| Index | Action | Engine action |
|---|---|---|
| 0 | Fold | `fold` |
| 1 | Check or call | `check` when there is nothing to call, else `call` |
| 2 | Raise | `raise` (a bet when nobody has bet), the fixed-limit size |

The **mask** is 1 for each legal action, exactly the engine's `legalActions`. The network's choice is taken
only among masked actions (the same legal-action masking as the Kuhn agents in `packages/rl`). Fold is legal
whenever the player has a decision, even when checking is free; the coach already flags folding when a check
was free, so a trained bot learns not to. A player with no decision gets an all-zero mask and no observation
is taken.

## What version 1 leaves out

- **Betting history.** Earlier streets show only as chips put in this hand, not who raised when. The state
  the encoding reads has no history; adding it needs the hand's event log and would be version 2, if training
  shows the bot needs it.
- **Opponent statistics.** Nothing about how the others have played in earlier hands (the Reader's profile).
  That would be a separate input, so the base spec stays the same for every opponent.

## Size

178 inputs and 3 outputs keep a useful network small: two hidden layers of 256 are about 112,000 weights,
under 0.5 MB as 32-bit floats, far below the 20 MB target for Phase 3.
