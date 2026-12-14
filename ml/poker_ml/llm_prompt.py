"""The language model's move prompt in Python, for the self-play loop (ml/llm/loop.py, roadmap 5 step 8).

The Python twin of describeSeat, moveWords and parseMove in apps/web/src/speedTest/prompt.ts and of the table-talk
lines in apps/web/src/llm/tasks.ts. The model was trained on the TypeScript text, so this must give the same text
character for character: ml/tests/test_llm_prompt.py checks it against ml/fixtures/llm-prompt-v1.json, which the
TypeScript writes (npm run llm:py-fixtures).
"""

from __future__ import annotations

import re

from . import engine

SYSTEM_PROMPT = "You are a poker player. You only answer with one legal move and a short reason."
TALK_PREFIX = "Says: "

TALK_LINES = {
    "bet": [
        "Let's make this interesting.", "I'll put some chips in.", "Your move.", "Let's see if you like this.",
        "I think I'll lead here.", "Chips in the middle.", "This one feels right.", "Time to build a pot.",
        "I'm not giving you a free card.", "Bet. Keep up if you can.",
    ],
    "raise": [
        "I'll raise, that bet doesn't scare me.", "Make it more.", "Raise. Are you sure about your hand?",
        "Not so fast.", "I'll take the lead from here.", "You're going to have to pay for that.",
        "I like my chances.", "Raising. Your turn to think.", "That's not enough, let's go bigger.",
        "Bold bet. Bolder raise.",
    ],
    "call": [
        "I'll call.", "I'll see what you've got.", "Fine, I'm in.", "Let's see the next card.", "I'm not going anywhere.",
        "Call. I'm curious.", "You won't push me off this one.", "I'll pay to find out.", "Sure, I'll come along.",
        "Calling. Let's keep it going.",
    ],
    "check": [
        "Check.", "I'll check to you.", "Nothing from me.", "Your turn.", "Let's slow down.", "Check. Do what you like.",
        "I'll wait and see.", "No bet from me.", "Free card for both of us?", "Checking. I'm patient.",
    ],
    "fold": [
        "Take it.", "Not this time.", "It's yours.", "I'll let this one go.", "Good bet, I'm out.", "I fold. Enjoy the pot.",
        "You win this one.", "Too rich for me.", "I'll save my chips for later.", "Fine, I'm out.",
    ],
}

_RANK_LABEL = {11: "J", 12: "Q", 13: "K", 14: "A"}


def card_label(card: dict) -> str:
    """"AS", "10H": the engine's cardLabel."""
    return f"{_RANK_LABEL.get(card['rank'], str(card['rank']))}{card['suit'][0].upper()}"


def move_words(action: dict, state: dict) -> str:
    """A move as players say it: the engine calls an opening bet a raise, players call it a bet."""
    if action["type"] == "raise":
        return f"{'bet' if state['currentBet'] == 0 else 'raise'} {action['amount']}"
    return f"call {action['amount']}" if action["type"] == "call" else action["type"]


def history_line(state: dict, seat: int, action: dict) -> str:
    """One entry of "Moves so far", written before the move is applied."""
    return f"{state['street']}: player {seat + 1} {move_words(action, state)}"


def describe_seat(state: dict, seat: int, history: list[str]) -> str:
    """What the seat may see. Another player's hole cards are never included."""
    me = state["players"][seat]
    to_call = max(0, state["currentBet"] - me["streetCommitted"])
    legal = ", ".join(move_words(action, state) for action in engine.legal_actions(state, seat))
    board = " ".join(card_label(card) for card in state["board"]) if state["board"] else "none yet"
    return "\n".join([
        f"You are player {seat + 1} in a fixed-limit Texas Hold'em hand with {len(state['players'])} players.",
        f"Your cards: {' '.join(card_label(card) for card in me['holeCards'])}.",
        f"Board: {board} ({state['street']}).",
        f"Pot: {state['pot']}. Your stack: {me['stack']}. Cost to call: {to_call}.",
        f"Moves so far: {'; '.join(history) if history else 'none'}.",
        f"Legal moves: {legal}.",
        "Answer with one legal move on the first line, then one short sentence saying why.",
    ])


_MOVE = re.compile(r"\b(fold(?:s|ing)?|check(?:s|ing)?|call(?:s|ing)?|rais(?:e|es|ing)|bet(?:s|ting)?)\b")


def parse_move(answer: str, legal: list[dict]) -> dict | None:
    """The move on the answer's first line, if it is legal here (the game's parseMove), else None."""
    first_line = answer.strip().split("\n")[0].lower()
    match = _MOVE.search(first_line)
    if not match:
        return None
    word = match.group(1)
    kind = "raise" if word.startswith("bet") or word.startswith("rais") else re.sub(r"(s|ing)$", "", word)
    return next((action for action in legal if action["type"] == kind), None)


def fallback_action(legal: list[dict]) -> dict:
    """The game's fallback for an answer without a legal move: check, else fold."""
    return next((a for a in legal if a["type"] == "check"), None) or next((a for a in legal if a["type"] == "fold"), legal[0])


def talk_move(action: dict, state: dict) -> str:
    """The TALK_LINES key for a move: bet, raise, call, check or fold."""
    return move_words(action, state).split(" ")[0]


def talk_line(move: str, pick: int) -> str:
    lines = TALK_LINES[move]
    return lines[abs(int(pick)) % len(lines)]
