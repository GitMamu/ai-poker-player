import { describe, expect, it } from "vitest";
import { cardLabel, createHeadsUpGame } from "@ai-poker/poker-engine";
import { resolveBot } from "./bots.js";
import { FOLD_MARGIN, VERDICT_MARGIN } from "./coach.js";
import { CRITIQUE_RECORD_VERSION, critiqueBot, toJsonLines } from "./critique.js";
import { runCritiqueLab } from "./lab.js";

const critique = (botId: string, opponentId = "search", deals = 60, seed = 42) =>
  critiqueBot(resolveBot({ id: botId }).agent, botId, resolveBot({ id: opponentId }).agent, opponentId, deals, seed);

describe("self-critique", () => {
  it("plays every deal twice with the seats swapped, and counts every decision of the bot once", () => {
    const report = critique("champion");
    expect(report.hands).toBe(120);
    expect(report.decisions).toBeGreaterThan(report.hands);
    const streets = Object.values(report.byStreet);
    expect(streets.reduce((sum, street) => sum + street.decisions, 0)).toBe(report.decisions);
    expect(streets.reduce((sum, street) => sum + street.mistakes, 0)).toBe(report.mistakes);
    expect(Object.values(report.byKind).reduce((sum, count) => sum + count, 0)).toBe(report.mistakes);
  });

  it("gives the same report for the same bots, deals and seed", () => {
    expect(critique("probability", "champion", 20, 5)).toEqual(critique("probability", "champion", 20, 5));
  });

  it("flags only what the coach's own rules call a mistake, most expensive first", () => {
    const { records } = critique("random", "champion", 40);
    expect(records.length).toBeGreaterThan(0);
    for (const record of records) {
      if (record.kind === "free-fold") expect(record.action.type === "fold" && record.toCall === 0).toBe(true);
      if (record.kind === "bad-fold") expect(record.action.type === "fold" && record.equity - record.needed > FOLD_MARGIN).toBe(true);
      if (record.kind === "bad-call") expect(record.action.type === "call" && record.needed - record.equity > VERDICT_MARGIN).toBe(true);
      expect(record.chipsLost).toBeGreaterThan(0);
    }
    const lost = records.map((record) => record.chipsLost);
    expect(lost).toEqual([...lost].sort((a, b) => b - a));
  });

  it("records the bot's own cards only, as dealt, so the hand can be dealt again", () => {
    for (const record of critique("champion", "search", 40).records) {
      const dealt = createHeadsUpGame(record.dealSeed).players[record.seat]!.holeCards.map(cardLabel);
      expect(record.hole).toEqual(dealt);
      expect(record.bot).toBe("champion");
      expect(record.version).toBe(CRITIQUE_RECORD_VERSION);
    }
  });

  it("finds the Calculator folding when checking was free, ranks Random worst, and finds nothing the Thinker does wrong by its own yardstick", () => {
    expect(critique("probability").byKind["free-fold"]).toBeGreaterThan(0);
    const random = critique("random");
    const champion = critique("champion");
    expect(random.mistakes / random.decisions).toBeGreaterThan(champion.mistakes / champion.decisions);
    expect(critique("search", "champion").mistakes).toBe(0);
  }, 30_000); // Plays the Thinker; can pass 5 s while the heavy network tests run alongside.

  it("keeps the bot's own reason with each mistake, and writes records as JSON Lines", () => {
    const { records } = critique("champion", "search", 40);
    expect(records.every((record) => record.reason !== undefined)).toBe(true);
    const lines = toJsonLines(records).trimEnd().split("\n");
    expect(lines).toHaveLength(records.length);
    expect(lines.map((line) => JSON.parse(line))).toEqual(JSON.parse(JSON.stringify(records)));
    expect(toJsonLines([])).toBe("");
  });

  it("runs in the lab only with sensible settings", () => {
    const request = { kind: "critique", bot: { id: "random" }, opponent: { id: "check-call" }, deals: 10, seed: 3 } as const;
    expect(runCritiqueLab(request).report.hands).toBe(20);
    expect(() => runCritiqueLab({ ...request, deals: 9 })).toThrow("deals");
    expect(() => runCritiqueLab({ ...request, deals: 1_001 })).toThrow("deals");
    expect(() => runCritiqueLab({ ...request, seed: -1 })).toThrow("seed");
  });
});
