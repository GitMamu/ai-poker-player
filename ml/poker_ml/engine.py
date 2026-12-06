"""Python port of the TypeScript poker engine (packages/poker-engine), for training (roadmap 3.2).

The TypeScript engine stays authoritative. This port must reproduce it exactly: the same shuffles from the
same seeds, the same hand rankings, and the same state after every action. ml/tests/test_engine.py checks it
against ml/fixtures/engine-v1.json, which the TypeScript engine writes (npm run engine:py-fixtures).

States are dicts shaped like the TypeScript GameState (JSON field names), and cards are
{"rank": 2..14, "suit": "clubs" | "diamonds" | "hearts" | "spades"}, so states move between the two
languages as plain JSON. Functions never change their input; they return new states, like the TypeScript.
"""

from __future__ import annotations

MAX_RAISES_PER_ROUND = 3
DEFAULT_BIG_BLIND = 2
DEFAULT_STACK = 200
MAX_SAFE_INTEGER = 2**53 - 1
_U32 = 0xFFFFFFFF

SUITS = ("clubs", "diamonds", "hearts", "spades")
RANKS = tuple(range(2, 15))


# --- Seeds: JavaScript 32-bit integer maths, done modulo 2**32 ---------------------------------------------


def _imul(a: int, b: int) -> int:
    return (a * b) & _U32


def hash_seed(master_seed: int, labeled_path: str) -> int:
    value = master_seed & _U32
    for char in labeled_path:
        value ^= ord(char)
        value = _imul(value, 16777619)
        value ^= value >> 13
    return value


def mulberry32(seed: int):
    """The same stream of numbers in [0, 1) as mulberry32 in packages/poker-engine/src/seed.ts."""
    state = seed & _U32

    def random() -> float:
        nonlocal state
        state = (state + 0x6D2B79F5) & _U32
        value = state
        value = _imul(value ^ (value >> 15), value | 1)
        value = (value ^ ((value + _imul(value ^ (value >> 7), value | 61)) & _U32)) & _U32
        return ((value ^ (value >> 14)) & _U32) / 4294967296

    return random


# --- Cards and hand ranking --------------------------------------------------------------------------------


def create_deck() -> list[dict]:
    return [{"rank": rank, "suit": suit} for suit in SUITS for rank in RANKS]


def shuffle_deck(deck: list[dict], seed: int) -> list[dict]:
    shuffled = list(deck)
    random = mulberry32(seed)
    for index in range(len(shuffled) - 1, 0, -1):
        swap = int(random() * (index + 1))
        shuffled[index], shuffled[swap] = shuffled[swap], shuffled[index]
    return shuffled


_CATEGORIES = (
    "high-card", "pair", "two-pair", "three-of-a-kind", "straight", "flush", "full-house", "four-of-a-kind",
    "straight-flush",
)


def _hand(score: int, tiebreakers: list[int]) -> dict:
    return {"category": _CATEGORIES[score], "score": score, "tiebreakers": tiebreakers}


def _evaluate_five(cards) -> dict:
    counts: dict[int, int] = {}
    for card in cards:
        counts[card["rank"]] = counts.get(card["rank"], 0) + 1
    groups = sorted(counts.items(), key=lambda item: (-item[1], -item[0]))
    ordered = sorted((card["rank"] for card in cards), reverse=True)
    unique = sorted(set(ordered), reverse=True)
    if len(unique) == 5 and unique[0] - unique[4] == 4:
        straight_high = unique[0]
    elif unique == [14, 5, 4, 3, 2]:
        straight_high = 5
    else:
        straight_high = None
    flush = all(card["suit"] == cards[0]["suit"] for card in cards)
    rest = sorted((rank for rank, _ in groups[1:]), reverse=True)

    if flush and straight_high is not None:
        return _hand(8, [straight_high])
    if groups[0][1] == 4:
        return _hand(7, [groups[0][0], groups[1][0]])
    if groups[0][1] == 3 and groups[1][1] == 2:
        return _hand(6, [groups[0][0], groups[1][0]])
    if flush:
        return _hand(5, ordered)
    if straight_high is not None:
        return _hand(4, [straight_high])
    if groups[0][1] == 3:
        return _hand(3, [groups[0][0], *rest])
    if groups[0][1] == 2 and groups[1][1] == 2:
        high, low = max(groups[0][0], groups[1][0]), min(groups[0][0], groups[1][0])
        return _hand(2, [high, low, groups[2][0]])
    if groups[0][1] == 2:
        return _hand(1, [groups[0][0], *rest])
    return _hand(0, ordered)


def compare_hand_values(left: dict, right: dict) -> int:
    if left["score"] != right["score"]:
        return left["score"] - right["score"]
    a, b = left["tiebreakers"], right["tiebreakers"]
    for index in range(max(len(a), len(b))):
        difference = (a[index] if index < len(a) else 0) - (b[index] if index < len(b) else 0)
        if difference:
            return difference
    return 0


