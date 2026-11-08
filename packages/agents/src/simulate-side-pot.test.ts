import { describe, expect, it, vi } from "vitest";

vi.mock("@ai-poker/poker-engine", async (importOriginal) => {
  const engine = await importOriginal<typeof import("@ai-poker/poker-engine")>();
  return {
    ...engine,
    createHeadsUpGame: (seed: number) => {
      const state = engine.createHeadsUpGame(seed, 20);
      return {
        ...state,
        players: state.players.map((player, index) => index === 1 ? { ...player, stack: 1 } : player)
      };
    }
  };
});

import { legalActions } from "@ai-poker/poker-engine";
import type { Agent } from "./index.js";
import { simulateHand } from "./simulate.js";

describe("unequal-stack simulation", () => {
  it("settles each pot against eligible players when the shorter stack wins", () => {
    const agent: Agent = ({ state, playerIndex, rngState }) => {
      const actions = legalActions(state, playerIndex);
      const action = actions.find(({ type }) => type === (playerIndex === 0 ? "raise" : "call"));
      if (!action) throw new Error("Unexpected action during unequal-stack simulation");
      return { action, rngState };
    };
    let shortStackWins = 0;
    for (let seed = 0; seed < 20; seed += 1) {
      const result = simulateHand([agent, agent], seed);
      expect(result.finalStacks.reduce((sum, stack) => sum + stack, 0)).toBe(23);
      if (result.winnerIndexes.includes(1)) {
        shortStackWins += 1;
        expect(result.payouts[0]).toBeGreaterThanOrEqual(1);
      }
    }
    expect(shortStackWins).toBeGreaterThan(0);
  });
});
