"""The bookkeeping of league training (roadmap 4.3), kept apart from PyTorch so it can be tested on its own.

A main agent, which starts as the champion, trains against a league: the rule-based bots, past champions, style
agents and exploiters. A style agent is a frozen champion whose move scores are shifted towards one way of playing
(tight, loose, bluffer), so the main agent meets very different opponents. An exploiter starts as a copy of the main
agent and trains only against it, heads-up: its job is to find a weakness. Each round the new exploiters join the
league, and the main agent trains against them, so the weakness it found is trained away.
"""

from __future__ import annotations

# Seed ranges, apart from every earlier one: imitation data 30M and 40M, self-play 60M, its progress check 70M,
# the promotion gate 80M to 90M, evolution 100M (training) and 120M (tournaments).
LEAGUE_TRAIN_SEED = 130_000_000
LEAGUE_EVAL_SEED = 160_000_000

# Shifts added to a frozen network's move scores (fold, check or call, raise) before it picks its best move.
# A shift of 1.5 makes a move about 4.5 times as likely, enough to change how it plays without making it a bot that
# always does the same thing.
STYLES = {
    "tight": (1.5, 0.0, -0.5),     # gives up more often and bets less
    "loose": (-1.5, 1.5, 0.0),     # calls far more and rarely folds
    "bluffer": (-0.5, -0.5, 1.5),  # bets and raises far more, with any cards
}


def styled_scores(scores, style: str) -> list[float]:
    """A network's move scores with a style's shifts added. Illegal moves stay illegal: their scores are far below
    any shift."""
    shift = STYLES[style]
    return [score + delta for score, delta in zip(scores, shift)]


def agent_ids(rounds_done: int, exploiters_per_round: int) -> list[str]:
    """The exploiters in the league after `rounds_done` rounds, oldest first."""
    return [f"r{r}-x{k}" for r in range(rounds_done) for k in range(exploiters_per_round)]


def train_seed(round_: int, slot: int, agents_per_round: int, hands_per_round: int) -> int:
    """The first training seed of one agent (slot 0 is the main agent, then the exploiters) in one round. Ranges
    never overlap."""
    return LEAGUE_TRAIN_SEED + (round_ * agents_per_round + slot) * hands_per_round


def last_train_seed(rounds: int, agents_per_round: int, hands_per_round: int) -> int:
    """One past the last training seed a run uses."""
    return train_seed(rounds, 0, agents_per_round, hands_per_round)


def eval_seed(round_: int, deals: int) -> int:
    """Fresh deals for each round's measurements, apart from every training range."""
    return LEAGUE_EVAL_SEED + round_ * deals


def weakness_closed(before: tuple[float, float], after: tuple[float, float]) -> str:
    """How an exploiter did against the main agent before and after the main agent trained against it, from the
    exploiter's side (mean and 95% half-width, big blinds per hand): "found and closed", "found, still open",
    or "none found" when it never clearly beat the main agent."""
    found = before[0] - before[1] > 0
    if not found:
        return "none found"
    return "found and closed" if after[0] - after[1] <= 0 else "found, still open"