def _combinations(cards, choose):
    # Same order as the TypeScript recursion: combinations with the first card, then without it.
    if choose == 0:
        return [[]]
    if len(cards) < choose:
        return []
    first, rest = cards[0], cards[1:]
    return [[first, *combo] for combo in _combinations(rest, choose - 1)] + _combinations(rest, choose)


def evaluate_hand_reference(cards) -> dict:
    """The TypeScript method, step for step: the best of every five-card combination. Slow; kept as the
    reference that evaluate_hand is tested against."""
    if not 5 <= len(cards) <= 7:
        raise ValueError("A poker hand needs between five and seven cards")
    best = None
    for combo in _combinations(list(cards), 5):
        value = _evaluate_five(combo)
        if best is None or compare_hand_values(value, best) > 0:
            best = value
    return best


def _straight_high(ranks_desc) -> int | None:
    """Highest straight in distinct ranks sorted high to low, the wheel (ace to five) counting as 5."""
    run = 1
    for index in range(1, len(ranks_desc)):
        if ranks_desc[index] == ranks_desc[index - 1] - 1:
            run += 1
            if run == 5:
                return ranks_desc[index] + 4
        else:
            run = 1
    if 14 in ranks_desc and all(rank in ranks_desc for rank in (2, 3, 4, 5)):
        return 5
    return None


def evaluate_hand(cards) -> dict:
    """Same result as evaluate_hand_reference (and the TypeScript evaluateHand), read straight off the five to
    seven cards instead of trying every five-card combination."""
    count = len(cards)
    if not 5 <= count <= 7:
        raise ValueError("A poker hand needs between five and seven cards")
    counts: dict[int, int] = {}
    by_suit: dict[str, list[int]] = {}
    for c in cards:
        counts[c["rank"]] = counts.get(c["rank"], 0) + 1
        by_suit.setdefault(c["suit"], []).append(c["rank"])
    distinct = sorted(counts, reverse=True)

    flush_ranks = None
    for ranks in by_suit.values():
        if len(ranks) >= 5:
            flush_ranks = sorted(ranks, reverse=True)
    if flush_ranks is not None:
        high = _straight_high(flush_ranks)
        if high is not None:
            return _hand(8, [high])

    quads = [r for r in distinct if counts[r] == 4]
    trips = [r for r in distinct if counts[r] == 3]
    pairs = [r for r in distinct if counts[r] == 2]
    if quads:
        return _hand(7, [quads[0], max(r for r in distinct if r != quads[0])])
    if trips and (len(trips) > 1 or pairs):
        return _hand(6, [trips[0], max(trips[1:] + pairs)])
    if flush_ranks is not None:
        return _hand(5, flush_ranks[:5])
    high = _straight_high(distinct)
    if high is not None:
        return _hand(4, [high])
    if trips:
        return _hand(3, [trips[0], *[r for r in distinct if r != trips[0]][:2]])
    if len(pairs) >= 2:
        return _hand(2, [pairs[0], pairs[1], max(r for r in distinct if r not in (pairs[0], pairs[1]))])
    if pairs:
        return _hand(1, [pairs[0], *[r for r in distinct if r != pairs[0]][:3]])
    return _hand(0, distinct[:5])


# --- The game ----------------------------------------------------------------------------------------------


def _next_eligible_player(players, from_index: int) -> int:
    count = len(players)
    for offset in range(1, count + 1):
        index = (from_index + offset) % count
        player = players[index]
        if not player["folded"] and player["stack"] > 0:
            return index
    return from_index


