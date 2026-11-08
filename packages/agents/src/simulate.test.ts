import { describe, expect, it } from "vitest";
import { checkOrCallAgent, randomAgent } from "./index.js";
import { simulateHand } from "./simulate.js";

describe("hand simulation", () => {
  it("plays a complete deterministic hand with serializable events", () => {
    const first = simulateHand([checkOrCallAgent, checkOrCallAgent], 42);
    const second = simulateHand([checkOrCallAgent, checkOrCallAgent], 42);
    expect(first).toEqual(second);
    expect(first.finalState.board).toHaveLength(5);
    expect(first.winnerIndexes.length).toBeGreaterThan(0);
    expect(first.payouts.reduce((sum, payout) => sum + payout, 0)).toBe(first.finalState.pot);
    expect(first.finalStacks.reduce((sum, stack) => sum + stack, 0)).toBe(400);
    expect(first.events.at(-1)?.type).toBe("hand-finished");
  });

  it("supports folds and records the winning seat", () => {
    const result = simulateHand([randomAgent, randomAgent], 7);
    expect(result.winnerIndexes.length).toBeGreaterThan(0);
    expect(result.events.length).toBeGreaterThan(1);
  });

  it("conserves chips across a deterministic seed corpus", () => {
    for (let seed = 0; seed < 100; seed += 1) {
      const result = simulateHand([randomAgent, checkOrCallAgent], seed);
      expect(result.finalStacks.reduce((sum, stack) => sum + stack, 0)).toBe(400);
      expect(result.finalStacks.every((stack) => stack >= 0)).toBe(true);
      expect(result.payouts.reduce((sum, payout) => sum + payout, 0)).toBe(result.finalState.pot);
    }
  });
});
