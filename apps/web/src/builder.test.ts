import { describe, expect, it } from "vitest";
import { createHeuristicAgent, defaultHeuristicGenome, evaluateMirroredMatchup, validateHeuristicGenome } from "@ai-poker/agents";
import { DEFAULT_SETTINGS, SETTING_MAX, SETTING_MIN, areSettings, isSetting, settingStep, settingsToGenome, type BotSettings } from "./builder.js";
import { BUILT_IN_BOTS } from "./bots.js";

const settings = (tightness: number, aggression: number, bluff: number): BotSettings => ({ tightness, aggression, bluff });
const STEPS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

describe("bot builder settings", () => {
  it("map the sliders onto the call threshold, the raise threshold and the bluff rate", () => {
    expect(settingsToGenome(settings(0, 0, 0))).toEqual({ callThreshold: 0.05, raiseThreshold: 0.9, bluffFrequency: 0 });
    // The tightest, most aggressive bot raises with everything it plays: its raise threshold meets its call threshold.
    expect(settingsToGenome(settings(100, 100, 100))).toEqual({ callThreshold: 0.6000000000000001, raiseThreshold: 0.6000000000000001, bluffFrequency: 0.5 });
    expect(settingsToGenome(settings(0, 100, 50)).raiseThreshold).toBeCloseTo(0.3, 12);
    expect(settingsToGenome(settings(100, 0, 50)).callThreshold).toBeCloseTo(0.6, 12);
    expect(settingsToGenome(settings(50, 50, 50)).bluffFrequency).toBeCloseTo(0.25, 12);
  });

  it("start out close to the built-in bot", () => {
    const genome = settingsToGenome(DEFAULT_SETTINGS);
    expect(genome.callThreshold).toBeCloseTo(defaultHeuristicGenome.callThreshold, 1);
    expect(genome.raiseThreshold).toBeCloseTo(defaultHeuristicGenome.raiseThreshold, 1);
    expect(genome.bluffFrequency).toBeCloseTo(defaultHeuristicGenome.bluffFrequency, 1);
  });

  it("always give a valid genome, with the call threshold never above the raise threshold", () => {
    for (const tightness of STEPS) for (const aggression of STEPS) for (const bluff of STEPS) {
      const genome = settingsToGenome(settings(tightness, aggression, bluff));
      expect(() => validateHeuristicGenome(genome), `${tightness}/${aggression}/${bluff}`).not.toThrow();
      expect(genome.callThreshold).toBeLessThanOrEqual(genome.raiseThreshold);
    }
  });

  it("move the right way: tighter calls from stronger hands, more aggressive raises from weaker ones, more bluffing bluffs more", () => {
    for (let index = 1; index < STEPS.length; index += 1) {
      const lower = STEPS[index - 1]!;
      const higher = STEPS[index]!;
      expect(settingsToGenome(settings(higher, 50, 50)).callThreshold).toBeGreaterThan(settingsToGenome(settings(lower, 50, 50)).callThreshold);
      expect(settingsToGenome(settings(0, higher, 50)).raiseThreshold).toBeLessThan(settingsToGenome(settings(0, lower, 50)).raiseThreshold);
      expect(settingsToGenome(settings(50, 50, higher)).bluffFrequency).toBeGreaterThan(settingsToGenome(settings(50, 50, lower)).bluffFrequency);
    }
  });

  it("refuse anything that is not a whole number from 0 to 100", () => {
    for (const bad of [-1, 101, 0.5, Number.NaN, Infinity, "50" as unknown as number, null as unknown as number]) {
      expect(isSetting(bad), String(bad)).toBe(false);
      expect(() => settingsToGenome(settings(bad, 50, 50))).toThrow("whole numbers from 0 to 100");
    }
    expect(isSetting(SETTING_MIN) && isSetting(SETTING_MAX)).toBe(true);
    expect(areSettings({ tightness: 1, aggression: 2 })).toBe(false);
    expect(areSettings(null)).toBe(false);
    expect(areSettings(DEFAULT_SETTINGS)).toBe(true);
  });

  it("describe a setting in five steps", () => {
    expect([0, 19, 20, 39, 40, 59, 60, 79, 80, 100].map(settingStep)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });
});

/** What the sliders promise, measured: a bot built with a setting really plays that way. */
describe("bot builder settings change how the bot plays", () => {
  const SEED = 11_000_000;
  const DEALS = 400;
  const opponent = BUILT_IN_BOTS.find((bot) => bot.id === "check-call")!.agent;
  const shares = (bot: BotSettings) => {
    const { agentATelemetry: t } = evaluateMirroredMatchup(createHeuristicAgent(settingsToGenome(bot)), opponent, SEED, DEALS);
    return { raise: t.raises / t.decisions, fold: t.folds / t.decisions };
  };

  it("raises more often when more aggressive", () => {
    expect(shares(settings(40, 100, 0)).raise).toBeGreaterThan(shares(settings(40, 0, 0)).raise + 0.1);
  });

  it("folds more often when tighter", () => {
    expect(shares(settings(100, 50, 0)).fold).toBeGreaterThan(shares(settings(0, 50, 0)).fold + 0.1);
  });

  it("raises more often with weak cards when it bluffs more", () => {
    // Tight and passive, so every raise it makes is a bluff or a strong hand; bluffing adds raises.
    expect(shares(settings(60, 0, 100)).raise).toBeGreaterThan(shares(settings(60, 0, 0)).raise + 0.05);
  });
});
