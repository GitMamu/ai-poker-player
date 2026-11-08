import { describe, expect, it } from "vitest";
import { buildSidePots, settleSidePots } from "./settlement.js";

describe("settlement validation", () => {
  it("rejects malformed contributions and buttons", () => {
    expect(() => buildSidePots([{ amount: -1, folded: false }])).toThrow();
    expect(() => settleSidePots([{ amount: 2, folded: false }], [[0]], 2)).toThrow();
    expect(() => buildSidePots([{ amount: Number.MAX_SAFE_INTEGER + 1, folded: false }])).toThrow("safe integers");
    expect(() => buildSidePots([
      { amount: Number.MAX_SAFE_INTEGER, folded: false },
      { amount: 1, folded: false }
    ])).toThrow("safe integers");
    expect(buildSidePots([{ amount: Number.MAX_SAFE_INTEGER, folded: false }])[0].amount)
      .toBe(Number.MAX_SAFE_INTEGER);
  });

  it("deduplicates repeated winner indexes before splitting", () => {
    const result = settleSidePots(
      [{ amount: 3, folded: false }, { amount: 3, folded: false }],
      [[0, 0, 1]],
      0
    );
    expect(result.payouts).toEqual([3, 3]);
  });

  it("rejects ineligible winners rather than silently changing the payout", () => {
    const contributions = [
      { amount: 5, folded: false },
      { amount: 3, folded: false },
      { amount: 3, folded: true }
    ];
    expect(() => settleSidePots(contributions, [[0, 2], [0]], 0)).toThrow("ineligible winner");
    expect(() => settleSidePots(contributions, [[0, 1], [0, 1]], 0)).toThrow("ineligible winner");
    expect(() => settleSidePots(contributions, [[0, 3], [0]], 0)).toThrow("ineligible winner");
    expect(settleSidePots(contributions, [[0, 1], [0]], 0).payouts).toEqual([7, 4, 0]);
  });
});
