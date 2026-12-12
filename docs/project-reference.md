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
folds divided by the decisions where an opponent had really bet or raised (owing the rest of the big
blind before the flop is not a bet, so it is not counted); "Raises per call" is raises divided by
calls. Hands that cannot be replayed are left out and counted as unreadable.

## Bot arena

The Bots tab has an arena: pick two to twelve bots (the seven built-in bots are ticked at the start; the Adaptive
bot, bots you built and bots bred in the Evolve tab can join) and every one plays every other, in a background
worker, on the same mirrored deals (200 deals per pair by default, seed 42, both shown on the page so a result
can be repeated). The limit is 30,000 games in all (pairs times deals), checked before anything is played. It is
about how long you wait, not about freezing the page: the arena plays about 10,000 games a second on a laptop, so
the default six-bot arena takes well under a second and the limit a few seconds, more on a slow phone.

The table ranks the bots by **score**: a bot's net chips per deal, averaged over its matchups. Chips only
move between bots, so the scores add up to zero. The last column counts, for each bot, the matchups in
which it was clearly better, clearly worse, or not clearly either (by the 95% range). Read both: a bot that
beats weak bots by a lot can top the score without being the strongest, and with few deals many matchups are
"not clearly either". An "All matchups" list gives every pair with its range.

CFR is not in this arena. It plays Kuhn poker, a three-card game, and cannot sit at a Hold'em table; the
Learn tab shows CFR against other Kuhn players. The page says so.

## Tutorial lessons

The Game tab has four guided hands for beginners (`tutorial.ts`). Each is a fixed hand (a seed) against a
fixed built-in bot, heads-up, and teaches one idea:

| Lesson | Seed | Opponent | The hand shows |
| --- | --- | --- | --- |
| The four buttons | 7 | Caller | what Fold, Check, Call and Raise do, and that checking is free |
| What beats what | 3 | Caller | calling down, you make a full house and win: the hand rankings, with your hand's name on every street |
| Pot odds | 133 | Aggressive | you hold two aces, the bot raises, a call needs 25% and you have about 84%: a call pays |
| Bluffing | 72 | Careful | you hold weak cards (about 32%), raise, and the bot folds |

The seeds were found by searching for hands that really show the idea, and `tutorial.test.ts` re-checks
each one on every run (the full house, the 84% against 25%, the fold to the bluff). If the engine or a bot
changes and a lesson no longer shows its idea, a test fails and that lesson's seed must be chosen again.

While a lesson runs, the box says what to look at, explains the buttons you may press, and shows the numbers
for the decision in front of you: your hand's name, what a call costs and the share of the pot it must win,
and your chance to win (the same seeded simulation as the Joker helper). When you move, the box judges the
move at once with the coach's rules (so folding the strong hand in the pot-odds lesson is called a mistake,
with the numbers; if you move before your chance to win has been counted, the box says the move was not
judged). When the hand ends it shows the result and what to remember. A lesson is marked done when you play
its own hand (checked by its seed) to the end against its own opponent without folding it away; switching the
opponent partway means it does not count. **Reset hand** restarts the lesson, and importing a hand ends it, so
neither can count a hand you did not play for it.

A lesson borrows your opponent, seats and computer setting the way the daily hand does, and **Leave the
lesson** deals a new hand with them restored. A lesson hand is not saved with your hands, so it cannot
change your stats, your profile or the daily challenge, and the coach panel stays out of it. Progress is
kept in this browser (`localStorage`, key `ai-poker-lessons`, versioned, following other open tabs).

## Bot builder

The Bots tab lets you build bots with three sliders, each a whole number from 0 to 100 (`builder.ts`).
Every bot is a heuristic genome, like the evolved bots, so the sliders set the same three numbers:

- **Tightness** sets the call threshold, from 0.05 (plays almost everything) to 0.60 (plays only
  strong hands). Tight bots fold more.
- **Aggression** sets the raise threshold, from 0.90 (rarely raises) down to 0.30 (raises with medium
  hands), never below the call threshold. Aggressive bots raise more.
