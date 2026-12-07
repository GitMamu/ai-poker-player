import { describe, expect, it } from "vitest";
import { evaluateMirroredMatchup, validateHeuristicGenome } from "@ai-poker/agents";
import { BUILT_IN_BOTS, CHAMPION_GENOME, CHAMPION_RUN, resolveBot } from "./bots.js";
import { runEvolveLab, type EvolveRequest } from "./lab.js";
import { DIFFICULTY_LEVELS, levelForBot } from "./difficulty.js";
import { NETWORK_ID } from "./networkBot.js";

/**
 * Mirrored deals from this seed on. The Champion was bred on seeds 21 to about 13,000 and checked
 * on 1,000,021 to about 1,013,000, so this range is fresh for it as well.
 */
const TEST_SEED = 5_000_000;
/** The levels played by built-in bots: every level but Grandmaster, the neural net. */
const RULE_LEVELS = DIFFICULTY_LEVELS.filter((level) => level.botId !== NETWORK_ID);
const DEALS = 2_000;

describe("difficulty levels", () => {
  it("map to distinct bots, easiest first: built-in bots, then the neural net on top", () => {
    const botIds = DIFFICULTY_LEVELS.map((level) => level.botId);
    expect(new Set(botIds).size).toBe(botIds.length);
    for (const botId of RULE_LEVELS.map((level) => level.botId)) expect(BUILT_IN_BOTS.some((bot) => bot.id === botId)).toBe(true);
    expect(DIFFICULTY_LEVELS.map((level) => level.id)).toEqual(["beginner", "easy", "medium", "hard", "expert", "champion", "master", "grandmaster"]);
    // Grandmaster loads its weights only when picked, so it is not a built-in bot; the promotion gate
    // (scripts/promotion.ts) measured it above the Thinker, and promotion.test.ts checks the record.
    expect(DIFFICULTY_LEVELS.at(-1)!.botId).toBe(NETWORK_ID);
    expect(BUILT_IN_BOTS.some((bot) => bot.id === NETWORK_ID)).toBe(false);
  });

  it("find the level of a bot, and none for a bot you bred yourself", () => {
    expect(levelForBot("random")).toBe("beginner");
    expect(levelForBot("check-call")).toBe("medium");
    expect(levelForBot("champion")).toBe("champion");
    expect(levelForBot("search")).toBe("master");
    expect(levelForBot(NETWORK_ID)).toBe("grandmaster");
    expect(levelForBot("seed-balanced-g1-2")).toBeNull();
  });

  it("record the Champion's evolution run in the shape `npm run champion:verify` runs it", () => {
    // champion:verify re-runs this exact request (about 20 seconds); here a short run proves it is accepted.
    const request: EvolveRequest = { kind: "evolve", ...CHAMPION_RUN };
    const short = runEvolveLab({ ...request, generations: 1, dealsPerMatchup: 10 });
    expect(short.champion.genome).toBeDefined();
  });

  it("use a valid champion genome that resolves as a built-in bot", () => {
    expect(() => validateHeuristicGenome(CHAMPION_GENOME)).not.toThrow();
    expect(resolveBot({ id: "champion" }).id).toBe("champion");
  });

  it("get harder in order: each level beats the one below on mirrored deals, with a 95% range above zero", () => {
    const agents = RULE_LEVELS.map((level) => resolveBot({ id: level.botId }).agent);
    for (let index = 1; index < agents.length; index += 1) {
      const result = evaluateMirroredMatchup(agents[index]!, agents[index - 1]!, TEST_SEED, DEALS);
      const [low] = result.confidence95AgentANetChipsPerDeal;
      expect(
        low,
        `${DIFFICULTY_LEVELS[index]!.id} vs ${DIFFICULTY_LEVELS[index - 1]!.id}: ${result.meanAgentANetChipsPerDeal.toFixed(2)} chips per deal`
      ).toBeGreaterThan(0);
    }
  }, 120_000);

  it("make the Champion beat every bot below it, not only the level below it", () => {
    const champion = resolveBot({ id: "champion" }).agent;
    for (const bot of BUILT_IN_BOTS.filter((candidate) => candidate.id !== "champion" && candidate.id !== "search")) {
      const result = evaluateMirroredMatchup(champion, bot.agent, TEST_SEED, DEALS);
      const [low] = result.confidence95AgentANetChipsPerDeal;
      expect(low, `champion vs ${bot.id}: ${result.meanAgentANetChipsPerDeal.toFixed(2)} chips per deal`).toBeGreaterThan(0);
    }
  }, 120_000);

  it("make the Thinker (Master), the top built-in level, beat every other built-in bot", () => {
    const top = resolveBot({ id: "search" }).agent;
    for (const bot of BUILT_IN_BOTS.filter((candidate) => candidate.id !== "search")) {
      const result = evaluateMirroredMatchup(top, bot.agent, TEST_SEED, DEALS);
      const [low] = result.confidence95AgentANetChipsPerDeal;
      expect(low, `master vs ${bot.id}: ${result.meanAgentANetChipsPerDeal.toFixed(2)} chips per deal`).toBeGreaterThan(0);
    }
  }, 120_000);
});
