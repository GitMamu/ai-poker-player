import { describe, expect, it, vi } from "vitest";

vi.mock("./simulate.js", () => ({ simulateHand: vi.fn() }));

import { benchmarkHeadsUp } from "./benchmark.js";
import { checkOrCallAgent, randomAgent } from "./index.js";
import { simulateHand } from "./simulate.js";

describe("benchmark seed batches", () => {
  it("uses distinct 32-bit seeds across safe-integer and 32-bit boundaries", () => {
    vi.mocked(simulateHand).mockClear();
    const result = benchmarkHeadsUp([checkOrCallAgent, randomAgent], 3, Number.MAX_SAFE_INTEGER);
    expect(result.seed).toBe(Number.MAX_SAFE_INTEGER);
    expect(vi.mocked(simulateHand).mock.calls.map((call) => call[1]))
      .toEqual([4294967295, 4294967295, 0, 0, 1, 1]);
  });

  it("rejects unsafe seeds, repeated seed ranges, and invalid targets", () => {
    const agents = [checkOrCallAgent, randomAgent] as const;
    expect(() => benchmarkHeadsUp(agents, 2, Number.MAX_SAFE_INTEGER + 1)).toThrow("safe integer");
    expect(() => benchmarkHeadsUp(agents, 2 ** 32 + 1, 42)).toThrow("between 1 and 2^32");
    expect(() => benchmarkHeadsUp(agents, 2, 42, Number.NaN)).toThrow("finite and positive");
    expect(() => benchmarkHeadsUp(agents, 2, 42, Number.POSITIVE_INFINITY)).toThrow("finite and positive");
  });
});