def create_multiway_game(master_seed: int, seat_count: int, stack: int = DEFAULT_STACK,
                         big_blind: int = DEFAULT_BIG_BLIND) -> dict:
    if not isinstance(master_seed, int) or abs(master_seed) > MAX_SAFE_INTEGER:
        raise ValueError("masterSeed must be a safe integer")
    if not isinstance(seat_count, int) or not 2 <= seat_count <= 8:
        raise ValueError("seatCount must be an integer between 2 and 8")
    if (stack <= big_blind or big_blind <= 0 or big_blind % 2 != 0
            or stack > MAX_SAFE_INTEGER // seat_count):
        raise ValueError("stack and bigBlind must be safe integers, with stack exceeding a positive even big blind "
                         "and total chips within the safe integer range")
    deck = shuffle_deck(create_deck(), hash_seed(master_seed, "deck"))
    small_blind = big_blind // 2
    hole_cards = [[] for _ in range(seat_count)]
    deal_index = 0
    for _ in range(2):
        for player_index in range(seat_count):
            hole_cards[player_index].append(deck[deal_index])
            deal_index += 1
    button = 0
    small_blind_index = button if seat_count == 2 else 1
    big_blind_index = 1 if seat_count == 2 else 2
    players = []
    for index in range(seat_count):
        blind = small_blind if index == small_blind_index else big_blind if index == big_blind_index else 0
        players.append({
            "id": "button" if index == button else f"seat-{index}",
            "stack": stack - blind,
            "committed": blind,
            "streetCommitted": blind,
            "folded": False,
            "holeCards": hole_cards[index],
        })
    return {
        "street": "preflop",
        "deck": deck[deal_index:],
        "board": [],
        "players": players,
        "pot": small_blind + big_blind,
        "currentBet": big_blind,
        "bigBlind": big_blind,
        "minRaise": big_blind,
        "raisesThisRound": 0,
        "actedThisRound": [False] * seat_count,
        "canRaise": [True] * seat_count,
        "currentPlayer": button if seat_count == 2 else 3 % seat_count,
        "button": button,
    }


def deal_next_street(state: dict) -> dict:
    street = state["street"]
    to_deal = 3 if street == "preflop" else 1 if street in ("flop", "turn") else 0
    if to_deal == 0:
        return {**state, "street": "showdown"} if street == "river" else state
    next_street = "flop" if street == "preflop" else "turn" if street == "flop" else "river"
    players = [{**player, "streetCommitted": 0} for player in state["players"]]
    return {
        **state,
        "street": next_street,
        "players": players,
        "board": [*state["board"], *state["deck"][:to_deal]],
        "deck": state["deck"][to_deal:],
        "currentBet": 0,
        "minRaise": state["bigBlind"],
        "raisesThisRound": 0,
        "actedThisRound": [False] * len(players),
        "canRaise": [not p["folded"] and p["stack"] > 0 for p in state["players"]],
        "currentPlayer": _next_eligible_player(players, state["button"]),
    }


def is_betting_round_complete(state: dict) -> bool:
    players = state["players"]
    active = [p for p in players if not p["folded"]]
    if len(active) <= 1:
        return True
    able = [p for p in active if p["stack"] > 0]
    if len(able) <= 1:
        return all(p["streetCommitted"] >= state["currentBet"] for p in able)
    return all(p["stack"] == 0 or p["streetCommitted"] == state["currentBet"] for p in active) and all(
        acted or players[i]["folded"] or players[i]["stack"] == 0 for i, acted in enumerate(state["actedThisRound"])
    )


def legal_actions(state: dict, player_index: int | None = None) -> list[dict]:
    if player_index is None:
        player_index = state["currentPlayer"]
    players = state["players"]
    player = players[player_index] if 0 <= player_index < len(players) else None
    if (state["street"] == "showdown" or player is None or player["folded"] or player["stack"] <= 0
            or is_betting_round_complete(state)):
        return []
    to_call = max(0, state["currentBet"] - player["streetCommitted"])
    can_bet = any(i != player_index and not p["folded"] and p["stack"] > 0 for i, p in enumerate(players))
    if not can_bet and to_call == 0:
        return []
    actions = [{"type": "fold"}]
    actions.append({"type": "check"} if to_call == 0 else {"type": "call", "amount": min(to_call, player["stack"])})
    if (can_bet and state["canRaise"][player_index] is not False
            and state["raisesThisRound"] < MAX_RAISES_PER_ROUND and player["stack"] > to_call):
        actions.append({"type": "raise", "amount": min(player["stack"], to_call + state["minRaise"])})
    return actions


def apply_action(state: dict, action: dict) -> dict:
    if not isinstance(action, dict) or any(key not in ("type", "amount") for key in action):
        raise ValueError("Invalid action")
    current = state["currentPlayer"]
    players = state["players"]
    if not 0 <= current < len(players):
        raise ValueError("No current player")
    player = players[current]
    if not any(c["type"] == action.get("type") and c.get("amount") == action.get("amount") for c in legal_actions(state)):
        raise ValueError(f"Illegal action: {action.get('type')}")
    kind = action["type"]
    to_call = max(0, state["currentBet"] - player["streetCommitted"])
    contribution = 0
    current_bet = state["currentBet"]
    min_raise = state["minRaise"]
    raises = state["raisesThisRound"]
    if kind == "call":
        contribution = min(to_call, player["stack"])
    if kind == "raise":
        contribution = action.get("amount") or 0
        new_bet = player["streetCommitted"] + contribution
        raise_size = new_bet - current_bet
        if raise_size < min_raise and contribution != player["stack"]:
            raise ValueError("Raise is below the minimum")
        current_bet = new_bet
        if raise_size >= min_raise:
            min_raise = raise_size
        raises += 1
    new_players = [
        p if index != current else {
            **p,
            "stack": p["stack"] - contribution,
            "committed": p["committed"] + contribution,
            "streetCommitted": p["streetCommitted"] + contribution,
            "folded": kind == "fold",
        }
        for index, p in enumerate(players)
    ]
    if kind == "raise" and current_bet > state["currentBet"] and current_bet - state["currentBet"] >= state["minRaise"]:
        can_raise = [index != current and not p["folded"] and p["stack"] > 0 for index, p in enumerate(players)]
    elif kind == "raise":
        can_raise = [
            index != current and not p["folded"] and p["stack"] > 0 and bool(
                state["canRaise"][index] or p["streetCommitted"] == 0
                or current_bet - p["streetCommitted"] >= state["minRaise"])
            for index, p in enumerate(players)
        ]
    else:
        can_raise = [False if index == current else allowed for index, allowed in enumerate(state["canRaise"])]
    still_in = sum(1 for p in new_players if not p["folded"])
    return {
        **state,
        "street": "showdown" if kind == "fold" and still_in == 1 else state["street"],
        "players": new_players,
        "pot": state["pot"] + contribution,
        "currentBet": current_bet,
        "minRaise": min_raise,
        "raisesThisRound": raises,
        "actedThisRound": [True if index == current else acted for index, acted in enumerate(state["actedThisRound"])],
        "canRaise": can_raise,
        "currentPlayer": _next_eligible_player(new_players, current),
    }


def showdown(state: dict, eligible_players=None) -> list[int]:
    eligible = set(eligible_players) if eligible_players is not None else None
    active = [index for index, p in enumerate(state["players"])
              if not p["folded"] and (eligible is None or index in eligible)]
    if len(active) <= 1:
        return active
    if len(state["board"]) != 5:
        raise ValueError("Showdown requires a five-card board")
    values = [(index, evaluate_hand([*state["players"][index]["holeCards"], *state["board"]])) for index in active]
    best = values[0][1]
    for _, value in values[1:]:
        if compare_hand_values(value, best) > 0:
            best = value
    return [index for index, value in values if compare_hand_values(value, best) == 0]


# --- Side pots and settlement ------------------------------------------------------------------------------


def build_side_pots(contributions: list[dict]) -> list[dict]:
    if not contributions:
        raise ValueError("At least one contribution is required")
    total = 0
    for c in contributions:
        amount = c["amount"]
        if not isinstance(amount, int) or amount < 0 or amount > MAX_SAFE_INTEGER - total:
            raise ValueError("Contributions and their total must be non-negative safe integers")
        total += amount
    levels = sorted({c["amount"] for c in contributions if c["amount"] > 0})
    pots = []
    previous = 0
    for level in levels:
        participants = [index for index, c in enumerate(contributions) if c["amount"] >= level]
        amount = (level - previous) * len(participants)
        if amount > 0:
            pots.append({"amount": amount,
                         "eligiblePlayers": [i for i in participants if not contributions[i]["folded"]]})
        previous = level
    return pots


def settle_side_pots(contributions: list[dict], winners_by_pot, button: int,
                     odd_chip_rule: str = "left-of-button") -> dict:
    if not isinstance(button, int) or not 0 <= button < len(contributions):
        raise ValueError("Button must identify a player")
    if odd_chip_rule not in ("left-of-button", "button-inclusive"):
        raise ValueError("Unsupported odd-chip rule")
    pots = build_side_pots(contributions)
    if len(pots) != len(winners_by_pot):
        raise ValueError("Every side pot needs a winner list")
    payouts = [0] * len(contributions)
    first = 1 if odd_chip_rule == "left-of-button" else 0
    order = [(button + first + offset) % len(contributions) for offset in range(len(contributions))]
    for pot_index, pot in enumerate(pots):
        winners = list(dict.fromkeys(winners_by_pot[pot_index]))
        if any(w not in pot["eligiblePlayers"] for w in winners):
            raise ValueError(f"Side pot {pot_index} has an ineligible winner")
        if not winners:
            raise ValueError(f"Side pot {pot_index} has no eligible winner")
        share = pot["amount"] // len(winners)
        remainder = pot["amount"] - share * len(winners)
        for w in winners:
            payouts[w] += share
        for player in order:
            if remainder == 0:
                break
            if player in winners:
                payouts[player] += 1
                remainder -= 1
    return {"pots": pots, "payouts": payouts}


def settle_hand(state: dict) -> list[int]:
    """Payouts for a finished hand, side pots included (as the TypeScript table simulator settles them)."""
    contributions = [{"amount": p["committed"], "folded": p["folded"]} for p in state["players"]]
    winners = [showdown(state, pot["eligiblePlayers"]) for pot in build_side_pots(contributions)]
    return settle_side_pots(contributions, winners, state["button"])["payouts"]
