import { describe, expect, it } from "vitest";
import { archiveHand, type ArchivedHand } from "./handArchive.js";
import { analysisInputs, coachedHand, nextToAnalyze, roundEquity } from "./handAnalysis.js";
import { summarizeHand } from "./stats.js";
import { checkOrCall, foldWhenPossible, playHand } from "./testHands.js";

const saved = (seed: number, chooser = checkOrCall, opponent = "check-call"): ArchivedHand =>
  archiveHand(playHand(seed, 2, chooser), opponent, seed);
const damaged: ArchivedHand = { id: "bad", savedAt: 1, opponentId: "random", events: "{nope" };

describe("hand analysis", () => {
  it("asks one odds question per decision of yours, with your own cards and the board at that time", () => {
    const hand = saved(42);
    const decisions = summarizeHand(hand)!.decisions;
    const inputs = analysisInputs(hand)!;
    expect(inputs).toHaveLength(decisions.length);
    inputs.forEach((input, index) => {
      expect(input.hole).toEqual(decisions[index]!.holeCards);
      expect(input.board).toEqual(decisions[index]!.board);
      expect(input.opponents).toBe(1);
      expect(input.seed).toBe(42);
    });
    expect(analysisInputs(damaged)).toBeNull();
  });

  it("picks the newest readable hand without equities, and nothing once all have them", () => {
    const older = { ...saved(1), equities: [0.5, 0.5, 0.5, 0.5, 0.5] };
    const middle = saved(2);
    const newest = saved(3);
    expect(nextToAnalyze([older, middle, newest])!.hand.id).toBe(newest.id);
    expect(nextToAnalyze([older, middle, { ...newest, equities: [] }])!.hand.id).toBe(middle.id);
    expect(nextToAnalyze([older, damaged])).toBeNull();
    expect(nextToAnalyze([damaged])).toBeNull();
    expect(nextToAnalyze([])).toBeNull();
    expect(nextToAnalyze([older, middle, newest], new Set([newest.id]))!.hand.id).toBe(middle.id);
  });

  it("judges a saved hand once its equities are known, and not before", () => {
    const hand = saved(5, foldWhenPossible);
    expect(coachedHand(hand)).toBeNull();
    expect(coachedHand({ ...hand, equities: [0.5, 0.5] })).toBeNull();
    const coached = coachedHand({ ...hand, equities: [0.9] })!;
    expect(coached).toHaveLength(1);
    // Folding with 90% to win when the call only needed 25% is a mistake worth 0.9 x 4 - 1 chips.
    expect(coached[0]).toMatchObject({ verdict: "mistake", equity: 0.9 });
    expect(coached[0]!.chipsLost).toBeCloseTo(2.6, 12);
  });

  it("rounds equities to four decimals", () => {
    expect(roundEquity(0.123456789)).toBe(0.1235);
    expect(roundEquity(1)).toBe(1);
  });
});
