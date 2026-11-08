import { describe, expect, it } from "vitest";
import {
  aggressiveAgent,
  conservativeAgent,
  emptyTelemetry,
  probabilityAwareAgent,
  createHeuristicAgent,
  defaultHeuristicGenome,
  randomAgent,
  recordDecision
} from "./index.js";
import { createHeadsUpGame, legalActions } from "@ai-poker/poker-engine";

describe("baseline agents", () => {
  it("return legal, deterministic actions for the same state and seed", () => {
    const state = createHeadsUpGame(12);
    for (const agent of [randomAgent, conservativeAgent, aggressiveAgent, probabilityAwareAgent]) {
      const first = agent({ state, playerIndex: 0, rngState: 99 });
      const second = agent({ state, playerIndex: 0, rngState: 99 });
      expect(first).toEqual(second);
      expect(legalActions(state)).toContainEqual(first.action);
    }
  });

  it("records action telemetry without mutating prior values", () => {
    const state = createHeadsUpGame(3);
    const action = aggressiveAgent({ state, playerIndex: 0, rngState: 1 }).action;
    const initial = emptyTelemetry();
    const next = recordDecision(initial, action);
    expect(initial.decisions).toBe(0);
    expect(next.decisions).toBe(1);
    expect(next[action.type === "fold" ? "folds" : action.type === "check" ? "checks" : action.type === "call" ? "calls" : "raises"]).toBe(1);
  });

  it("creates a deterministic parameterized heuristic agent", () => {
    const state = createHeadsUpGame(3);
    const agent = createHeuristicAgent(defaultHeuristicGenome);
    expect(agent({ state, playerIndex: 0, rngState: 10 })).toEqual(
      agent({ state, playerIndex: 0, rngState: 10 })
    );
  });

  it("rejects non-finite genome parameters", () => {
    for (const key of ["callThreshold", "raiseThreshold", "bluffFrequency"] as const) {
      expect(() => createHeuristicAgent({ ...defaultHeuristicGenome, [key]: NaN }))
        .toThrow("Heuristic genome values are invalid");
    }
  });
});
