import { describe, expect, it } from "vitest";
import { benchmarkHeadsUp } from "./benchmark.js";
import { evaluateMirroredMatchup } from "./evaluate.js";
import { checkOrCallAgent, randomAgent } from "./index.js";

describe("mirrored matchup evaluation", () => {
  it("is deterministic and conserves the two-player chip result", () => {
    const first = evaluateMirroredMatchup(checkOrCallAgent, randomAgent, 42, 20);
    const second = evaluateMirroredMatchup(checkOrCallAgent, randomAgent, 42, 20);
    expect(first).toEqual(second);
    expect(first.mirroredHands).toBe(40);
    expect(first.agentANetChips + first.agentBNetChips).toBe(0);
    expect(first.agentAWins + first.agentBWins + first.ties).toBe(20);
    expect(first.averagePot).toBeGreaterThan(0);
    expect(first.standardDeviationAgentANetChipsPerDeal).toBeGreaterThanOrEqual(0);
    expect(first.confidence95AgentANetChipsPerDeal[0]).toBeLessThanOrEqual(first.meanAgentANetChipsPerDeal);
    expect(first.confidence95AgentANetChipsPerDeal[1]).toBeGreaterThanOrEqual(first.meanAgentANetChipsPerDeal);
  });

  it("benchmarks a seeded batch and reports the configured target", () => {
    const result = benchmarkHeadsUp([checkOrCallAgent, checkOrCallAgent], 10, 42, 1);
    expect(result.seed).toBe(42);
    expect(result.deals).toBe(10);
    expect(result.mirroredHands).toBe(20);
    expect(result.elapsedMs).toBeGreaterThanOrEqual(0);
    expect(result.mirroredHandsPerSecond).toBeGreaterThan(0);
    expect(result.meetsTarget).toBe(true);
  });
});
