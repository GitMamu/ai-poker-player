import { describe, expect, it } from "vitest";
import { settleSidePots } from "./settlement.js";

describe("side-pot settlement", () => {
  it("keeps all chips in the system and handles an odd chip", () => {
    const result = settleSidePots(
      [
        { amount: 5, folded: false },
        { amount: 5, folded: false },
        { amount: 3, folded: false }
      ],
      [[0, 1], [0, 1]],
      0
    );
    expect(result.pots.map((pot) => pot.amount)).toEqual([9, 4]);
    expect(result.payouts).toEqual([7, 6, 0]);
    expect(result.payouts.reduce((sum, payout) => sum + payout, 0)).toBe(13);
  });

  it("excludes folded players from eligibility but keeps their contribution in the pot", () => {
    const result = settleSidePots(
      [
        { amount: 10, folded: true },
        { amount: 10, folded: false },
        { amount: 4, folded: false }
      ],
      [[1], [1]],
      1
    );
    expect(result.pots[0].eligiblePlayers).toEqual([1, 2]);
    expect(result.payouts).toEqual([0, 24, 0]);
  });
});
