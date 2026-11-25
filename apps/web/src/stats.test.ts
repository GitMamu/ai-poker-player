import { describe, expect, it } from "vitest";
import { createMultiwayGame, applyAction, dealNextStreet, isBettingRoundComplete, legalActions, showdown } from "@ai-poker/poker-engine";
import { archiveHand, type ArchivedHand } from "./handArchive.js";
import { computeStats, summarizeHand } from "./stats.js";
import { checkOrCall, foldWhenPossible, playHand, raiseWhenPossible } from "./testHands.js";

const saved = (seed: number, chooser = checkOrCall, opponent = "check-call"): ArchivedHand =>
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

describe("stats", () => {
  it("has zeros and no ratios before any hand is saved", () => {
    const stats = computeStats([]);
    expect(stats).toMatchObject({ hands: 0, skipped: 0, wins: 0, losses: 0, ties: 0, netChips: 0, winRate: 0, chipsPerHand: 0, decisions: 0 });
    expect(stats.foldToBet).toBeNull();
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
    // The button folds its first decision: it owes the big blind, so it is facing a bet.
    expect(folding).toMatchObject({ hands: 2, losses: 2, wins: 0, folds: 2, decisions: 2, netChips: -2 });
    expect(folding.foldToBet).toBe(1);
    expect(folding.vpip).toBe(0);

    const calling = computeStats([saved(3)]);
    expect(calling.folds).toBe(0);
    expect(calling.calls).toBe(1);
    expect(calling.checks).toBeGreaterThan(0);
    expect(calling.raises).toBe(0);
    expect(calling.foldToBet).toBe(0);
    expect(calling.vpip).toBe(1);
    expect(calling.pfr).toBe(0);
    expect(calling.aggression).toBe(0);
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
