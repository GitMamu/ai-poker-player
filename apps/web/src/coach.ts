import type { DecisionRecord } from "./review.js";

/**
 * Coach: judges each of your decisions from two numbers, both from the recorded hand.
 *  - equity: your chance to win from your own cards against random hidden hands (see odds.ts);
 *  - needed: the share of the pot a call must win to break even (pot odds).
 * Pure: the same decision and equity always get the same verdict.
 *
 * It is an estimate, not a solver. Real opponents do not hold random cards, and it ignores bets
 * still to come, so it only calls a decision a mistake when the numbers are clearly against it, and it is
 * stricter before blaming a fold, because equity against random hands flatters your hand when
 * someone has bet.
 */

/** A call is judged only when equity and pot odds differ by more than this (5 percentage points). */
export const VERDICT_MARGIN = 0.05;
/**
 * A fold is called a mistake only when equity beats the pot odds by more than this (15 points).
 * Someone who bets usually holds better than a random hand, so equity against random hands is
 * too high exactly when you face a bet, and a fold needs a wider margin before it is blamed.
 */
export const FOLD_MARGIN = 0.15;
/** A raise with less than this share of your fair share of the pot (1 divided by players left) counts as a bluff. */
export const BLUFF_SHARE = 0.8;

export type Verdict = "good" | "close" | "mistake" | "bluff";

export type CoachedDecision = Readonly<{
  decision: DecisionRecord;
  equity: number;
  /** Pot odds: the share of the pot a call must win to break even (0 when checking was free). */
  needed: number;
  verdict: Verdict;
  /** A fold when checking was free. Always a mistake. */
  freeFold: boolean;
  /** Estimated chips lost on average against the better choice. 0 unless the verdict is a mistake. */
  chipsLost: number;
}>;

/** Average chips won by calling instead of folding: equity x (pot + call) - call. */
export function callValue(pot: number, toCall: number, equity: number): number {
  return equity * (pot + toCall) - toCall;
}

export function coachDecision(decision: DecisionRecord, equity: number): CoachedDecision {
  if (!Number.isFinite(equity) || equity < 0 || equity > 1) throw new Error("Equity must be between zero and one");
  const { action, pot, toCall, potOddsNeeded: needed } = decision;
  const base = { decision, equity, needed, freeFold: false, chipsLost: 0 };

  if (action.type === "raise") {
    const bluff = equity < BLUFF_SHARE / (decision.opponents + 1);
    return { ...base, verdict: bluff ? "bluff" : "good" };
  }
  if (action.type === "check") return { ...base, verdict: "good" };

  if (action.type === "fold" && toCall === 0) {
    return { ...base, verdict: "mistake", freeFold: true, chipsLost: equity * pot };
  }

  // A call or a fold against a bet: compare equity with the pot odds.
  const gap = equity - needed;
  const value = callValue(pot, toCall, equity);
  if (action.type === "fold") {
    if (gap > FOLD_MARGIN) return { ...base, verdict: "mistake", chipsLost: value };
    return { ...base, verdict: gap < -VERDICT_MARGIN ? "good" : "close" };
  }
  if (Math.abs(gap) <= VERDICT_MARGIN) return { ...base, verdict: "close" };
  return gap < 0 ? { ...base, verdict: "mistake", chipsLost: -value } : { ...base, verdict: "good" };
}

/** Judges a hand: one equity per decision, in the same order. */
export function coachHand(decisions: readonly DecisionRecord[], equities: readonly number[]): CoachedDecision[] {
  if (decisions.length !== equities.length) throw new Error("Each decision needs exactly one equity");
  return decisions.map((decision, index) => coachDecision(decision, equities[index]!));
}

export type CoachSummary = Readonly<{
  decisions: number;
  mistakes: number;
  raises: number;
  bluffs: number;
  chipsLost: number;
}>;

export function summarizeCoached(coached: readonly CoachedDecision[]): CoachSummary {
  let mistakes = 0;
  let raises = 0;
  let bluffs = 0;
  let chipsLost = 0;
  for (const item of coached) {
    if (item.verdict === "mistake") {
      mistakes += 1;
      chipsLost += item.chipsLost;
    }
    if (item.decision.action.type === "raise") raises += 1;
    if (item.verdict === "bluff") bluffs += 1;
  }
  return { decisions: coached.length, mistakes, raises, bluffs, chipsLost };
}
