import { describe, expect, it } from "vitest";
import type { Card, Rank, Suit } from "@ai-poker/poker-engine";
import { currentCategory, HAND_CATEGORIES, helperOdds, potOddsNeeded, seatWinChances } from "./odds.js";

const RANKS: Record<string, Rank> = { T: 10, J: 11, Q: 12, K: 13, A: 14 };
const SUITS: Record<string, Suit> = { c: "clubs", d: "diamonds", h: "hearts", s: "spades" };
const c = (text: string): Card => ({ rank: RANKS[text[0]!] ?? (Number(text[0]) as Rank), suit: SUITS[text[1]!]! });
const cards = (text: string) => text.split(" ").map(c);
const seat = (text: string, folded = false) => ({ holeCards: cards(text), folded });
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

describe("seatWinChances", () => {
  it("gives aces about 82% against kings before the flop", () => {
    const [aces, kings] = seatWinChances({ players: [seat("Ah As"), seat("Kc Kd")], board: [], seed: 7 });
    expect(aces).toBeGreaterThan(0.78);
    expect(aces).toBeLessThan(0.86);
    expect(aces! + kings!).toBeCloseTo(1, 10);
  });

  it("is exact on the river, splits ties, and gives folded seats nothing", () => {
    const board = cards("2c 3d 4h 5s 9c");
    // Seats 0 and 1 both play the 6-high straight; seat 2 folded with the best cards.
    const shares = seatWinChances({ players: [seat("6h Kd"), seat("6c Qs"), seat("Ac Ad", true)], board, seed: 1 });
    expect(shares).toEqual([0.5, 0.5, 0]);
  });

  it("gives the whole pot to the last seat still in", () => {
    expect(seatWinChances({ players: [seat("2c 7d", true), seat("3h 8s")], board: [], seed: 1 })).toEqual([0, 1]);
  });

  it("repeats exactly for the same seed and sums to one", () => {
    const input = { players: [seat("Ah Kh"), seat("Qs Qd"), seat("7c 8c")], board: cards("2h 9h Jc"), seed: 42 };
    const first = seatWinChances(input);
    expect(seatWinChances(input)).toEqual(first);
    expect(sum(first)).toBeCloseTo(1, 10);
  });

  it("rejects a card that appears twice", () => {
    expect(() => seatWinChances({ players: [seat("Ah As"), seat("Ah Kd")], board: [], seed: 1 })).toThrow(/Duplicate/);
  });
});

describe("helperOdds", () => {
  it("never leaves a pocket pair below a pair, and its river chances sum to one", () => {
    const result = helperOdds({ hole: cards("8c 8d"), board: [], opponents: 1, seed: 3 });
    expect(result.current).toBe("pair");
    expect(result.byRiver["high-card"]).toBe(0);
    expect(sum(HAND_CATEGORIES.map((category) => result.byRiver[category]))).toBeCloseTo(1, 10);
    // Pocket pairs improve to at least three of a kind roughly 19% of the time by the river.
    const trips = result.byRiver["three-of-a-kind"] + result.byRiver["full-house"] + result.byRiver["four-of-a-kind"];
    expect(trips).toBeGreaterThan(0.15);
    expect(trips).toBeLessThan(0.25);
  });

  it("puts aces near 85% against one random hand and lower against more players", () => {
    const one = helperOdds({ hole: cards("Ah As"), board: [], opponents: 1, seed: 5 });
    const five = helperOdds({ hole: cards("Ah As"), board: [], opponents: 5, seed: 5 });
    expect(one.win + one.tie).toBeGreaterThan(0.81);
    expect(one.win + one.tie).toBeLessThan(0.89);
    expect(five.win + five.tie).toBeLessThan(one.win + one.tie);
  });

  it("knows a made flush on the river for certain", () => {
    const result = helperOdds({ hole: cards("Ah 2h"), board: cards("5h 9h Kh Qc 3d"), opponents: 2, seed: 9 });
    expect(result.current).toBe("flush");
    expect(result.byRiver.flush).toBe(1);
  });

  it("repeats exactly for the same seed", () => {
    const input = { hole: cards("Tc Jc"), board: cards("9c 8d 2c"), opponents: 2, seed: 11 };
    expect(helperOdds(input)).toEqual(helperOdds(input));
  });
});

describe("small helpers", () => {
  it("reads the current hand from two to seven cards", () => {
    expect(currentCategory(cards("Ah Kd"))).toBe("high-card");
    expect(currentCategory(cards("Ah Ad 4c 4s"))).toBe("two-pair");
    expect(currentCategory(cards("9h 9d 9c 2s Kd"))).toBe("three-of-a-kind");
  });

  it("computes pot odds as call / (pot + call)", () => {
    expect(potOddsNeeded(10, 5)).toBeCloseTo(1 / 3, 10);
    expect(potOddsNeeded(10, 0)).toBe(0);
  });
});
