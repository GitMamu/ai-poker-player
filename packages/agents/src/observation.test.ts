import { describe, expect, it } from "vitest";
import { createMultiwayGame, legalActions } from "@ai-poker/poker-engine";
import { checkOrCallAgent } from "./index.js";
import { adaptObservationAgent, observeHoldem } from "./observation.js";
import { simulateHand } from "./simulate.js";

describe("Hold'em player observations", () => {
  it("exposes only the player's cards and public information", () => {
    const state = createMultiwayGame(42, 3);
    const playerIndex = state.currentPlayer;
    const observation = observeHoldem(state, playerIndex);
    expect(observation.holeCards).toEqual(state.players[playerIndex]!.holeCards);
    expect(observation.holeCards).not.toBe(state.players[playerIndex]!.holeCards);
    expect(observation.holeCards[0]).not.toBe(state.players[playerIndex]!.holeCards[0]);
    expect(observation.legalActions).toEqual(legalActions(state));
    expect(observation.players.every((player) => !("holeCards" in player))).toBe(true);
    expect("deck" in observation).toBe(false);
    expect(JSON.parse(JSON.stringify(observation))).toEqual(observation);

    const hiddenChange = {
      ...state,
      deck: [...state.deck].reverse(),
      players: state.players.map((player, index) => index === playerIndex
        ? player
        : { ...player, holeCards: state.deck.slice(index * 2, index * 2 + 2) })
    };
    expect(observeHoldem(hiddenChange, playerIndex)).toEqual(observation);
  });

  it("does not offer actions to a player out of turn and rejects invalid seats", () => {
    const state = createMultiwayGame(42, 3);
    const otherPlayer = (state.currentPlayer + 1) % state.players.length;
    expect(observeHoldem(state, otherPlayer).legalActions).toEqual([]);
    expect(observeHoldem({ ...state, street: "showdown" }, state.currentPlayer).legalActions).toEqual([]);
    for (const index of [-1, 3, 1.5, NaN]) {
      expect(() => observeHoldem(state, index)).toThrow("playerIndex must identify a player");
    }
  });

  it("runs an observation-only agent in deterministic full-hand simulations", () => {
    let decisions = 0;
    const agent = adaptObservationAgent(({ observation, rngState }) => {
      decisions += 1;
      expect("deck" in observation).toBe(false);
      expect(observation.players.every((player) => !("holeCards" in player))).toBe(true);
      const action = observation.legalActions.find(({ type }) => type === "check" || type === "call");
      if (!action) throw new Error("Expected a check or call action");
      return { action, rngState };
    });
    const first = simulateHand([agent, checkOrCallAgent], 42);
    expect(decisions).toBeGreaterThan(0);
    expect(simulateHand([agent, checkOrCallAgent], 42)).toEqual(first);
    expect(first.finalStacks.reduce((sum, stack) => sum + stack, 0)).toBe(400);
  });
});
