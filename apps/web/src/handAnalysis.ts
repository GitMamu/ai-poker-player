import type { ArchivedHand } from "./handArchive.js";
import { coachHand, type CoachedDecision } from "./coach.js";
import type { HelperInput } from "./odds.js";
import { summarizeHand } from "./stats.js";

/** Equities are stored with this many decimals: precise enough for the coach, small in storage. */
export const EQUITY_DIGITS = 4;

export const roundEquity = (value: number): number => Number(value.toFixed(EQUITY_DIGITS));

/** The odds questions to ask for a hand, one per decision of yours, or null if the hand cannot be read. */
export function analysisInputs(hand: ArchivedHand): HelperInput[] | null {
  const summary = summarizeHand(hand);
  if (!summary) return null;
  return summary.decisions.map((decision) => ({
    hole: decision.holeCards,
    board: decision.board,
    opponents: decision.opponents,
    seed: summary.seed
  }));
}

/** The newest readable hand that still has no equities (and is not in `skip`), with the odds questions to ask for it. */
export function nextToAnalyze(
  archive: readonly ArchivedHand[],
  skip: ReadonlySet<string> = new Set()
): Readonly<{ hand: ArchivedHand; inputs: HelperInput[] }> | null {
  for (let index = archive.length - 1; index >= 0; index -= 1) {
    const hand = archive[index]!;
    if (hand.equities !== undefined || skip.has(hand.id)) continue;
    const inputs = analysisInputs(hand);
    if (inputs) return { hand, inputs };
  }
  return null;
}

/** Your decisions in a saved hand with the coach's verdicts, or null while the hand has no equities yet. */
export function coachedHand(hand: ArchivedHand): CoachedDecision[] | null {
  const summary = summarizeHand(hand);
  if (!summary || !hand.equities || hand.equities.length !== summary.decisions.length) return null;
  return coachHand(summary.decisions, hand.equities);
}
