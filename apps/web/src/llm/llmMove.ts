import {
  applyAction,
  createMultiwayGame,
  dealNextStreet,
  isBettingRoundComplete,
  legalActions,
  type Action,
  type GameEvent,
  type GameState
} from "@ai-poker/poker-engine";
import { describeSeat, moveWords, parseMove, SYSTEM_PROMPT } from "../speedTest/prompt.js";

/**
 * The game side of the language-model opponent (roadmap 5, step 7): the question it is asked, in the words it was
 * trained on, and the move read from its answer. Pure, so it is tested without a model.
 */

/** "preflop: player 1 call 1" lines for the moves of the hand so far, rebuilt from the hand's action events. */
export function handHistory(seed: number, seatCount: number, events: readonly GameEvent[]): string[] {
  let state = createMultiwayGame(seed, seatCount);
  const lines: string[] = [];
  for (const entry of events) {
    if (entry.type !== "action") continue;
    const { action } = entry.payload as { action: Action };
    lines.push(`${state.street}: player ${state.currentPlayer + 1} ${moveWords(action, state)}`);
    state = applyAction(state, action);
    if (state.street !== "showdown" && isBettingRoundComplete(state)) state = dealNextStreet(state);
  }
  return lines;
}

/** The chat the model gets: the same system prompt and position text as in its training data. */
export function llmMessages(state: GameState, seat: number, history: readonly string[]) {
  return [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: describeSeat({ state, seat, history }) }
  ];
}

export type LlmMove = Readonly<{ action: Action; reason: string; legal: boolean }>;

/**
 * The move on the answer's first line, if it is legal here, and the sentence after it. An answer without a legal
 * move becomes check, or fold when checking is not allowed, so the hand always goes on.
 */
export function moveFromAnswer(answer: string, legal: readonly Action[]): LlmMove {
  const [first = "", ...rest] = answer.trim().split("\n");
  const parsed = parseMove(first, legal);
  const fallback = legal.find((move) => move.type === "check") ?? legal.find((move) => move.type === "fold") ?? legal[0]!;
  return { action: parsed ?? fallback, reason: rest.join(" ").trim(), legal: parsed !== null };
}

/** Whether this position can be put to the model: it was trained on heads-up hands only. */
export const llmCanPlay = (state: GameState) => state.players.length === 2 && legalActions(state).length > 0;
