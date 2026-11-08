import { describe, expect, it } from "vitest";
import { createMultiwayGame, legalActions } from "@ai-poker/poker-engine";
import { observeHoldem } from "./observation.js";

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
});
