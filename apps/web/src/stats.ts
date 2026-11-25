import { deserializeEvents } from "@ai-poker/poker-engine";
import type { ArchivedHand } from "./handArchive.js";
import { replayEvents } from "./replay.js";
import { reviewHand, type DecisionRecord } from "./review.js";

/**
 * Your numbers, counted from saved hands. Pure: the same hands always give the same stats.
 * You are always seat 0 (the seat you play against the computer).
 */
export const YOUR_SEAT = 0;
export const RECENT_HANDS = 10;

export type HandSummary = Readonly<{
  id: string;
  savedAt: number;
  opponentId: string;
  /** Chips won or lost in the hand: what you were paid minus what you put in. */
  netChips: number;
  /** Your decisions in the hand, with the facts at the time. */
  decisions: readonly DecisionRecord[];
}>;

export type OpponentStats = Readonly<{ hands: number; wins: number; netChips: number }>;

export type Stats = Readonly<{
  hands: number;
  /** Saved hands that could not be read and were left out. */
  skipped: number;
  wins: number;
  losses: number;
  ties: number;
  netChips: number;
  /** Share of hands won (0 to 1); 0 when there are no hands. */
  winRate: number;
  chipsPerHand: number;
  decisions: number;
  folds: number;
  checks: number;
  calls: number;
  raises: number;
  /** Share of hands where you called or raised before the flop (0 to 1). */
  vpip: number;
  /** Share of hands where you raised before the flop (0 to 1). */
  pfr: number;
  /** Folds as a share of the times you faced a bet; null when you never did. */
  foldToBet: number | null;
  /** Raises per call; null when you never called. */
  aggression: number | null;
  byOpponent: Readonly<Record<string, OpponentStats>>;
  /** Newest first, at most RECENT_HANDS. */
  recent: readonly Pick<HandSummary, "id" | "savedAt" | "opponentId" | "netChips">[];
}>;

/** Reads one saved hand; null when it is damaged or not finished. */
export function summarizeHand(hand: ArchivedHand): HandSummary | null {
  try {
    const events = [...deserializeEvents(hand.events).events];
    const { game, settlement } = replayEvents(events);
    const you = game.players[YOUR_SEAT];
    if (!settlement || !you) return null;
    return {
      id: hand.id,
      savedAt: hand.savedAt,
      opponentId: hand.opponentId,
      netChips: (settlement.payouts[YOUR_SEAT] ?? 0) - you.committed,
      decisions: reviewHand(events).filter((decision) => decision.playerIndex === YOUR_SEAT)
    };
  } catch {
    return null;
  }
}

export function computeStats(archive: readonly ArchivedHand[]): Stats {
  const summaries: HandSummary[] = [];
  let skipped = 0;
  for (const hand of archive) {
    const summary = summarizeHand(hand);
    if (summary) summaries.push(summary);
    else skipped += 1;
  }

  let wins = 0;
  let losses = 0;
  let ties = 0;
  let netChips = 0;
  let folds = 0;
  let checks = 0;
  let calls = 0;
  let raises = 0;
  let facingBet = 0;
  let foldsFacingBet = 0;
  let vpipHands = 0;
  let pfrHands = 0;
  const byOpponent: Record<string, OpponentStats> = {};

  for (const summary of summaries) {
    if (summary.netChips > 0) wins += 1;
    else if (summary.netChips < 0) losses += 1;
    else ties += 1;
    netChips += summary.netChips;
    const before = byOpponent[summary.opponentId] ?? { hands: 0, wins: 0, netChips: 0 };
    byOpponent[summary.opponentId] = {
      hands: before.hands + 1,
      wins: before.wins + (summary.netChips > 0 ? 1 : 0),
      netChips: before.netChips + summary.netChips
    };
    let putMoneyIn = false;
    let raisedBefore = false;
    for (const decision of summary.decisions) {
      const type = decision.action.type;
      if (type === "fold") folds += 1;
      else if (type === "check") checks += 1;
      else if (type === "call") calls += 1;
      else raises += 1;
      if (decision.toCall > 0) {
        facingBet += 1;
        if (type === "fold") foldsFacingBet += 1;
      }
      if (decision.street === "preflop" && (type === "call" || type === "raise")) putMoneyIn = true;
      if (decision.street === "preflop" && type === "raise") raisedBefore = true;
    }
    if (putMoneyIn) vpipHands += 1;
    if (raisedBefore) pfrHands += 1;
  }

  const hands = summaries.length;
  return {
    hands,
    skipped,
    wins,
    losses,
    ties,
    netChips,
    winRate: hands === 0 ? 0 : wins / hands,
    chipsPerHand: hands === 0 ? 0 : netChips / hands,
    decisions: folds + checks + calls + raises,
    folds,
    checks,
    calls,
    raises,
    vpip: hands === 0 ? 0 : vpipHands / hands,
    pfr: hands === 0 ? 0 : pfrHands / hands,
    foldToBet: facingBet === 0 ? null : foldsFacingBet / facingBet,
    aggression: calls === 0 ? null : raises / calls,
    byOpponent,
    recent: summaries.slice(-RECENT_HANDS).reverse().map(({ id, savedAt, opponentId, netChips: net }) => ({ id, savedAt, opponentId, netChips: net }))
  };
}