- **Bluff rate** sets how often it raises with weak cards, from 0% to 50%.

Tests check that each slider really does what its label says: measured on mirrored deals, a more
aggressive bot raises more, a tighter one folds more, and a bluffier one raises more with weak cards.

**Test it against the built-in bots** plays 300 mirrored deals against each of the seven built-in bots
in a background worker (seed 4,242, shown on the page, so a result can be repeated) and says for each
whether your bot is better, worse, or has no clear winner, using the 95% range. Moving a slider clears
the result, because it would no longer describe the bot on screen.

Saved bots (up to ten) live in this browser (`localStorage`, key `ai-poker-bots`, versioned, following
changes in other open tabs). A bot is stored as its name and slider values, not as a genome, so what a
setting means can improve later without breaking a saved bot. Names are tidied (control characters
removed, one space between words, at most 24 characters, "My bot" if empty; the name box cuts at 24
characters as you type) and always shown as plain text.

A saved bot can be played against, compared with other bots in the Bots tab, edited in place, or deleted
after a confirmation. Saving a new bot leaves it open for editing, so pressing Save again changes it
instead of making a copy. If the bot you picked in the compare list is deleted (here or in another tab),
the list falls back to a bot that exists.

**Ids are never reused.** Saved hands name their opponent by id, so a recycled id would hand an old bot's
history to a new bot. A counter that only goes up is saved with the list, kept when another tab clears
it, and kept above every bot id a saved hand mentions. A hand against a bot you built also remembers the
bot's name, so after you delete the bot its hands still show under that name in Stats and Replay (a
renamed bot shows its current name).

**A hand is played with the bot as it was when the hand was dealt**: editing the bot in the Bots tab
during a hand changes the next hand, not the rest of this one (picking another opponent partway still
switches who plays, as it always did, and keeps the hand out of your saved hands). A bot deleted in this
tab does not come back from an older stored copy if the browser could not store the deletion. The
test against the built-in bots needs the genome of the bot it tests, so a bot name alone cannot select a
built-in bot to pit against itself.

## Share a hand

The Replay tab shows a link to the hand you are watching. The engine is deterministic, so a whole hand
is fixed by its seed, its seat count and its moves in order, and that is all the link holds (about 70
characters for a heads-up hand), in the part after `#`, which a browser never sends to a server:

```text
#hand=<schema version>.<seed in base 36, a leading - if negative>.<seats>.<move>_<move>_...
move = f (fold) | k (check) | c<chips> (call) | r<chips> (raise), then b if the computer made it
```

Opening a link has the engine deal the hand and play the moves back, so a link cannot show anything
the rules do not allow. The link is checked before it is used: the version (1 or 2, so an older hand
keeps its older odd-chip rule), the seed, 2 to 8 seats, at most 400 moves and 4,096 characters, every
move's shape, and then every move against the rules. Anything else is refused with a reason shown in
the Game tab, and your own game is left alone. A hand opened from a link appears in the Replay tab
with anonymous seats and a "Back to my game" button; it never changes the hand you are playing. A bad
link pasted while the page is open switches to the Game tab to show why it was refused, in your
language. A hand link also skips the coin intro. The link shows both players' cards, because a replay
does, and it also holds the seed, which fixes the cards still to come, so the tab says to share a
hand that is still being played only if you do not mind that. If the browser does not allow
copying (for example on a plain `http` page), the link is selected and the tab says to press Ctrl+C.

The link does not record the engine's own settings (starting stack, blinds, the shuffle). If one
of them changed, old links would deal different cards. `shareHand.test.ts` pins two real links to
their exact cards, payouts and final stacks, so such a change fails a test; it then needs a new value
in the link's first field so old links keep their old behavior.

## Daily challenge

One fixed hand a day, the same for everyone, so scores compare. The Game tab shows today's hand,
who it is against, your score, your streak, and the latest days (`daily.ts`).

- **The hand:** heads-up, dealt from `hashSeed(DAILY_MASTER_SEED, "daily/<UTC date>")`. The date is
  UTC, so it is the same string for everyone at the same moment, and a new hand starts at 00:00 UTC,
  also in a page left open (it checks every minute and when the page gets focus). The seed is a pure
  function of the date, so anyone can work out any day's hand.
