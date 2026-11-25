import { describe, expect, it } from "vitest";
import { createMultiwayGame, applyAction, dealNextStreet, isBettingRoundComplete, legalActions, showdown } from "@ai-poker/poker-engine";
import { archiveHand, type ArchivedHand } from "./handArchive.js";
import { computeStats, summarizeHand } from "./stats.js";
import { callsEveryBet, checkOrCall, foldWhenPossible, foldsToRealBets, playHand, raiseWhenPossible } from "./testHands.js";

const saved = (seed: number, chooser: Parameters<typeof playHand>[2] = checkOrCall, opponent = "check-call"): ArchivedHand =>
  archiveHand(playHand(seed, 2, chooser), opponent, seed);

/** Who wins a check-down from this seed, from the engine's own showdown (not from the stats code). */
function checkDownWinners(seed: number): readonly number[] {
  let game = createMultiwayGame(seed, 2);
  while (game.street !== "showdown") {
    game = applyAction(game, checkOrCall(legalActions(game)));
    if (game.street !== "showdown" && isBettingRoundComplete(game)) game = dealNextStreet(game);
  }
  return showdown(game);
}

/** The same saved hand with one equity per decision of yours, all the same value. */
function analyzed(hand: ArchivedHand, equity: number): ArchivedHand {
  const decisions = summarizeHand(hand)!.decisions.length;
  return { ...hand, equities: Array.from({ length: decisions }, () => equity) };
}

describe("stats from the coach", () => {
  it("has no coach numbers until equities are known, and counts the hands still waiting", () => {
    const stats = computeStats([saved(1), saved(2)]);
    expect(stats).toMatchObject({ pendingHands: 2, analyzedHands: 0, coachedDecisions: 0, mistakes: 0, chipsLost: 0 });
    expect(stats.bluffRate).toBeNull();
    expect(stats.worstMistakes).toEqual([]);
  });

  it("finds a mistake and prices it: folding with 90% to win when a 1-chip call into 3 needed 25%", () => {
    const stats = computeStats([analyzed(saved(1, foldWhenPossible), 0.9), analyzed(saved(2, foldWhenPossible), 0.1)]);
    expect(stats).toMatchObject({ analyzedHands: 2, pendingHands: 0, coachedDecisions: 2, mistakes: 1 });
    expect(stats.chipsLost).toBeCloseTo(2.6, 12);
    expect(stats.worstMistakes).toHaveLength(1);
    expect(stats.worstMistakes[0]).toMatchObject({ street: "preflop", action: { type: "fold" }, equity: 0.9, freeFold: false, position: 2 });
    expect(stats.worstMistakes[0]!.chipsLost).toBeCloseTo(2.6, 12);
  });

  it("measures how often your raises are bluffs", () => {
    const strong = computeStats([analyzed(saved(4, raiseWhenPossible), 0.9)]);
    expect(strong.bluffRate).toBe(0);
    const weak = computeStats([analyzed(saved(4, raiseWhenPossible), 0.05)]);
    expect(weak.bluffRate).toBe(1);
    // A check-down hand has no raises, so there is no rate to give.
    expect(computeStats([analyzed(saved(3), 0.5)]).bluffRate).toBeNull();
  });

  it("lists the five most expensive mistakes first", () => {
    const equities = [0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 0.99];
    const hands = equities.map((equity, index) => analyzed(saved(index + 1, foldWhenPossible), equity));
    const worst = computeStats(hands).worstMistakes;
    expect(worst).toHaveLength(5);
    expect(worst.map((entry) => entry.equity)).toEqual([0.99, 0.95, 0.9, 0.8, 0.7]);
    expect(worst.map((entry) => entry.chipsLost)).toEqual([...worst.map((entry) => entry.chipsLost)].sort((a, b) => b - a));
  });

  it("treats a hand whose equities do not match its decisions as not analyzed yet", () => {
    const stats = computeStats([{ ...saved(1), equities: [0.5] }]);
    expect(stats).toMatchObject({ analyzedHands: 0, pendingHands: 1 });
  });
});

