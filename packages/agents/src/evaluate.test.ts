import { describe, expect, it } from "vitest";
import { benchmarkHeadsUp } from "./benchmark.js";
import { evaluateDecisions, evaluateMirroredMatchup } from "./evaluate.js";
import { checkOrCallAgent, emptyTelemetry, randomAgent, type DecisionTelemetry } from "./index.js";
import { simulateHand } from "./simulate.js";

function addTelemetry(left: DecisionTelemetry, right: DecisionTelemetry): DecisionTelemetry {
  return {
    decisions: left.decisions + right.decisions,
    folds: left.folds + right.folds,
    checks: left.checks + right.checks,
    calls: left.calls + right.calls,
    raises: left.raises + right.raises
  };
}

describe("mirrored matchup evaluation", () => {
  it("rejects seed batches that lose precision or repeat 32-bit seeds", () => {
    expect(() => evaluateMirroredMatchup(checkOrCallAgent, randomAgent, Number.MAX_SAFE_INTEGER, 2))
      .toThrow("safe integers");
    expect(() => evaluateMirroredMatchup(checkOrCallAgent, randomAgent, 42, 2 ** 32 + 1))
      .toThrow("32-bit seed period");
    expect(() => evaluateDecisions(checkOrCallAgent, Number.MAX_SAFE_INTEGER, 2)).toThrow("safe integers");
    expect(() => evaluateDecisions(checkOrCallAgent, 42, 2 ** 32 + 1)).toThrow("32-bit seed period");
    expect(evaluateMirroredMatchup(checkOrCallAgent, randomAgent, 2 ** 32 - 1, 2).deals).toBe(2);
  });

  it("requires at least two distinct deals to estimate sample variance", () => {
    expect(() => evaluateMirroredMatchup(checkOrCallAgent, randomAgent, 42, 1))
      .toThrow("deals must be an integer of at least 2");
    const result = evaluateMirroredMatchup(checkOrCallAgent, randomAgent, 42, 2);
    expect(result.mirroredHands).toBe(4);
    expect(Number.isFinite(result.standardDeviationAgentANetChipsPerDeal)).toBe(true);
    expect(result.confidence95AgentANetChipsPerDeal.every(Number.isFinite)).toBe(true);
  });

  it("is deterministic and conserves the two-player chip result", () => {
    const first = evaluateMirroredMatchup(checkOrCallAgent, randomAgent, 42, 20);
    const second = evaluateMirroredMatchup(checkOrCallAgent, randomAgent, 42, 20);
    expect(first).toEqual(second);
    expect(first.deals).toBe(20);
    expect(first.mirroredHands).toBe(40);
    expect(first.agentANetChips + first.agentBNetChips).toBe(0);
    expect(first.agentAWins + first.agentBWins + first.ties).toBe(20);
    expect(first.averagePot).toBeGreaterThan(0);
    expect(first.standardDeviationAgentANetChipsPerDeal).toBeGreaterThanOrEqual(0);
    expect(first.confidence95AgentANetChipsPerDeal[0]).toBeLessThanOrEqual(first.meanAgentANetChipsPerDeal);
    expect(first.confidence95AgentANetChipsPerDeal[1]).toBeGreaterThanOrEqual(first.meanAgentANetChipsPerDeal);
  });

  it("attributes action telemetry to each agent across mirrored seats", () => {
    const result = evaluateMirroredMatchup(checkOrCallAgent, randomAgent, 42, 10);
    let expectedA = emptyTelemetry();
    let expectedB = emptyTelemetry();
    for (let offset = 0; offset < 10; offset += 1) {
      const first = simulateHand([checkOrCallAgent, randomAgent], 42 + offset);
      const second = simulateHand([randomAgent, checkOrCallAgent], 42 + offset);
      expectedA = addTelemetry(addTelemetry(expectedA, first.telemetry[0]!), second.telemetry[1]!);
      expectedB = addTelemetry(addTelemetry(expectedB, first.telemetry[1]!), second.telemetry[0]!);
    }

    expect(result.agentATelemetry).toEqual(expectedA);
    expect(result.agentBTelemetry).toEqual(expectedB);
    expect(result.agentATelemetry.decisions).toBe(
      result.agentATelemetry.folds + result.agentATelemetry.checks +
      result.agentATelemetry.calls + result.agentATelemetry.raises
    );
    expect(result.agentBTelemetry.decisions).toBe(
      result.agentBTelemetry.folds + result.agentBTelemetry.checks +
      result.agentBTelemetry.calls + result.agentBTelemetry.raises
    );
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
