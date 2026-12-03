import { describe, expect, it } from "vitest";
import {
  applyAction, createHeadsUpGame, createMultiwayGame, dealNextStreet, isBettingRoundComplete, legalActions, mulberry32,
  type Card, type GameState
} from "@ai-poker/poker-engine";
import { createSearchAgent, defaultSearchSettings, searchAgent, simulateEquity } from "./search.js";

const card = (rank: number, suit: Card["suit"]) => ({ rank, suit }) as Card;

/** Positions from real hands where the Thinker plays every seat, so every street and seat count is reached. */
function positions(): { state: GameState; playerIndex: number; rngState: number }[] {
  const found: { state: GameState; playerIndex: number; rngState: number }[] = [];
  for (const seats of [2, 3, 6]) {
    for (let seed = 1; seed <= 25; seed += 1) {
      let state = createMultiwayGame(seed * 101 + seats, seats);
      let rngState = seed;
      while (state.street !== "showdown") {
        found.push({ state, playerIndex: state.currentPlayer, rngState });
        const decision = searchAgent({ state, playerIndex: state.currentPlayer, rngState });
        rngState = decision.rngState;
        state = applyAction(state, decision.action);
        if (state.street !== "showdown" && isBettingRoundComplete(state)) state = dealNextStreet(state);
      }
    }
  }
  return found;
}
const sample = positions();

describe("strategy-search agent (Thinker)", () => {
  it("plays only legal moves, on every street, with two to six players", () => {
    expect(sample.length).toBeGreaterThan(300);
    expect(new Set(sample.map(({ state }) => state.street))).toEqual(new Set(["preflop", "flop", "turn", "river"]));
    for (const { state, playerIndex, rngState } of sample) {
      const { action } = searchAgent({ state, playerIndex, rngState });
      expect(legalActions(state, playerIndex)).toContainEqual(action);
    }
  });

  it("gives the same move, next state and reason for the same position and seed", () => {
    for (const input of sample.slice(0, 60)) expect(searchAgent(input)).toEqual(searchAgent(input));
  });

  it("never depends on an opponent's hidden cards", () => {
    for (const { state, playerIndex, rngState } of sample.slice(0, 120)) {
      const used = new Set([...state.players[playerIndex]!.holeCards, ...state.board].map((c) => `${c.rank}${c.suit}`));
      const spare = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].flatMap((rank) => (["clubs", "diamonds", "hearts", "spades"] as const).map((suit) => card(rank, suit)))
        .filter((c) => !used.has(`${c.rank}${c.suit}`));
      let next = 0;
      const swapped: GameState = {
        ...state,
        players: state.players.map((player, index) => (index === playerIndex ? player : { ...player, holeCards: [spare[next++]!, spare[next++]!] }))
      };
      expect(searchAgent({ state: swapped, playerIndex, rngState })).toEqual(searchAgent({ state, playerIndex, rngState }));
    }
  });

  it("leaves the random-number stream alone: the next state does not depend on the search", () => {
    const input = sample[0]!;
    const quick = createSearchAgent({ ...defaultSearchSettings, iterations: 3 })(input);
    expect(quick.rngState).toBe(searchAgent(input).rngState);
  });

  it("records a reason that matches its move and the numbers it compared", () => {
    for (const { state, playerIndex, rngState } of sample) {
      const { action, reason } = searchAgent({ state, playerIndex, rngState });
      expect(reason).toBeDefined();
      const { rule, wanted, equity, raiseThreshold, callThreshold, potOdds, iterations, opponents } = reason!;
      expect(iterations).toBe(defaultSearchSettings.iterations);
      expect(opponents).toBe(state.players.filter((player, index) => index !== playerIndex && !player.folded).length);
      if (rule === "equity-raise") expect(equity!).toBeGreaterThanOrEqual(raiseThreshold!);
      else expect(equity!).toBeLessThan(raiseThreshold!);
      if (rule === "equity-call") expect(equity!).toBeGreaterThanOrEqual(callThreshold!);
      if (rule === "equity-fold") expect(equity!).toBeLessThan(callThreshold!);
      if (potOdds !== undefined) expect(callThreshold).toBeCloseTo(potOdds + defaultSearchSettings.callMargin, 12);
      // The move is the one it wanted whenever that move was legal.
      if (legalActions(state, playerIndex).some((legal) => legal.type === wanted)) expect(action.type).toBe(wanted);
      expect(JSON.parse(JSON.stringify(reason))).toEqual(reason);
    }
  });

  it("sees the board: the same hole cards play differently when the board makes them strong", () => {
    const base = createHeadsUpGame(5);
    const hole = [card(7, "hearts"), card(2, "clubs")];
    const others = [card(13, "spades"), card(12, "spades")];
    const flop = (board: Card[]): GameState => ({
      ...base, street: "flop", board, currentBet: 0, currentPlayer: 0,
      players: base.players.map((player, index) => ({ ...player, streetCommitted: 0, holeCards: index === 0 ? hole : others }))
    });
    const quads = searchAgent({ state: flop([card(7, "spades"), card(7, "clubs"), card(7, "diamonds")]), playerIndex: 0, rngState: 9 });
    const air = searchAgent({ state: flop([card(14, "diamonds"), card(10, "clubs"), card(9, "diamonds")]), playerIndex: 0, rngState: 9 });
    expect(quads.reason!.equity!).toBeGreaterThan(0.95);
    expect(quads.action.type).toBe("raise");
    expect(air.reason!.equity!).toBeLessThan(0.3);
    expect(air.action.type).not.toBe("raise");
  });

  it("estimates equity close to known values", () => {
    // Pocket aces against one random hand win about 85% of the pot before the flop.
    const aces = simulateEquity([card(14, "spades"), card(14, "hearts")], [], 1, 4_000, mulberry32(3));
    expect(aces).toBeGreaterThan(0.82);
    expect(aces).toBeLessThan(0.88);
    // A made royal flush on the river cannot lose.
    const royal = simulateEquity([card(14, "spades"), card(13, "spades")],
      [card(12, "spades"), card(11, "spades"), card(10, "spades"), card(2, "hearts"), card(3, "clubs")], 3, 200, mulberry32(4));
    expect(royal).toBe(1);
  });

  it("refuses settings that make no sense", () => {
    expect(() => createSearchAgent({ ...defaultSearchSettings, iterations: 0 })).toThrow("invalid");
    expect(() => createSearchAgent({ ...defaultSearchSettings, bluffFrequency: 2 })).toThrow("invalid");
    expect(() => createSearchAgent({ ...defaultSearchSettings, raiseEdge: Number.NaN })).toThrow("invalid");
  });
});