- **The opponent:** one of the first six difficulty levels, chosen by the day number, so it cycles through
  Beginner to Champion and starts over after six days. Master, added later, is left out of the cycle
  (`DAILY_LEVELS` in `daily.ts`), so the opponent of every date stays the same. Bots are deterministic from the seed, so the
  same actions always give the same score, for anyone.
- **The score:** chips won or lost in the hand. Only your first finished try of a day counts; later
  tries are practice. The try counts only if you play the whole hand against the day's opponent with
  the computer on, from the first move, without seeing the opponent's cards: changing the opponent,
  turning the computer off, turning on **Show all cards**, or opening the Replay tab during the hand
  voids it (and the card says so). Restarting the hand with **Reset hand** is not a try.
- **Honor system:** there is no server to check anything, and the seed is a pure function of the date, so
  nothing stops someone from working out the cards or editing their own browser storage. The daily
  challenge is for friendly comparison, not a ranking.
- **Your settings:** a daily hand is always heads-up against the day's opponent with the computer on,
  so it borrows your settings. The next new deal goes back to your opponent, seats and computer
  setting, unless you changed them in the meantime.
- **Sharing:** there is no server, so people compare by copying a line such as
  `AI Poker Daily 2026-11-25 · vs Calculator · +4 chips · https://ai-poker-player.vercel.app`.
- **Storage:** results are kept in this browser (`localStorage`, key `ai-poker-daily`, versioned,
  merged across tabs, newest 365 days). Hands and daily results follow changes made in another
  open tab, including deleting them. **Clear daily history** asks before deleting. The daily hand is
  also saved with your other hands, so the coach and Stats count it.

## Exploit me and the Adaptive bot

After 10 saved hands the Stats tab builds a profile of you (`profile.ts`) from the same saved hands:
how often you play and raise before the flop, how often you fold to a bet and how many bets that is
based on. It names the habits an opponent could use:

- **Folds too much:** you fold to at least 45% of the real bets you face (needs 10 bets faced).
- **Never folds:** you fold to at most 20% of the real bets you face (needs 10 bets faced).
- **Raises a lot:** you raise before the flop in at least 70% of your hands (high on purpose: in
  heads-up you act first before the flop, so raising about half your hands is ordinary play).

Folding to bets hides "raises a lot", because the two call for opposite moves. Hands against the
Adaptive bot and the Reader are left out of the profile, so neither can learn from the effect of its own bluffs.
The Adaptive bot plays a whole hand with the bluff rate it had when the hand was dealt.

The **Adaptive** bot (an opponent option, also in the Bots tab) plays like a normal heuristic bot but
changes one thing: how often it bluffs. Against a player who folds a lot it bluffs 15 points more
(up to 45%); against one who rarely folds or raises a lot it stops bluffing; otherwise, or with
fewer than 10 hands, it keeps the normal 12%. Only the bluff rate is adapted because it is the one
change that measurably helps. On 2,000 mirrored deals, bots built to fold to every bet lost clearly
more chips to a bot that bluffed 15 points more, while bots that never fold, always raise, or raise
only strong hands won more chips from a bot that bluffed 15 points more. `profile.test.ts` re-checks
these results. Changing the call or raise thresholds showed no reliable gain, so they are not
adapted. The profile is a few numbers from at most 100 hands, so it can be wrong; the report says
how many hands it rests on.

### The Reader (opponent modelling, roadmap 2.2)