describe("stats", () => {
  it("has zeros and no ratios before any hand is saved", () => {
    const stats = computeStats([]);
    expect(stats).toMatchObject({ hands: 0, skipped: 0, wins: 0, losses: 0, ties: 0, netChips: 0, winRate: 0, chipsPerHand: 0, decisions: 0 });
    expect(stats.foldToBet).toBeNull();
    expect(stats.betsFaced).toBe(0);
    expect(stats.aggression).toBeNull();
    expect(stats.recent).toEqual([]);
  });

  it("counts wins, losses, ties and chips from the real result of each hand", () => {
    const seeds = Array.from({ length: 30 }, (_, index) => index + 1);
    const winners = seeds.map(checkDownWinners);
    const expectedWins = winners.filter((w) => w.length === 1 && w[0] === 0).length;
    const expectedLosses = winners.filter((w) => w.length === 1 && w[0] === 1).length;
    const stats = computeStats(seeds.map((seed) => saved(seed)));
    expect(stats.hands).toBe(30);
    expect(stats.wins).toBe(expectedWins);
    expect(stats.losses).toBe(expectedLosses);
    expect(stats.ties).toBe(30 - expectedWins - expectedLosses);
    // A check-down heads-up puts 2 chips in from each side, so a win or loss moves exactly 2.
    expect(stats.netChips).toBe(2 * (expectedWins - expectedLosses));
    expect(stats.winRate).toBeCloseTo(expectedWins / 30, 12);
    expect(stats.chipsPerHand).toBeCloseTo(stats.netChips / 30, 12);
    expect(expectedWins).toBeGreaterThan(0);
    expect(expectedLosses).toBeGreaterThan(0);
  });

  it("counts your folds, checks, calls and raises, and how often you fold to a bet", () => {
    const folding = computeStats([saved(1, foldWhenPossible), saved(2, foldWhenPossible)]);
    // The button folds its first decision: it only owes the rest of the big blind, which is not a bet.
    expect(folding).toMatchObject({ hands: 2, losses: 2, wins: 0, folds: 2, decisions: 2, netChips: -2 });
    expect(folding.betsFaced).toBe(0);
    expect(folding.foldToBet).toBeNull();
    expect(folding.vpip).toBe(0);

    const calling = computeStats([saved(3)]);
    expect(calling.folds).toBe(0);
    expect(calling.calls).toBe(1);
    expect(calling.checks).toBeGreaterThan(0);
    expect(calling.raises).toBe(0);
    // Calling the blind and then checking down never faces a real bet either.
    expect(calling.betsFaced).toBe(0);
    expect(calling.foldToBet).toBeNull();
    expect(calling.vpip).toBe(1);
    expect(calling.pfr).toBe(0);
    expect(calling.aggression).toBe(0);
  });

  it("counts a fold to a real raise as folding to a bet, and calling every raise as never folding", () => {
    const folds = computeStats([saved(1, foldsToRealBets), saved(2, foldsToRealBets), saved(3, foldsToRealBets)]);
    expect(folds.betsFaced).toBe(3);
    expect(folds.foldToBet).toBe(1);
    const calls = computeStats([saved(1, callsEveryBet), saved(2, callsEveryBet)]);
    expect(calls.betsFaced).toBeGreaterThanOrEqual(2);
    expect(calls.foldToBet).toBe(0);
  });

  it("measures preflop raising and aggression for a player who raises whenever possible", () => {
    const stats = computeStats([saved(4, raiseWhenPossible), saved(5, raiseWhenPossible)]);
    expect(stats.raises).toBeGreaterThan(0);
    expect(stats.pfr).toBe(1);
    expect(stats.vpip).toBe(1);
    expect(stats.decisions).toBe(stats.folds + stats.checks + stats.calls + stats.raises);
  });

  it("groups results by opponent and lists the newest hands first, at most ten", () => {
    const hands = Array.from({ length: 12 }, (_, index) => saved(index + 1, checkOrCall, index % 2 === 0 ? "random" : "aggressive"));
    const stats = computeStats(hands);
    expect(Object.keys(stats.byOpponent).sort()).toEqual(["aggressive", "random"]);
    expect(stats.byOpponent.random!.hands).toBe(6);
    expect(stats.byOpponent.aggressive!.hands).toBe(6);
    expect(stats.byOpponent.random!.netChips + stats.byOpponent.aggressive!.netChips).toBe(stats.netChips);
    expect(stats.recent).toHaveLength(10);
    expect(stats.recent[0]!.id).toBe(hands[11]!.id);
    expect(stats.recent.at(-1)!.id).toBe(hands[2]!.id);
  });

  it("leaves out hands it cannot read or that were never finished, and says how many", () => {
    const unfinished = archiveHand(playHand(8, 2, checkOrCall).slice(0, 2), "random", 8);
    const damaged: ArchivedHand = { id: "bad", savedAt: 1, opponentId: "random", events: "{nope" };
    const stats = computeStats([saved(1), unfinished, damaged]);
    expect(stats.hands).toBe(1);
    expect(stats.skipped).toBe(2);
    expect(summarizeHand(unfinished)).toBeNull();
    expect(summarizeHand(damaged)).toBeNull();
  });

  it("is deterministic: the same saved hands give the same stats", () => {
    const hands = [saved(1), saved(2), saved(3, raiseWhenPossible)];
    expect(computeStats(hands)).toEqual(computeStats(hands));
  });
});
