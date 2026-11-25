import { describe, expect, it } from "vitest";
import type { Action } from "@ai-poker/poker-engine";
import { BLUFF_SHARE, FOLD_MARGIN, VERDICT_MARGIN, callValue, coachDecision, coachHand, summarizeCoached } from "./coach.js";
import { potOddsNeeded } from "./odds.js";
import type { DecisionRecord } from "./review.js";

function decision(action: Action, pot: number, toCall: number, opponents = 1): DecisionRecord {
  return {
    eventIndex: 1, playerIndex: 0, playerId: "button", actor: "human", street: "river", action, pot, toCall,
    facingBet: toCall > 0, potOddsNeeded: potOddsNeeded(pot, toCall), holeCards: [], board: [], opponents
  };
}

describe("coach", () => {
  it("values a call as equity x (pot + call) - call", () => {
    expect(callValue(10, 5, 0.5)).toBeCloseTo(2.5, 12);
    // Exactly at the pot odds a call is worth nothing: 5 / (10 + 5).
    expect(callValue(10, 5, 5 / 15)).toBeCloseTo(0, 12);
    expect(callValue(10, 5, 0)).toBe(-5);
  });

  it("calls a fold a mistake when the call clearly paid off, and prices it in chips", () => {
    // Pot 10, call 5 needs 33%. With 60% the call was worth 0.6 x 15 - 5 = 4 chips.
    const result = coachDecision(decision({ type: "fold" }, 10, 5), 0.6);
    expect(result.verdict).toBe("mistake");
    expect(result.chipsLost).toBeCloseTo(4, 12);
    expect(result.freeFold).toBe(false);
  });

  it("calls a fold good when the odds were against calling", () => {
    const result = coachDecision(decision({ type: "fold" }, 10, 5), 0.1);
    expect(result).toMatchObject({ verdict: "good", chipsLost: 0 });
  });

  it("calls a call a mistake when the odds were clearly against it, and good when they were for it", () => {
    const bad = coachDecision(decision({ type: "call", amount: 5 }, 10, 5), 0.1);
    expect(bad.verdict).toBe("mistake");
    expect(bad.chipsLost).toBeCloseTo(-callValue(10, 5, 0.1), 12);
    expect(bad.chipsLost).toBeGreaterThan(0);
    expect(coachDecision(decision({ type: "call", amount: 5 }, 10, 5), 0.6)).toMatchObject({ verdict: "good", chipsLost: 0 });
  });

  it("calls a call close, not a mistake, when equity is within 5 points of the pot odds", () => {
    const needed = 5 / 15;
    for (const equity of [needed - VERDICT_MARGIN, needed, needed + VERDICT_MARGIN]) {
      expect(coachDecision(decision({ type: "call", amount: 5 }, 10, 5), equity).verdict).toBe("close");
    }
    expect(coachDecision(decision({ type: "call", amount: 5 }, 10, 5), needed - VERDICT_MARGIN - 0.001).verdict).toBe("mistake");
    expect(coachDecision(decision({ type: "call", amount: 5 }, 10, 5), needed + VERDICT_MARGIN + 0.001).verdict).toBe("good");
  });

  it("is stricter before blaming a fold: equity must beat the pot odds by 15 points, since a bettor holds more than a random hand", () => {
    const needed = 5 / 15;
    expect(FOLD_MARGIN).toBeGreaterThan(VERDICT_MARGIN);
    // Folding with equity up to 15 points over the pot odds is "close", not a mistake.
    for (const equity of [needed - VERDICT_MARGIN, needed, needed + 0.1, needed + FOLD_MARGIN]) {
      expect(coachDecision(decision({ type: "fold" }, 10, 5), equity).verdict).toBe("close");
    }
    expect(coachDecision(decision({ type: "fold" }, 10, 5), needed + FOLD_MARGIN + 0.001).verdict).toBe("mistake");
    expect(coachDecision(decision({ type: "fold" }, 10, 5), needed - VERDICT_MARGIN - 0.001).verdict).toBe("good");
    // The same equity is a mistake to call away but not to fold: a fold is blamed later than a call.
    const equity = needed - VERDICT_MARGIN - 0.01;
    expect(coachDecision(decision({ type: "call", amount: 5 }, 10, 5), equity).verdict).toBe("mistake");
    expect(coachDecision(decision({ type: "fold" }, 10, 5), needed + 0.1).verdict).toBe("close");
  });

  it("flags folding when checking was free, with the pot share it gave up", () => {
    const result = coachDecision(decision({ type: "fold" }, 12, 0), 0.5);
    expect(result).toMatchObject({ verdict: "mistake", freeFold: true });
    expect(result.chipsLost).toBeCloseTo(6, 12);
    expect(coachDecision(decision({ type: "fold" }, 12, 0), 0).chipsLost).toBe(0);
  });

  it("never judges a check", () => {
    for (const equity of [0, 0.5, 1]) expect(coachDecision(decision({ type: "check" }, 10, 0), equity).verdict).toBe("good");
  });

  it("calls a raise a bluff below 80% of your fair share, and good at or above it", () => {
    const headsUp = BLUFF_SHARE / 2;
    expect(coachDecision(decision({ type: "raise", amount: 4 }, 10, 0), headsUp - 0.01).verdict).toBe("bluff");
    expect(coachDecision(decision({ type: "raise", amount: 4 }, 10, 0), headsUp).verdict).toBe("good");
    // With three opponents the fair share is 25%, so the bluff line is 20%.
    expect(coachDecision(decision({ type: "raise", amount: 4 }, 10, 0, 3), 0.19).verdict).toBe("bluff");
    expect(coachDecision(decision({ type: "raise", amount: 4 }, 10, 0, 3), 0.21).verdict).toBe("good");
    // A bluff is not a mistake: it costs nothing in the summary.
    expect(coachDecision(decision({ type: "raise", amount: 4 }, 10, 0), 0).chipsLost).toBe(0);
  });

  it("rejects an equity outside zero to one", () => {
    for (const bad of [-0.1, 1.1, Number.NaN]) {
      expect(() => coachDecision(decision({ type: "check" }, 10, 0), bad)).toThrow("between zero and one");
    }
  });

  it("judges a whole hand and summarizes mistakes, bluffs and chips", () => {
    const decisions = [
      decision({ type: "raise", amount: 4 }, 3, 1), // bluff at 10%
      decision({ type: "fold" }, 10, 5), // mistake at 60%: 4 chips
      decision({ type: "check" }, 10, 0)
    ];
    const coached = coachHand(decisions, [0.1, 0.6, 0.5]);
    expect(coached.map((item) => item.verdict)).toEqual(["bluff", "mistake", "good"]);
    expect(summarizeCoached(coached)).toEqual({ decisions: 3, mistakes: 1, raises: 1, bluffs: 1, chipsLost: 4 });
    expect(() => coachHand(decisions, [0.1])).toThrow("exactly one equity");
    expect(summarizeCoached([])).toEqual({ decisions: 0, mistakes: 0, raises: 0, bluffs: 0, chipsLost: 0 });
  });
});