The **Reader** is the Thinker (see [The Thinker](#the-thinker-strategy-search)) plus the same profile.
It is rebuilt after every saved hand, so it keeps reading you while you play, and plays each hand with
the settings it had when the hand was dealt. Its note on the Game tab says what it has read.

| What it read | What it changes | Measured gain over the plain Thinker |
|---|---|---|
| Fewer than 10 hands, or no habit | Nothing: it plays like the Thinker | n/a |
| Folds too much | Bluffs 10% of the time instead of never | about +0.04 to +0.05 chips per deal against a bot that folds to most bets |
| Never folds, or raises a lot | Nothing: the tuned Thinker already never bluffs and raises thin | n/a |

The gain is paired: the Reader's settings and the plain Thinker play the same deals, two at a time, so
the luck of the cards cancels out. The 10% rate was the only one with the whole 95% range above zero on two
fresh seed sets (6,000,000 and 7,000,000 on, 4,000 deals each; 20% and 30% were within noise), and
`profile.test.ts` confirms it on a third set it was not chosen on (13,000,000 on, 6,000 deals). Using the
wrong read costs: bluffing against a player who never folds or who raises almost everything loses chips,
which the tests also check. The Reader bluffs only in hands dealt heads-up: at 3 and 6 seats its bluffs lost
chips even against players who fold a lot, so there it plays exactly like the Thinker (see
[Bigger tables](#bigger-tables)).

The gain is small because the Thinker was tuned after the Reader was first built: the Reader's first
version (bluff 30% against folders; never bluff and raise thinner against callers and raisers) won 0.15 to
0.7 chips per deal over the first Thinker, but raising thinner and never bluffing is now the Thinker's
normal style, and it already wins most of what a folder gives away. Against callers and raisers, raising
even thinner or calling with no safety margin was within noise, so the Reader leaves those alone.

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

The Game tab offers eight levels, ordered by measured strength. The first seven are built-in bots; the top one,
Grandmaster, is the trained neural network:

| Level | Bot | Beats the level below by (chips per mirrored deal) |
| --- | --- | --- |
| Beginner | Random | n/a |
| Easy | Careful (conservative) | about 2.6 |
| Medium | Caller (check/call) | about 0.2 |
| Hard | Aggressive | about 0.8 to 1.1 |
| Expert | Calculator (probability-aware) | about 0.7 to 1.0 |
| Champion | Champion (evolved) | about 0.5 to 0.6 |
| Master | Thinker (strategy search) | about 1.6 to 1.9 |
| Grandmaster | Neural net (`league-v2`, roadmap 4.3) | about 0.13 to 0.42 over Master (the Thinker); over `evolved-v1`, the Grandmaster before it, 0.04 to 0.27 |

The figures are heads-up results on 2,000 mirrored deals from two fresh seed ranges, with every
95% range above zero. `apps/web/src/difficulty.test.ts` re-checks the order on every test run.
The Champion is the best bot of a seeded evolution run on the Evolve tab's own settings
(8 generations, 3 survivors, 3 children each, 200 deals per duel, mutation 0.15, seed 21); its
genome is stored in `apps/web/src/bots.ts`; `npm run champion:verify` re-runs that evolution
(about 20 seconds) and checks that the stored genome matches. The Thinker (Master, roadmap 2.1) is described in
[The Thinker](#the-thinker-strategy-search); it also beats every other built-in bot, and a test checks that too. The levels rank bots against each other in heads-up
play, not against human players, and a lower level can still beat a stronger one in a short session.

**Grandmaster** is the self-play neural network (see `ml/README.md`). Its weights are a separate download of
about 0.45 MB that the page fetches only when you pick the level, so the site loads no slower without it; it
shows "Loading the neural net" meanwhile and keeps your current opponent if the download fails. Its place
above Master is not re-measured by `difficulty.test.ts` but by the promotion gate (`npm run network:gate`),
which a model must pass before it ships. The first network, `selfplay-v1`, beat the Thinker heads-up by 0.17 to 0.42
chips per hand on 2,000 fresh deals; `evolved-v1` beat `selfplay-v1` by 0.09 to 0.27 and the Thinker by 0.02 to 0.28; the one shipped now,
`league-v2`, beat `evolved-v1` by 0.04 to 0.27 and the Thinker by 0.13 to 0.42 (see the hall of fame in
`ml/README.md`). The gate requires a new Grandmaster to clearly beat the Thinker, so it stays above Master. The Bots tab's tools offer it
too: they run in a worker, which loads the weights itself for each run that needs them (the browser downloads them once and then caches them). Each move records
how strongly the network favoured each legal move (a softmax of its scores over the allowed moves; it plays the
highest), and the Replay tab shows that as its "why". It has no written rules, so that is all there is to quote.

## Bigger tables

The levels above, the Thinker and the Reader were all measured heads-up, but the game seats 2 to 8.
`npm run tables:evaluate` (roadmap 2.8, several minutes) re-measures them at 2, 3 and 6 seats. Each deal is
played once with the bot being measured in every seat, so it gets every seat's cards and position once and
the luck of the cards cancels out, the multi-seat version of a mirrored deal. Figures are chips per hand,
2,000 deals from seed 20,000,000, with 95% ranges.

**Each level against a table full of the level below**

| Step | 2 seats | 3 seats | 6 seats |
|---|---|---|---|
| Easy over Beginner | +1.31 | +3.11 | +10.26 |
| Medium over Easy | +0.09 | +0.01 (no clear winner) | **-0.09 (loses)** |
| Hard over Medium | +0.40 | +0.54 | +0.51 |
| Expert over Hard | +0.63 | +1.11 | +1.38 |
| Champion over Expert | +0.37 | +0.41 | +0.55 |
| Master over Champion | +0.68 | +1.30 | +2.10 |

Every other step holds with its whole 95% range above zero, and most grow with more players. The one that
does not is **Medium over Easy**: calling everything barely beats a careful player heads-up and loses to a
table of them, because with more players someone usually holds a good hand. The Thinker's lead over the
Champion grows the most, since it is the only bot that counts its opponents when it works out its chances.

**Each level against every other level as the field** (wins and losses count fields with the 95% range
above or below zero; six fields each)

| Level | 2 seats | 3 seats | 6 seats |
|---|---|---|---|
| Beginner | 0 wins, 6 losses | 0, 6 | 0, 6 |
| Easy | 1, 5 | 2, 3 | **3, 2** |
| Medium | 2, 4 | 1, 4 | 1, 4 |
| Hard | 3, 3 | 2, 3 | 2, 4 |
| Expert | 4, 2 | 4, 2 | 4, 2 |
| Champion | 5, 1 | 5, 1 | 5, 1 |
| Master | 6, 0 | 6, 0 | 6, 0 |

From Expert up the order is the same at every table size. Below that it changes: at 6 seats Easy (the
careful bot) beats more fields than Medium or Hard. The levels stay in their heads-up order, since a level
is a single opponent; for multi-seat tables, read Easy as no weaker than Medium or Hard.

**The Reader:** before this check it bluffed 10% against a player who folds a lot at any table size. Against
tables of such players it lost to the plain Thinker by -0.02 at 3 seats and -0.04 at 6 seats (95% ranges
below zero, confirmed on seeds 23,000,000 on), even when bluffing only once the others had folded, because
whoever is still in a multiway pot has a hand. It now bluffs only in hands dealt heads-up, where it keeps
its gain (+0.03); at 3 and 6 seats it plays exactly like the Thinker.

`apps/web/src/tables.test.ts` re-checks on fresh seeds (21,000,000 on) that the order from Medium to Master
holds at 3 and 6 seats, that Medium loses to Easy at 6, and that the Reader matches the Thinker at bigger
tables.

## The Thinker (strategy search)

The Thinker (`packages/agents/src/search.ts`, roadmap 2.1) is the first bot that looks at the board.
Every other built-in bot scores only its two hole cards, so a made flush on the river looks the same to
it as before the flop. Before every move the Thinker plays the hand out 200 times in simulation: its own
cards and the board against a random hand for each opponent still in, with the missing board cards dealt
at random. Its share of the pot over those run-outs is its `equity`. Then:

- **Raise** when its equity is at least 1.1 times a fair share (55% heads-up, about 37% against two).
- **Facing a bet:** call when its equity is at least the pot odds plus a 5-point safety margin, else fold.
- **Nobody has bet:** check. It does not bluff.

It never sees another player's hidden cards (opponents are random hands from the cards it cannot see,
and a test swaps their real cards without changing its move). The run-outs are seeded from its RNG
state, so the same position always gives the same move, and the next RNG state does not depend on the
search. To make 200 run-outs per move fast enough for the arena, it scores hands with
`fastHandScore` (`packages/agents/src/fastHand.ts`), which `fastHand.test.ts` checks orders 30,000 random
hands exactly like the engine's `evaluateHand`; the engine still settles every pot.

**Tuning.** The first Thinker raised from 1.3 times a fair share and bluffed 5%; with those untuned
settings it already beat every built-in bot. It was then tuned: 24 settings (raise line 1.0 to 1.3, call
margin 0 to 0.1, bluff 0 or 5%) were scored against every built-in bot on seeds 11,000,000 on (600 deals
each), and the pick was checked on fresh seeds 12,000,000 on (2,000 deals, paired against the first
Thinker). It won more against every built-in bot, +0.48 chips per deal on average (95% range 0.38 to 0.58),
and +0.14 head-to-head against the first Thinker (0.001 to 0.29). Raise line 1.0 scored a little higher on
average on the tuning seeds but worse head-to-head and against the Champion, so 1.1 was kept. Its reason is explained in the Replay tab like any bot's (see
[Why a bot moved](#why-a-bot-moved)).

## Strategy charts

The Bots tab draws a **strategy chart** for any bot (roadmap 2.6, `apps/web/src/chart.ts`): the 13 x 13
grid of the 169 kinds of starting hand, pairs on the diagonal, suited hands above it and offsuit hands
below it, each coloured by what the bot does with it before the flop: raise (pink), call (cyan), check
(amber) or fold (grey). There are two heads-up spots: first to act as the small blind, and as the big
blind after the small blind raised. Each hand is played several times with different random draws
(10 by default), so a cell with bands of colour shows a mix, for a bot that bluffs or simulates. Only the
acting bot's own cards are set; the position, pot and legal moves come from a real engine deal. Totals
are weighted by how common each hand is (6 combinations for a pair, 4 suited, 12 offsuit, 1,326 in all).
The chart runs in the background worker and is seeded, so the same settings draw the same chart.

What it shows: the Caller calls every hand. The Thinker raises about 31% of hands, both first in and
facing a raise, and folds less than 1% of hands to a raise: in this limit game a call needs only about a third of
the pot, and even 7-2 offsuit wins about 35% against a random hand, so calling is right.

## Exploitability meter

The Bots tab measures how easily a bot can be beaten (roadmap 2.7, `apps/web/src/exploit.ts`). An exact
answer, a best response, is out of reach for Hold'em, so this is an approximation with a stated method:

1. A fixed panel of exploiters plays the bot on mirrored deals: every built-in bot, plus four players built
   to punish one weakness each: the **Maniac** (always bets or raises), and the Thinker bluffing 30%
   (**Bluffing Thinker**), raising from 1.0 times a fair share instead of 1.1 (**Value Thinker**), or
   raising from 1.0 and calling with no safety margin (**Loose Thinker**). A bot is never its own exploiter.
2. The exploiter that wins most is picked on that first set of deals, then plays a fresh set (its own seed,
   derived from the first). The score is that second result in chips per deal, or 0 when no exploiter won.
   Picking the best of ten results on the same deals would overstate it: the Caller's best result fell
   from 2.90 to 2.54 when re-measured.

The score is a **lower bound**: a better exploiter than the panel could win more, and 0 only means no
panel member won. On 300 deals from seed 42 (2,000 games per exploiter):

| Bot | Can be beaten by (chips per deal) | Best exploiter |
| --- | --- | --- |
| Random | about 9.8 | Maniac |
| Aggressive | about 4.5 | Value Thinker |
| Calculator | about 3.6 | Value Thinker |
| Caller | about 2.5 | Value Thinker |
| Champion | about 2.3 | Thinker |
| Careful | about 2.3 | Value Thinker |
| Thinker | 0 (no panel member won) | n/a |

`exploit.test.ts` checks that the score falls from Random to the Champion to the Thinker. Kuhn poker is
small enough for an exact exploitability, which the Learn tab shows for CFR.

## Self-critique

The Bots tab reviews a bot's own play (roadmap 2.4, `apps/web/src/critique.ts`). The bot plays seeded
heads-up hands against an opponent you pick, every deal twice with the seats swapped, and every one of its
decisions is judged by the coach's own rules (`coach.ts`): its share of the pot from its own cards and the
board against random hands, against the pot odds. Nothing new decides what a mistake is. Equity uses the
Thinker's fast seeded simulator (1,000 run-outs), which ranks hands exactly like the engine.

The report gives the mistakes by kind (called without the odds, folded with the odds, folded when checking
was free), the chips they cost per 100 decisions, and the five most expensive. The flagged mistakes download
as **JSON Lines**, one versioned record per line: the deal's seed and the bot's seat (so the hand can be
dealt again), the street, the bot's own cards and the board, pot, cost of a call, the move, the better move,
equity, pot odds, chips lost, and the bot's own recorded reason. These are training data for later rounds
(roadmap 4.5): `npm run critique:data` adds the network's view of each decision so a model can learn from them.
That has not helped yet: learning them made a network call too much and lose (see Critique feedback in
`ml/README.md`), because the coach measures equity against a random hand, not against what a bettor holds.

On 100 deals against the Thinker (seed 42): Random makes mistakes in 30% of its decisions; the Calculator in
3.8%, mostly **folding when checking was free**, because its rule folds weak cards even when nobody bet; the
Champion 1.7%; the Thinker none. The Thinker decides by the same yardstick the coach judges with, so the coach
cannot catch it, and the page says so instead of calling it perfect.

## Live breeding

The Evolve tab shows a breeding run while it is going. The worker sends each generation back as soon as it is
finished (the evolution package takes an optional `onStep` function that is called once per generation, in order;
it only watches, so a run gives the same result with or without it), and the page adds it at once: a bar and
"N of M generations finished", a table row, and the generation's card. The final result carries the same table, so
it stays when the run is done. Cancelling forgets all of it.

Inside a run the bots only play each other, and who they play changes every generation, so those results cannot
show whether breeding works. So after each generation its **best bot** (the first of its survivors, which the
selection sorts best first) also plays five built-in bots (Random, Caller, Careful, Aggressive, Calculator), 200
deals against each, on the same fresh deals every generation. Those deals start 2,000,000 after the run's seed, clear
of the breeding deals and of the deals used to pick the champion (a test checks this for the largest run the page
allows). Using the same deals each time means a change from one generation to the next comes from the bot, not
from luckier cards. Measuring never changes the run: the built-in Champion's own run is still reproduced exactly
by `npm run champion:verify`.

The table gives, for each generation:

- **Win rate:** the share of the deals that were not level which the best bot won. Level deals are common (about a
  third), so they are left out; hover the number for the three counts.
- **Chips per deal**, with a 95% range after it (±). Over 1,000 deals the range is a fraction of a chip to a chip
  or so: when the ranges of two generations overlap, the difference may be luck.
- **Calls from, Raises from, Bluffs:** the best bot's settings, and under each the change since the previous
  generation's best bot (nothing is shown when the change rounds to zero, so a bot that stays the best shows no
  changes). The change is worked out from the same rounded numbers the page shows.
- Under each row, which bot is the best bot.

Read it with care: breeding picks bots that beat each other, so a bot can get better against its own family
without getting better against the built-in bots, and a short run often shows no clear improvement. The page says
so. Generations are numbered from 0, like the generation cards below the table.

## Why a bot moved

Every built-in bot (and every Adaptive, built or bred bot) records **why** it chose its move, at the moment it
decides. An agent returns `{ action, rngState, reason }`, and `reason` is a `BotReason` in `packages/agents`:

| Field | Meaning |
|---|---|
| `rule` | Which branch of its rules it took: `strong`, `bluff`, `medium`, `weak`, and for the simple bots `check-call`, `random`, `weak-facing-bet`, `default`. A strong hand wins over a bluff draw. The Thinker uses `equity-raise`, `equity-call`, `equity-fold`, `equity-bluff` and `equity-check`. |
| `wanted` | The move that rule asked for first. It differs from the chosen move when that move was not legal (for example a raise after the raise cap). |
| `strength` | How the bot scored its two hole cards, 0 to 1. This is the bot's own rough measure, not the chance to win. |
| `facingBet` | A bet was waiting to be answered. |
| `callThreshold`, `raiseThreshold`, `bluffFrequency`, `bluffRoll` | The numbers the bot compared `strength` and its random draw with. A bluff happens when `bluffRoll` is below `bluffFrequency`. |
| `options` | For the Random bot, how many legal moves it picked from. |
| `equity`, `potOdds`, `iterations`, `opponents` | For the Thinker: its simulated share of the pot, the share a call had to win to break even, how many run-outs it simulated, and against how many random hands. Its `callThreshold` is the pot odds plus its safety margin, and its `raiseThreshold` is 1.1 times a fair share. |

A reason only **describes**: it is plain JSON, it never depends on an opponent's hidden cards, and it does not
change the chosen move or the random-number state. That was checked against the previous agents on 7,209
decisions from real hands (0 differences), and tests keep it true: the rule matches the thresholds, the move
matches the rule, and the next random state is worked out separately. An explanation may quote these numbers
and nothing else (roadmap 2.3).

The app saves the reason inside the bot's action event (`{ playerId, actor: "bot", action, reason }`), so saved
hands and Tech tab files carry it with no change to the archive format; hands saved before this have none.
`apps/web/src/botReason.ts` reads it back: it drops unknown fields and refuses a record that is malformed or whose
numbers contradict its own rule. The Replay decision panel then shows the explanation, with scores on a 0 to 100
scale (with a decimal when rounding would make two compared numbers look equal). `botReason.test.ts` plays hands
with every built-in bot, reaches every rule, and fails if any sentence in any of the four languages quotes a number
that is not in the record. Share-a-hand links do not carry reasons.

## Language model speed test

`/speed-test.html` (roadmap 5.2) checks whether a small language model is fast
enough to play poker in the browser before any fine-tuning. It is a separate
page, in English only, and not linked from the game; the game never loads
Transformers.js.

- **Models:** LFM3-1.7B (first choice, community ONNX), LFM3-1.7B from Liquid
  AI's own ONNX files (to check whether Transformers.js can load them),
  LFM2.5-1.2B-Instruct and SmolLM3-3B, all at 4 bits (q4f16).
- **Question:** one engine position from seed 1, a flop decision facing a bet,
  described only as the seat may see it, with the legal moves listed.
- **Measured:** load time (downloaded or from the browser's cache), a warm-up
  answer, then three answers: the whole move, the time to the first word, the
  generation speed after the first word, and whether the answer is a legal move.
- **Verdict:** passes when the median move is under 3 seconds. **Copy results**
  gives the numbers as JSON to record in the roadmap.

It needs WebGPU with 16-bit float shaders (`shader-f16`); without them the page
says so and the Start button stays off. The first run downloads the model from
Hugging Face (about 0.8 to 2.1 GB).

Results (2026-12-10, a recent laptop): LFM3-1.7B passed with a median move of
0.94 s, the first word after 0.23 s and about 67 tokens a second, and is the
chosen model. LFM2.5-1.2B-Instruct also passed (0.41 s, with shorter answers)
and is the backup. SmolLM3-3B only just passed (2.37 s) and was dropped.
Liquid AI's own LFM3 ONNX files load but cannot answer in Transformers.js.
Details are in roadmap 5.2.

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
npm run tables:evaluate -- 2000
npm run rl:kuhn -- 1000 42
npm run rl:evaluate -- 1000 1000 42
npm run rl:q-learning -- 1000 1000 42
```

## Fixture regeneration

Hand-evaluation fixtures are cross-checked with pinned PokerKit; settlement
fixtures document the project's payout policy separately. Python and PokerKit
are development-only and are not runtime dependencies. Follow the
[platform-specific fixture setup](setup.md#optional-fixture-regeneration).
