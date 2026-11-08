import { describe, expect, it } from "vitest";
// @ts-expect-error Vitest executes the TypeScript source directly.
import { applyAction, createHeadsUpGame, createMultiwayGame, dealNextStreet, legalActions, showdown } from "./game.ts";
import {
  applyAction as applyEmittedAction,
  createHeadsUpGame as createEmittedHeadsUpGame,
  showdown as emittedShowdown
} from "./game.js";
import type { Card } from "./cards.js";

describe("heads-up game foundation", () => {
  it("is deterministic for the same master seed", () => {
    expect(createHeadsUpGame(123)).toEqual(createHeadsUpGame(123));
    expect(createHeadsUpGame(123)).not.toEqual(createHeadsUpGame(124));
  });

  it("starts with the button acting first preflop and the blind amounts posted", () => {
    const game = createHeadsUpGame(1);
    expect(game.currentPlayer).toBe(0);
    expect(game.players.map((player) => player.committed)).toEqual([1, 2]);
    expect(legalActions(game).map((action) => action.type)).toEqual(["fold", "call", "raise"]);
  });

  it("enforces the three-raise cap", () => {
    let game = createHeadsUpGame(7);
    for (let index = 0; index < 3; index += 1) {
      const raise = legalActions(game).find((action) => action.type === "raise");
      expect(raise).toBeDefined();
      game = applyAction(game, raise!);
    }
    expect(legalActions(game).some((action) => action.type === "raise")).toBe(false);
  });

  it("deals deterministic flop, turn, river, then reaches showdown", () => {
    let game = createHeadsUpGame(9);
    game = dealNextStreet(game);
    expect(game.street).toBe("flop");
    expect(game.board).toHaveLength(3);
    game = dealNextStreet(dealNextStreet(game));
    expect(game.street).toBe("river");
    expect(game.board).toHaveLength(5);
    expect(dealNextStreet(game).street).toBe("showdown");
  });

  it("creates deterministic multiway tables from two to eight seats", () => {
    for (const seatCount of [2, 3, 6, 8]) {
      const game = createMultiwayGame(12, seatCount);
      expect(game.players).toHaveLength(seatCount);
      expect(game.players.every((player) => player.holeCards.length === 2)).toBe(true);
      expect(game.players.reduce((sum, player) => sum + player.committed, 0)).toBe(3);
      expect(game.deck).toHaveLength(52 - seatCount * 2);
      expect(createMultiwayGame(12, seatCount)).toEqual(game);
    }
  });

  it("uses multiway blind positions and first-to-act rotation", () => {
    const game = createMultiwayGame(13, 4);
    expect(game.players.map((player) => player.committed)).toEqual([0, 1, 2, 0]);
    expect(game.currentPlayer).toBe(3);
    const flop = dealNextStreet(game);
    expect(flop.currentPlayer).toBe(1);
    expect(flop.actedThisRound).toEqual([false, false, false, false]);
  });

  it("skips folded or all-in seats when advancing action", () => {
    let game = createMultiwayGame(14, 4, 20, 2);
    game = applyAction(game, { type: "fold" });
    expect(game.currentPlayer).toBe(0);
    game = {
      ...game,
      players: game.players.map((player, index) => index === 1 ? { ...player, stack: 0 } : player)
    };
    game = applyAction(game, { type: "fold" });
    expect(game.currentPlayer).toBe(2);
  });

  it("allows a short all-in raise below the minimum raise size", () => {
    let game = createHeadsUpGame(17, 3, 2);
    game = applyAction(game, { type: "call", amount: 1 });
    expect(legalActions(game)).toContainEqual({ type: "raise", amount: 1 });
    game = applyAction(game, { type: "raise", amount: 1 });
    expect(game.players[1]?.stack).toBe(0);
    expect(game.currentBet).toBe(3);
    expect(game.minRaise).toBe(2);
  });

  it("does not reopen raising for players who already acted before a short all-in", () => {
    let game = createMultiwayGame(19, 3, 20, 2);
    game = {
      ...game,
      players: game.players.map((player, index) => index === 2 ? { ...player, stack: 3 } : player)
    };
    game = applyAction(game, { type: "raise", amount: 4 });
    game = applyAction(game, { type: "call", amount: 3 });
    game = applyAction(game, { type: "raise", amount: 3 });
    expect(game.players[2]?.stack).toBe(0);
    expect(game.currentBet).toBe(5);
    expect(legalActions(game).map((action) => action.type)).toEqual(["fold", "call"]);
  });

  it("rejects fractional chip values", () => {
    expect(() => createHeadsUpGame(18, 5.5, 2)).toThrow();
    expect(() => createHeadsUpGame(18, 5, 2.5)).toThrow();
  });

  it("rejects non-canonical call amounts and unexpected action fields", () => {
    const game = createHeadsUpGame(22);
    expect(() => applyAction(game, { type: "call", amount: 0 })).toThrow("Illegal action");
    expect(() => applyAction(game, { type: "fold", amount: 1 })).toThrow("Illegal action");
    expect(() => applyAction(game, { type: "fold", extra: true } as never)).toThrow("Invalid action");
  });

  it("finds the best hand rather than assuming the first active player wins", () => {
    const game = createHeadsUpGame(15);
    const board: Card[] = [
      { rank: 2, suit: "clubs" },
      { rank: 7, suit: "diamonds" },
      { rank: 9, suit: "hearts" },
      { rank: 11, suit: "spades" },
      { rank: 13, suit: "clubs" }
    ];
    const firstHole: Card[] = [
      { rank: 2, suit: "diamonds" },
      { rank: 3, suit: "clubs" }
    ];
    const secondHole: Card[] = [
      { rank: 14, suit: "hearts" },
      { rank: 14, suit: "clubs" }
    ];
    const state = {
      ...game,
      board,
      players: [
        { ...game.players[0], holeCards: firstHole },
        { ...game.players[1], holeCards: secondHole }
      ]
    };
    expect(showdown(state)).toEqual([1]);
  });

  it("selects side-pot winners only from eligible players", () => {
    const game = createMultiwayGame(16, 3);
    const board: Card[] = [
      { rank: 2, suit: "clubs" },
      { rank: 7, suit: "diamonds" },
      { rank: 9, suit: "hearts" },
      { rank: 11, suit: "spades" },
      { rank: 13, suit: "clubs" }
    ];
    const strongestHole: Card[] = [
      { rank: 14, suit: "hearts" },
      { rank: 14, suit: "clubs" }
    ];
    const firstEligibleHole: Card[] = [
      { rank: 2, suit: "diamonds" },
      { rank: 3, suit: "clubs" }
    ];
    const secondEligibleHole: Card[] = [
      { rank: 4, suit: "hearts" },
      { rank: 4, suit: "clubs" }
    ];
    const state = {
      ...game,
      board,
      players: [
        { ...game.players[0], holeCards: strongestHole },
        { ...game.players[1], holeCards: firstEligibleHole },
        { ...game.players[2], holeCards: secondEligibleHole }
      ]
    };
    expect(showdown(state)).toEqual([0]);
    expect(showdown(state, [1, 2])).toEqual([2]);
  });

  it("ends a hand immediately when a player folds to one remaining opponent", () => {
    const game = createHeadsUpGame(20);
    const folded = applyAction(game, { type: "fold" });
    expect(folded.street).toBe("showdown");
    expect(folded.board).toHaveLength(0);
    expect(showdown(folded)).toEqual([1]);
  });

  it("keeps the emitted JavaScript engine aligned with fold terminal behavior", () => {
    const folded = applyEmittedAction(createEmittedHeadsUpGame(21), { type: "fold" });
    expect(folded.street).toBe("showdown");
    expect(folded.board).toHaveLength(0);
    expect(emittedShowdown(folded)).toEqual([1]);
    expect(() => applyEmittedAction(createEmittedHeadsUpGame(21), { type: "call", amount: 0 }))
      .toThrow("Illegal action");
  });
});
