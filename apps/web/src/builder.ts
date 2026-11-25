import { validateHeuristicGenome, type HeuristicGenome } from "@ai-poker/agents";

/**
 * The bot builder's three sliders, each a whole number from 0 to 100, and the heuristic genome they set.
 * Pure: the same settings always give the same genome, so a saved bot always plays the same way.
 *
 *  - Tightness: how strong a hand must be before the bot plays. It sets the call threshold, from 0.05
 *    (plays almost everything) to 0.60 (plays only strong hands).
 *  - Aggression: how readily it raises instead of calling. It sets the raise threshold, from 0.90
 *    (rarely raises) down to 0.30 (raises with medium hands), never below the call threshold.
 *  - Bluff rate: how often it raises with weak cards anyway, from 0% to 50%.
 */
export type BotSettings = Readonly<{ tightness: number; aggression: number; bluff: number }>;

export const SETTING_MIN = 0;
export const SETTING_MAX = 100;

/** Close to the built-in heuristic genome (calls from 0.35, raises from 0.62, bluffs 12%). */
export const DEFAULT_SETTINGS: BotSettings = { tightness: 55, aggression: 47, bluff: 24 };

export const isSetting = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= SETTING_MIN && value <= SETTING_MAX;

export function areSettings(value: unknown): value is BotSettings {
  if (!value || typeof value !== "object") return false;
  const { tightness, aggression, bluff } = value as Record<string, unknown>;
  return isSetting(tightness) && isSetting(aggression) && isSetting(bluff);
}

export function settingsToGenome(settings: BotSettings): HeuristicGenome {
  if (!areSettings(settings)) throw new Error("Bot settings must be whole numbers from 0 to 100");
  const callThreshold = 0.05 + 0.55 * (settings.tightness / 100);
  const raiseThreshold = Math.max(callThreshold, 0.9 - 0.6 * (settings.aggression / 100));
  const bluffFrequency = 0.5 * (settings.bluff / 100);
  const genome = { callThreshold, raiseThreshold, bluffFrequency };
  validateHeuristicGenome(genome);
  return genome;
}

/** Which of five word steps a setting falls in: 0 to 19, 20 to 39, 40 to 59, 60 to 79, 80 to 100. */
export const settingStep = (value: number): 0 | 1 | 2 | 3 | 4 => Math.min(4, Math.floor(value / 20)) as 0 | 1 | 2 | 3 | 4;
