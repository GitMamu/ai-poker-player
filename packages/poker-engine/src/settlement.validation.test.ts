import { describe, expect, it } from "vitest";
import { buildSidePots, settleSidePots } from "./settlement.js";

describe("settlement validation", () => {
  it("rejects malformed contributions and buttons", () => {
    expect(() => buildSidePots([{ amount: -1, folded: false }])).toThrow();
    expect(() => settleSidePots([{ amount: 2, folded: false }], [[0]], 2)).toThrow();
  });

  it("deduplicates repeated winner indexes before splitting", () => {
    const result = settleSidePots(
      [{ amount: 3, folded: false }, { amount: 3, folded: false }],
      [[0, 0, 1]],
      0
    );
    expect(result.payouts).toEqual([3, 3]);
  });
});
