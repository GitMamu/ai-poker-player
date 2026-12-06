import { describe, expect, it } from "vitest";
import { DEFAULT_STACK } from "@ai-poker/poker-engine";
import { evaluateMirroredMatchup } from "./evaluate.js";
import { aggressiveAgent, checkOrCallAgent, conservativeAgent, probabilityAwareAgent, randomAgent } from "./index.js";
import { simulateHand } from "./simulate.js";
import { compareOnTable, evaluateTable, simulateTableHand } from "./table.js";

const bots = [randomAgent, checkOrCallAgent, conservativeAgent, aggressiveAgent, probabilityAwareAgent];

describe("table hands", () => {
  it("conserve chips and finish at every seat count, including all-ins", () => {
    for (let seats = 2; seats <= 8; seats += 1) {
      for (let seed = 1; seed <= 60; seed += 1) {
        const agents = Array.from({ length: seats }, (_, index) => bots[(seed + index) % bots.length]!);
        const hand = simulateTableHand(agents, seed);
        expect(hand.finalState.street).toBe("showdown");
        expect(hand.netChips.reduce((sum, value) => sum + value, 0)).toBe(0);
        for (const net of hand.netChips) expect(net).toBeGreaterThanOrEqual(-DEFAULT_STACK);
      }
    }
  });

  it("are deterministic from the seed", () => {
    const agents = [randomAgent, aggressiveAgent, randomAgent, conservativeAgent];
    expect(simulateTableHand(agents, 77)).toEqual(simulateTableHand(agents, 77));
  });

  it("match the heads-up simulator at two seats", () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const table = simulateTableHand([randomAgent, aggressiveAgent], seed);
      const headsUp = simulateHand([randomAgent, aggressiveAgent], seed);
      expect(table.netChips).toEqual(headsUp.finalStacks.map((stack) => stack - DEFAULT_STACK));
    }
  });
});

describe("table evaluation", () => {
  it("is half of a mirrored heads-up matchup's chips per deal at two seats", () => {
    const table = evaluateTable(probabilityAwareAgent, [randomAgent], 4242, 200);
    const mirrored = evaluateMirroredMatchup(probabilityAwareAgent, randomAgent, 4242, 200);
    expect(table.hands).toBe(400);
    expect(table.meanChipsPerHand).toBeCloseTo(mirrored.meanAgentANetChipsPerDeal / 2, 10);
  });

  it("gives zero to a bot playing copies of itself, since every seat is played once", () => {
    const result = evaluateTable(randomAgent, [randomAgent, randomAgent], 9, 20);
    // Same agent everywhere: rotating the line-up changes nothing, so each deal sums every seat's result.
    expect(result.meanChipsPerHand).toBeCloseTo(0, 10);
  });

  it("compares two candidates on the same deals: a bot against itself gains exactly zero", () => {
    const same = compareOnTable(aggressiveAgent, aggressiveAgent, [randomAgent, conservativeAgent], 55, 30);
    expect(same.meanGainPerHand).toBe(0);
    expect(same.confidence95GainPerHand).toEqual([0, 0]);
  });

  it("gives the gain as the difference of the two candidates' table results", () => {
    const field = [checkOrCallAgent, checkOrCallAgent];
    const gain = compareOnTable(probabilityAwareAgent, randomAgent, field, 300, 40);
    const a = evaluateTable(probabilityAwareAgent, field, 300, 40).meanChipsPerHand;
    const b = evaluateTable(randomAgent, field, 300, 40).meanChipsPerHand;
    expect(gain.meanGainPerHand).toBeCloseTo(a - b, 10);
    expect(gain.seats).toBe(3);
  });

  it("rejects bad tables and seed ranges", () => {
    expect(() => evaluateTable(randomAgent, [], 1, 10)).toThrow("2 to 8 seats");
    expect(() => evaluateTable(randomAgent, Array(8).fill(randomAgent), 1, 10)).toThrow("2 to 8 seats");
    expect(() => evaluateTable(randomAgent, [randomAgent], 1, 1)).toThrow("at least 2");
    expect(() => evaluateTable(randomAgent, [randomAgent], Number.MAX_SAFE_INTEGER, 2)).toThrow("safe integers");
    expect(() => compareOnTable(randomAgent, randomAgent, [], 1, 10)).toThrow("2 to 8 seats");
  });
});
