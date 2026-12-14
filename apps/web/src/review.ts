import { legalActions, type Action, type Card, type GameEvent, type GameState, type Street } from "@ai-poker/poker-engine";
import type { BotReason } from "@ai-poker/agents";
import { readReason } from "./botReason.js";
import { readLlmWords, type LlmWords } from "./llm/llmMove.js";
import { potOddsNeeded } from "./odds.js";
import { replayEvents } from "./replay.js";

/**
 * Hand review: for every player decision in a recorded hand, the facts that were true at that
 * moment. Pure data in, data out. It only reads the event log (rebuilt with the engine), so the
 * numbers shown in the review can never drift from what actually happened.
 */
export type DecisionRecord = Readonly<{
  /** Index of the action event in the event list. */
  eventIndex: number;
  playerIndex: number;
  playerId: string;
  actor: "bot" | "human";
  street: Street;
  action: Action;
  /** Chips in the pot before the action. */
  pot: number;
  /** Chips this player had to put in to call (0 when checking was free). */
  toCall: number;
  /**
   * An opponent had really bet or raised: a call costs chips and the bet is more than the forced
   * big blind. Before the flop, owing the rest of the big blind is not facing a bet.
   */
  facingBet: boolean;
  /** Share of the final pot a call must win to break even: toCall / (pot + toCall). */
  potOddsNeeded: number;
  holeCards: readonly Card[];
  board: readonly Card[];
  /** Opponents still in the hand, not counting this player. */
  opponents: number;
  /** Why a bot chose this move, as it recorded it (see botReason.ts). Missing for people and for hands saved without reasons. */
  reason?: BotReason;
  /** What the language model said with this move: its reason and table talk (roadmap 5.3). */
  llm?: LlmWords;
}>;

/**
 * An opponent has really bet or raised: a call costs chips and the bet is more than the forced big blind.
 * Before the flop, owing the rest of the big blind is not facing a bet.
 */
export function isRealBet(game: GameState, toCall: number): boolean {
  return toCall > 0 && (game.street === "preflop" ? game.currentBet > game.bigBlind : game.currentBet > 0);
}

/** The decision whose action is the event shown at 1-based replay `position`, if that step is a decision. */
export function decisionAt(decisions: readonly DecisionRecord[], position: number): DecisionRecord | undefined {
  return decisions.find((decision) => decision.eventIndex === position - 1);
}

/**
 * Lists every player action in the hand with the state it was taken in. Stops at the first
 * event that cannot be replayed, so a damaged history still shows the decisions before it.
 */
export function reviewHand(events: readonly GameEvent[]): DecisionRecord[] {
  const records: DecisionRecord[] = [];
  for (let eventIndex = 1; eventIndex < events.length; eventIndex += 1) {
    const entry = events[eventIndex]!;
    if (entry.type !== "action") continue;
    const payload = entry.payload as { actor?: unknown; action?: Action };
    if (!payload?.action) break;
    let before;
    try {
      before = replayEvents(events.slice(0, eventIndex)).game;
    } catch {
      break;
    }
    const playerIndex = before.currentPlayer;
    const player = before.players[playerIndex];
    if (!player || (entry.payload as { playerId?: unknown }).playerId !== player.id) break;
    const legal = legalActions(before, playerIndex);
    // Same rule as applyAction: the type and the amount must both be a legal entry.
    const chosen = payload.action;
    if (entry.eventSchemaVersion !== events[0]!.eventSchemaVersion ||
      !legal.some((action) => action.type === chosen.type && action.amount === chosen.amount)) break;
    const call = legal.find((action) => action.type === "call");
    const toCall = call?.amount ?? 0;
    const reason = payload.actor === "bot" ? readReason(payload) : undefined;
    const llm = payload.actor === "bot" ? readLlmWords(payload) : undefined;
    records.push({
      eventIndex,
      playerIndex,
      playerId: player.id,
      actor: payload.actor === "bot" ? "bot" : "human",
      street: before.street,
      action: payload.action,
      pot: before.pot,
      toCall,
      facingBet: isRealBet(before, toCall),
      potOddsNeeded: potOddsNeeded(before.pot, toCall),
      holeCards: player.holeCards,
      board: before.board,
      opponents: before.players.filter((other, index) => index !== playerIndex && !other.folded).length,
      ...(reason ? { reason } : {}),
      ...(llm ? { llm } : {})
    });
  }
  return records;
}
