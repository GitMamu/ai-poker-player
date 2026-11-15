# Your first poker experiment

This project is a teaching prototype, not a poker-strength player. It runs locally
and uses reproducible seeds so you can repeat an experiment and inspect what happened.

## Play one hand

1. Follow the [Windows, macOS, or Linux setup instructions](setup.md), then open the local address printed in the terminal.
2. On the **Game** tab, leave **Play against the computer** checked and pick an opponent, or turn it off to choose an action for each seat.
3. Use the action buttons under the table to fold, check, call, or raise. The amount shown is the chips you add now, not your total bet.
4. Watch the community cards and pot change as the hand progresses. At showdown, the result shows the winner and payouts. Press **New hand** to deal again.
5. On the **Tech** tab, export the replay JSON to save the event history. Import it later to reconstruct the hand; use **Resume live play** to continue a paused replay.

Changing the hand seed (Tech tab) or player count resets the hand. The same seed, player count,
and actions reproduce the same hand. Invalid seed input leaves the existing hand
unchanged. Opponents' cards stay hidden until a contested showdown; turn on
**Show all cards** on the Tech tab to see every hand while learning.

## Poker words in the app

| Term | Meaning |
| --- | --- |
| Button | The dealer position, used to determine blind and action order. |
| Blind | A forced bet posted before cards are played. |
| Street | A betting round: preflop, flop, turn, or river. |
| Pot | The chips committed by all players in the hand. |
| Call | Match the current bet, or contribute the remaining stack when all-in. |
| Raise | Increase the current bet; the prototype offers a minimum raise or short all-in. |
| All-in | A player has committed their entire remaining stack. |
| Side pot | A separate pot formed when players contribute different amounts; only eligible players can win it. |
| Showdown | The remaining hands are compared and the pots are settled. |

The prototype resets stacks each hand, uses fixed blinds, and limits each betting
round to three raises. It is not a full implementation of every casino rule.

## Try a repeatable comparison

From the repository folder, run `npm run agents:evaluate -- 1000`. Its matchup
uses seed 42. Each distinct deal is played twice with the agents swapping seats,
and the output reports the number of deals, mirrored hands, paired results,
action counts, and chip outcomes. A confidence interval is an estimate based on
the observed deals, not a guarantee of playing strength; small samples are
particularly unreliable.

The browser speed test (Tech tab) measures simulation throughput, not which agent plays best.
It reports the seed, number of deals, elapsed time, and target comparison.

## Learning versus evolution

**Kuhn poker** is a deliberately tiny separate game used to learn about decisions
with hidden information. The CFR and Q-learning experiments in `packages/rl`
do not train the browser's Hold'em bots. Q-learning training and sampled evaluation
deal two distinct cards uniformly, including both player orders; CFR considers all
six ordered deals each iteration. Q-learning trains against a fixed cautious
opponent; it is not self-play. Try
`npm run rl:compare -- 1000 1000 42` to compare the educational approaches using
an explicit training seed and a separately derived evaluation seed.
The cautious opponent always folds to a bet, so a policy that always bets can win
every hand against it. That result shows how to exploit this particular baseline;
it does not mean the policy would succeed against stronger opponents.

The Hold'em learning bridge is not trained yet. `observeHoldem` in `packages/agents`
is a first building block: it gives one player their own cards, public table
information, and currently legal actions without exposing opponents' cards or the
remaining deck. Existing baseline agents still receive the full engine state;
this helper alone does not enforce hidden information for those agents. The
`adaptObservationAgent` helper lets an observation-only policy run in the existing
hand simulator; it is an interface for a future learner, not a trained policy.

### A first Hold'em learning experiment

Run `npm run agents:learn-holdem -- 1000 500 42 1000042`. This trains for
1,000 heads-up hands from seed 42, then evaluates 500 separate deals from seed
1000042, playing each deal twice with seats swapped. The JSON report includes
both seeds, training net chips, learned state count, action counts, net chips,
and an approximate confidence interval. It also evaluates the untrained
check-or-call fallback on those same held-out deals as a reference. These are
separate matchup intervals, not a confidence interval for improvement.
Training and evaluation ranges must be
disjoint and cannot wrap around the engine's 32-bit seed space.

The learner sees only its own cards and public information. It groups situations
by street, coarse starting-card strength, suitedness, button position, whether it
faces a bet, and legal actions; it does not understand board strength or remember
the betting history. It explores with epsilon 0.1 and updates a table after each
hand, working backwards through its decisions with alpha 0.1 and gamma 1.
Intermediate rewards are zero; the terminal reward is final stack minus the
200-chip starting stack. The learner alternates seats during training and is
evaluated in both seats; unlearned situations use a check-or-call fallback.
The opponent always checks or calls. This is a small
teaching experiment, not self-play or proof of poker strength: the evaluation
opponent is the same fixed baseline used for training, and a different opponent
may produce very different results. Existing browser bots are unchanged.

**Evolution** evaluates simple heuristic bots in tournaments, keeps selected
parents, and creates children with small parameter changes. Its held-out
tournament is for evaluation, not parent selection. Try
`npm run evolution:run -- 2 10` for two small generations using seed 42. A small
run is useful for understanding the output, not for proving that a bot improved.

## Work with an AI coding agent

Give the agent one small goal at a time, and ask it to explain the change in
beginner-friendly language. For example:

> Read `AGENTS.md` and the existing tests. Add a test explaining one poker rule,
> then run `npm test` and `npm run typecheck`. Tell me what changed and why.

Before accepting a change, review the files and ask questions about anything you
do not understand. In a terminal, `git status` lists changed files and
`git diff` shows unstaged edits. An agent's explanation is not proof that the
rules are correct: check its test results and try the behavior in the app.
For an experiment, keep the command and seed with the result so it can be repeated.

For your own changes, a GitHub branch and pull request provide a place to review
the diff before merging into `main`. Never paste passwords or access tokens into
prompts, commits, or issues.
