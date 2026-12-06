import { describe, expect, it } from "vitest";
import { compareOnTable, createHeuristicAgent, createSearchAgent, defaultSearchSettings, evaluateTable, type Agent } from "@ai-poker/agents";
import { resolveBot } from "./bots.js";
import { readerSettings } from "./profile.js";

/**
 * Roadmap 2.8: the difficulty order at 3- and 6-seat tables, re-checked on seeds the published figures
 * (npm run tables:evaluate, seeds 20,000,000 on) were not measured on. Each line is the higher level
 * against a table full of the level below, every deal played once with it in each seat.
 */
const SEED = 21_000_000;
const bot = (id: string): Agent => resolveBot({ id }).agent;
const table = (candidate: string, field: string, seats: number, deals: number) =>
  evaluateTable(bot(candidate), Array<Agent>(seats - 1).fill(bot(field)), SEED, deals).confidence95ChipsPerHand;

describe("the difficulty order at bigger tables", () => {
  it.each([3, 6])("holds from Hard up to Master at %i seats", (seats) => {
    const ladder = ["check-call", "aggressive", "probability", "champion", "search"];
    for (let i = 1; i < ladder.length; i += 1) {
      expect(table(ladder[i]!, ladder[i - 1]!, seats, 2_000)[0], `${ladder[i]} vs ${ladder[i - 1]}`).toBeGreaterThan(0);
    }
  });

  it("does not hold for Medium over Easy at 6 seats: calling everything loses to a table of careful players", () => {
    expect(table("check-call", "conservative", 2, 1_000)[0]).toBeGreaterThan(0);
    expect(table("check-call", "conservative", 6, 1_000)[1]).toBeLessThan(0);
  });
}, 300_000);

describe("the Reader at bigger tables", () => {
  // Its bluffs against players who fold a lot lost chips at 3 and 6 seats (about -0.02 to -0.04 per hand,
  // seeds 20,000,000 and 23,000,000 on), so it bluffs only in hands dealt heads-up.
  const folder = createHeuristicAgent({ callThreshold: 0.6, raiseThreshold: 0.75, bluffFrequency: 0 });
  const reader = createSearchAgent(readerSettings({ hands: 40, ready: true, vpip: 0.7, pfr: 0.2, betsFaced: 30, foldToBet: 0.8 }));
  const thinker = createSearchAgent(defaultSearchSettings);

  it.each([3, 6])("plays exactly like the Thinker at %i seats, so its bluffs cannot cost chips there", (seats) => {
    expect(compareOnTable(reader, thinker, Array<Agent>(seats - 1).fill(folder), SEED, 100).meanGainPerHand).toBe(0);
  });

  it("still bluffs heads-up", () => {
    expect(compareOnTable(reader, thinker, [folder], SEED, 100).meanGainPerHand).not.toBe(0);
  });
}, 120_000);
