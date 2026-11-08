import { describe, expect, it } from "vitest";
// @ts-expect-error Vitest executes the TypeScript source directly.
import { applyAction, createHeadsUpGame, createMultiwayGame, dealNextStreet, isBettingRoundComplete, legalActions, showdown } from "./game.ts";
import {
  applyAction as applyEmittedAction,
  createHeadsUpGame as createEmittedHeadsUpGame,
  createMultiwayGame as createEmittedMultiwayGame,
  legalActions as emittedLegalActions,
  showdown as emittedShowdown
} from "./game.js";
import type { Card } from "./cards.js";
import { buildSidePots, settleSidePots } from "./settlement.js";

describe("heads-up game foundation", () => {
  it("is deterministic for the same master seed", () => {
    expect(createHeadsUpGame(123)).toEqual(createHeadsUpGame(123));
    expect(createHeadsUpGame(123)).not.toEqual(createHeadsUpGame(124));
  });

  it("rejects seeds that cannot be represented as exact integers", () => {
    for (const seed of [NaN, Infinity, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => createHeadsUpGame(seed)).toThrow("masterSeed must be a safe integer");
      expect(() => createEmittedHeadsUpGame(seed)).toThrow("masterSeed must be a safe integer");
    }
    expect(createHeadsUpGame(-42)).toEqual(createHeadsUpGame(-42));
  });

  it("starts with the button acting first preflop and the blind amounts posted", () => {
    const game = createHeadsUpGame(1);
    expect(game.currentPlayer).toBe(0);
    expect(game.players.map((player) => player.committed)).toEqual([1, 2]);
    expect(legalActions(game).map((action) => action.type)).toEqual(["fold", "call", "raise"]);
  });

  it("rejects further actions after a multiway betting round is complete", () => {
    let game = createMultiwayGame(31, 3);
    game = applyAction(game, { type: "call", amount: 2 });
    game = applyAction(game, { type: "call", amount: 1 });
    expect(isBettingRoundComplete(game)).toBe(false);
    expect(legalActions(game)).toContainEqual({ type: "check" });
    game = applyAction(game, { type: "check" });
    expect(isBettingRoundComplete(game)).toBe(true);
    expect(legalActions(game)).toEqual([]);
    expect(legalActions(game, 1)).toEqual([]);
    expect(() => applyAction(game, { type: "check" })).toThrow("Illegal action");
    expect(() => applyAction(game, { type: "fold" })).toThrow("Illegal action");

    game = dealNextStreet(game);
    expect(isBettingRoundComplete(game)).toBe(false);
    expect(legalActions(game)).toContainEqual({ type: "check" });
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

  it("reopens raising when consecutive short all-ins together reach a full raise", () => {
    let game = createMultiwayGame(23, 4, 20, 2);
    game = {
      ...game,
      players: game.players.map((player, index) =>
        index === 1 || index === 2 ? { ...player, stack: 2 } : player
      )
    };
    const totalChips = game.pot + game.players.reduce((sum, player) => sum + player.stack, 0);
    game = applyAction(game, { type: "call", amount: 2 });
    game = applyAction(game, { type: "call", amount: 2 });
    game = applyAction(game, { type: "raise", amount: 2 });
    expect(game.currentBet).toBe(3);
    game = applyAction(game, { type: "raise", amount: 2 });
    expect(game.currentBet).toBe(4);
    expect(game.currentPlayer).toBe(3);
    expect(legalActions(game)).toContainEqual({ type: "raise", amount: 4 });
    game = applyAction(game, { type: "raise", amount: 4 });
    expect(game.currentBet).toBe(6);
    game = applyAction(game, { type: "call", amount: 4 });
    expect(isBettingRoundComplete(game)).toBe(true);
    while (game.street !== "showdown") {
      game = dealNextStreet(game);
      if (game.street !== "showdown") {
        game = applyAction(game, { type: "check" });
        game = applyAction(game, { type: "check" });
        expect(isBettingRoundComplete(game)).toBe(true);
      }
    }
    const contributions = game.players.map(({ committed, folded }) => ({ amount: committed, folded }));
    const pots = buildSidePots(contributions);
    expect(pots.map(({ amount }) => amount)).toEqual([12, 3, 4]);
    const result = settleSidePots(contributions, pots.map(({ eligiblePlayers }) => showdown(game, eligiblePlayers)), game.button);
    expect(result.payouts.reduce((sum, payout) => sum + payout, 0)).toBe(game.pot);
    expect(game.players.reduce((sum, player, index) => sum + player.stack + result.payouts[index]!, 0)).toBe(totalChips);
  });

  it("measures cumulative short raises separately since each player's last action", () => {
    let game = createMultiwayGame(25, 5, 20, 2);
    game = {
      ...game,
      players: game.players.map((player, index) =>
        index === 0 ? { ...player, stack: 3 } : index === 2 ? { ...player, stack: 2 } : player
      )
    };
    game = applyAction(game, { type: "call", amount: 2 });
    game = applyAction(game, { type: "call", amount: 2 });
    game = applyAction(game, { type: "raise", amount: 3 });
    game = applyAction(game, { type: "call", amount: 2 });
    game = applyAction(game, { type: "raise", amount: 2 });
    expect(legalActions(game, 3)).toContainEqual({ type: "raise", amount: 4 });
    expect(legalActions(game, 1).map((action) => action.type)).toEqual(["fold", "call"]);
  });

  it("allows a player who checked to raise a short all-in opening bet", () => {
    let game = dealNextStreet(createMultiwayGame(24, 3, 20, 2));
    game = {
      ...game,
      players: game.players.map((player, index) => index === 2 ? { ...player, stack: 1 } : player)
    };
    game = applyAction(game, { type: "check" });
    game = applyAction(game, { type: "raise", amount: 1 });
    game = applyAction(game, { type: "call", amount: 1 });
    expect(game.currentPlayer).toBe(1);
    expect(legalActions(game)).toContainEqual({ type: "raise", amount: 3 });
  });

  it("rejects fractional chip values", () => {
    expect(() => createHeadsUpGame(18, 5.5, 2)).toThrow();
    expect(() => createHeadsUpGame(18, 5, 2.5)).toThrow();
  });

  it("keeps total chips within the exact integer range", () => {
    const stack = Math.floor(Number.MAX_SAFE_INTEGER / 8);
    const game = createMultiwayGame(29, 8, stack, 2);
    expect(game.players.reduce((sum, player) => sum + player.stack, game.pot)).toBe(stack * 8);
    expect(() => createMultiwayGame(29, 8, stack + 1, 2)).toThrow("total chips");
    expect(() => createHeadsUpGame(29, Number.MAX_SAFE_INTEGER + 1, 2)).toThrow("safe integers");
  });

  it("rejects non-canonical call amounts and unexpected action fields", () => {
    const game = createHeadsUpGame(22);
    expect(() => applyAction(game, { type: "call", amount: 0 })).toThrow("Illegal action");
    expect(() => applyAction(game, { type: "fold", amount: 1 })).toThrow("Illegal action");
    expect(() => applyAction(game, { type: "fold", extra: true } as never)).toThrow("Invalid action");
  });

  it("does not offer actions to all-in players or after showdown", () => {
    const game = createHeadsUpGame(26, 3, 2);
    const allIn = applyAction(applyAction(game, { type: "call", amount: 1 }), { type: "raise", amount: 1 });
    expect(legalActions(allIn, 1)).toEqual([]);
    expect(legalActions(allIn)).toEqual([{ type: "fold" }, { type: "call", amount: 1 }]);

    const finished = applyAction(createHeadsUpGame(27), { type: "fold" });
    expect(legalActions(finished)).toEqual([]);
    expect(legalActions(finished, 0)).toEqual([]);
    expect(() => applyAction(finished, { type: "check" })).toThrow("Illegal action");

    const allPlayersAllIn = {
      ...allIn,
      players: allIn.players.map((player) => ({ ...player, stack: 0 }))
    };
    expect(legalActions(allPlayersAllIn)).toEqual([]);
    expect(() => applyAction(allPlayersAllIn, { type: "call", amount: 0 })).toThrow("Illegal action");
  });

  it("runs out the board when only one player can act and their call is complete", () => {
    let game = createHeadsUpGame(28, 20, 2);
    game = {
      ...game,
      players: game.players.map((player, index) => index === 1 ? { ...player, stack: 1 } : player)
    };
    game = applyAction(game, { type: "call", amount: 1 });
    game = applyAction(game, { type: "raise", amount: 1 });
    expect(isBettingRoundComplete(game)).toBe(false);
    expect(legalActions(game)).toEqual([{ type: "fold" }, { type: "call", amount: 1 }]);

    game = applyAction(game, { type: "call", amount: 1 });
    expect(isBettingRoundComplete(game)).toBe(true);
    expect(legalActions(game)).toEqual([]);
    while (game.street !== "showdown") {
      game = dealNextStreet(game);
      expect(isBettingRoundComplete(game)).toBe(true);
      expect(legalActions(game)).toEqual([]);
    }
    expect(game.board).toHaveLength(5);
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

  it("keeps emitted JavaScript aligned for cumulative short all-ins", () => {
    let game = createEmittedMultiwayGame(23, 4, 20, 2);
    game = {
      ...game,
      players: game.players.map((player, index) =>
        index === 1 || index === 2 ? { ...player, stack: 2 } : player
      )
    };
    game = applyEmittedAction(game, { type: "call", amount: 2 });
    game = applyEmittedAction(game, { type: "call", amount: 2 });
    game = applyEmittedAction(game, { type: "raise", amount: 2 });
    game = applyEmittedAction(game, { type: "raise", amount: 2 });
    expect(emittedLegalActions(game)).toContainEqual({ type: "raise", amount: 4 });
  });

  it("keeps emitted JavaScript aligned for all-in and finished hands", () => {
    const game = createEmittedHeadsUpGame(26, 3, 2);
    const allIn = applyEmittedAction(applyEmittedAction(game, { type: "call", amount: 1 }), { type: "raise", amount: 1 });
    expect(emittedLegalActions(allIn, 1)).toEqual([]);
    const finished = applyEmittedAction(createEmittedHeadsUpGame(27), { type: "fold" });
    expect(emittedLegalActions(finished)).toEqual([]);
    expect(() => applyEmittedAction(finished, { type: "check" })).toThrow("Illegal action");
  });

  it("keeps emitted JavaScript aligned after a betting round completes", () => {
    let game = createEmittedMultiwayGame(31, 3);
    game = applyEmittedAction(game, { type: "call", amount: 2 });
    game = applyEmittedAction(game, { type: "call", amount: 1 });
    game = applyEmittedAction(game, { type: "check" });
    expect(emittedLegalActions(game)).toEqual([]);
    expect(() => applyEmittedAction(game, { type: "check" })).toThrow("Illegal action");
  });
});
