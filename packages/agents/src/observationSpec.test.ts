import { describe, expect, it } from "vitest";
import { applyAction, createMultiwayGame, dealNextStreet, isBettingRoundComplete, legalActions, type GameState } from "@ai-poker/poker-engine";
import {
  actionForIndex,
  cardIndex,
  encodeObservation,
  legalActionMask,
  OBSERVATION_LAYOUT,
  OBSERVATION_SIZE,
  SEAT_FEATURES
} from "./observationSpec.js";

const seatSlot = (observation: readonly number[], slot: number) =>
  observation.slice(OBSERVATION_LAYOUT.seats.offset + slot * SEAT_FEATURES, OBSERVATION_LAYOUT.seats.offset + (slot + 1) * SEAT_FEATURES);

describe("observation encoding", () => {
  it("has one fixed size at every table size, with unused seat slots left at zero", () => {
    for (let seats = 2; seats <= 8; seats += 1) {
      const state = createMultiwayGame(seats, seats);
      const observation = encodeObservation(state, state.currentPlayer);
      expect(observation).toHaveLength(OBSERVATION_SIZE);
      for (let slot = 0; slot < 8; slot += 1) expect(seatSlot(observation, slot)[0]).toBe(slot < seats ? 1 : 0);
      for (let slot = seats; slot < 8; slot += 1) expect(seatSlot(observation, slot).every((value) => value === 0)).toBe(true);
    }
  });

  it("never reads the deck or another player's cards", () => {
    const state = createMultiwayGame(42, 6);
    const player = state.currentPlayer;
    const hidden: GameState = {
      ...state,
      deck: [],
      players: state.players.map((p, index) => (index === player ? p : { ...p, holeCards: [] }))
    };
    expect(encodeObservation(hidden, player)).toEqual(encodeObservation(state, player));
  });

  it("marks the player's two hole cards and nothing else before the flop", () => {
    const state = createMultiwayGame(7, 3);
    const player = state.currentPlayer;
    const observation = encodeObservation(state, player);
    const hole = observation.slice(0, 52);
    expect(hole.reduce((sum, value) => sum + value, 0)).toBe(2);
    for (const card of state.players[player]!.holeCards) expect(hole[cardIndex(card)]).toBe(1);
    expect(observation.slice(52, 104).every((value) => value === 0)).toBe(true);
    expect(observation.slice(104, 108)).toEqual([1, 0, 0, 0]);
  });

  it("puts the player in slot 0 and the next seats in turn order", () => {
    const state = createMultiwayGame(3, 6);
    const player = state.currentPlayer;
    const observation = encodeObservation(state, player);
    for (let slot = 0; slot < 6; slot += 1) {
      const seat = (player + slot) % 6;
      expect(seatSlot(observation, slot)[2]).toBe(state.players[seat]!.stack / (100 * state.bigBlind));
      expect(seatSlot(observation, slot)[5]).toBe(seat === state.button ? 1 : 0);
    }
  });

  it("refuses showdown, empty seats and oversized tables", () => {
    const state = createMultiwayGame(1, 2);
    expect(() => encodeObservation({ ...state, street: "showdown" }, 0)).toThrow("showdown");
    expect(() => encodeObservation(state, 5)).toThrow("No player");
  });
});

describe("action space", () => {
  it("masks exactly the engine's legal actions and maps each output back to one", () => {
    let state = createMultiwayGame(11, 3);
    for (let step = 0; step < 30 && state.street !== "showdown"; step += 1) {
      if (isBettingRoundComplete(state)) {
        state = dealNextStreet(state);
        continue;
      }
      const player = state.currentPlayer;
      const legal = legalActions(state, player).map((action) => action.type);
      const mask = legalActionMask(state, player);
      expect(mask).toEqual([legal.includes("fold") ? 1 : 0, legal.includes("check") || legal.includes("call") ? 1 : 0, legal.includes("raise") ? 1 : 0]);
      for (const index of [0, 1, 2] as const) {
        if (mask[index]) expect(legalActions(state, player)).toContainEqual(actionForIndex(state, player, index));
        else expect(() => actionForIndex(state, player, index)).toThrow("not legal");
      }
      state = applyAction(state, actionForIndex(state, player, mask[2] ? 2 : 1));
    }
  });

  it("is all zero for a player with no decision", () => {
    const state = createMultiwayGame(5, 3);
    const folded: GameState = { ...state, players: state.players.map((p, i) => (i === 0 ? { ...p, folded: true } : p)) };
    expect(legalActionMask(folded, 0)).toEqual([0, 0, 0]);
  });
});
