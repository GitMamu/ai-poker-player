"""Hands per second of the Python engine port, with the scripted player of the parity fixtures (roadmap 3.2).

Usage, from the repository root: python ml/benchmark_engine.py [hands]
Compare with: npm run engine:benchmark-scripted [hands]
"""

import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from poker_ml import engine  # noqa: E402


def play(seed, seats):
    random = engine.mulberry32(engine.hash_seed(seed, "actions"))
    state = engine.create_multiway_game(seed, seats)
    while state["street"] != "showdown":
        if engine.is_betting_round_complete(state):
            state = engine.deal_next_street(state)
            continue
        legal = engine.legal_actions(state)
        others = [a for a in legal if a["type"] != "fold"]
        action = legal[0] if random() < 0.1 or not others else others[int(random() * len(others))]
        state = engine.apply_action(state, action)
    return engine.settle_hand(state)


if __name__ == "__main__":
    hands = int(sys.argv[1]) if len(sys.argv) > 1 else 2000
    for seats in (2, 6):
        start = time.perf_counter()
        for seed in range(1, hands + 1):
            play(seed, seats)
        elapsed = time.perf_counter() - start
        print(f"python {seats} seats: {hands / elapsed:,.0f} hands per second")
