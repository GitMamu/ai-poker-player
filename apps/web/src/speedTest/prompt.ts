import {
  applyAction,
  cardLabel,
  createHeadsUpGame,
  dealNextStreet,
  isBettingRoundComplete,
  legalActions,
  type Action,
  type GameState
} from "@ai-poker/poker-engine";

// The question the speed test asks: a real position from the engine, described only as its seat may see it,
// in the shape roadmap 5.3 plans for the language-model opponent.
export type Position = Readonly<{ state: GameState; seat: number; history: readonly string[] }>;

/** A move as players say it: the engine calls an opening bet a raise, players call it a bet. */
export function moveWords(action: Action, state: GameState): string {
  if (action.type === "raise") return `${state.currentBet === 0 ? "bet" : "raise"} ${action.amount}`;
  return action.type === "call" ? `call ${action.amount}` : action.type;
}

/** Plays the given moves from a seeded heads-up deal, dealing the next street whenever a betting round ends. */
export function playTo(seed: number, moves: readonly Action["type"][]): Position {
  let state = createHeadsUpGame(seed);
  const history: string[] = [];
  for (const type of moves) {
    const action = legalActions(state).find((candidate) => candidate.type === type);
    if (!action) throw new Error(`${type} is not legal here`);
    history.push(`${state.street}: player ${state.currentPlayer + 1} ${moveWords(action, state)}`);
    state = applyAction(state, action);
    if (isBettingRoundComplete(state)) state = dealNextStreet(state);
  }
  return { state, seat: state.currentPlayer, history };
}

/** The speed test's fixed position: seed 1, both players see the flop, then player 1 bets into the seat asked. */
export function speedTestPosition(): Position {
  return playTo(1, ["call", "check", "raise"]);
}

/** Describes what the seat may see. Another player's hole cards are never included. */
export function describeSeat({ state, seat, history }: Position): string {
  const me = state.players[seat];
  const toCall = Math.max(0, state.currentBet - me.streetCommitted);
  const legal = legalActions(state, seat).map((action) => moveWords(action, state)).join(", ");
  return [
    `You are player ${seat + 1} in a fixed-limit Texas Hold'em hand with ${state.players.length} players.`,
    `Your cards: ${me.holeCards.map(cardLabel).join(" ")}.`,
    `Board: ${state.board.length ? state.board.map(cardLabel).join(" ") : "none yet"} (${state.street}).`,
    `Pot: ${state.pot}. Your stack: ${me.stack}. Cost to call: ${toCall}.`,
    `Moves so far: ${history.length ? history.join("; ") : "none"}.`,
    `Legal moves: ${legal}.`,
    "Answer with one legal move on the first line, then one short sentence saying why."
  ].join("\n");
}

export const SYSTEM_PROMPT = "You are a poker player. You only answer with one legal move and a short reason.";

/**
 * Reads the move from the first line of the answer (the prompt asks for it there) and returns it if it is legal,
 * or null when the answer cannot be used. Common word forms count: "Raising", "calls", "I'll bet".
 */
export function parseMove(answer: string, legal: readonly Action[]): Action | null {
  const firstLine = answer.trim().split("\n")[0].toLowerCase();
  const word = firstLine.match(/\b(fold(?:s|ing)?|check(?:s|ing)?|call(?:s|ing)?|rais(?:e|es|ing)|bet(?:s|ting)?)\b/)?.[1];
  if (!word) return null;
  const type = word.startsWith("bet") ? "raise" : word.startsWith("rais") ? "raise" : word.replace(/(s|ing)$/, "");
  return legal.find((action) => action.type === type) ?? null;
}
