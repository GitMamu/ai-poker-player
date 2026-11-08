import { describe, expect, it, vi } from "vitest";

vi.mock("@ai-poker/poker-engine", async (importOriginal) => {
  const engine = await importOriginal<typeof import("@ai-poker/poker-engine")>();
  return {
    ...engine,
    createHeadsUpGame: (seed: number) => engine.createHeadsUpGame(seed, 3)
  };
});

import { legalActions } from "@ai-poker/poker-engine";
import type { Agent } from "./index.js";
import { simulateHand } from "./simulate.js";

describe("all-in simulation", () => {
  it("runs out the board without asking all-in agents for another decision", () => {
    const agent: Agent = ({ state, playerIndex, rngState }) => {
      const actions = legalActions(state, playerIndex);
      const action = playerIndex === 1 && state.street === "preflop"
        ? actions.find((candidate) => candidate.type === "raise")
        : actions.find((candidate) => candidate.type === "call" || candidate.type === "check");
      if (!action) throw new Error("Unexpected agent decision during all-in runout");
      return { action, rngState };
    };
    const result = simulateHand([agent, agent], 28);
    expect(result.finalState.street).toBe("showdown");
    expect(result.finalState.board).toHaveLength(5);
    expect(result.telemetry.map((telemetry) => telemetry.decisions)).toEqual([2, 1]);
    expect(result.finalStacks.reduce((sum, stack) => sum + stack, 0)).toBe(6);
  });
});
