import { defaultHeuristicGenome, defaultSearchSettings, validateHeuristicGenome, type HeuristicGenome, type SearchSettings } from "@ai-poker/agents";
import type { Stats } from "./stats.js";

/**
 * What an opponent can learn about you from your saved hands, and how the Adaptive bot uses it.
 * Pure: the same stats always give the same profile, leaks and genome.
 *
 * Only the bluff frequency is adapted, because it is the one thing that measurably helps. Against
 * bots built to fold to every bet, bluffing 15 points more won about 0.2 to 0.4 chips per mirrored
 * deal; against bots that never fold, that always raise, or that raise only strong hands, bluffing
 * more lost chips (up to 1.2 per deal at +30 points) and not bluffing was the better choice.
 * Changing the call or raise thresholds showed no reliable gain, so they are left alone.
 * profile.test.ts re-checks these results.
 */

/** Hands needed before the bot trusts its picture of you. */
export const MIN_PROFILE_HANDS = 10;
/** Real bets you must have faced before your fold rate counts as a habit. */
export const MIN_BETS_FACED = 10;
/** You fold to at least this share of real bets: a smart opponent bluffs you more. */
export const FOLDS_TOO_MUCH = 0.45;
/** You fold to at most this share of bets: bluffing you does not work. */
export const CALLS_TOO_MUCH = 0.2;
/**
 * You raise before the flop in at least this share of hands: bluffing into you does not work.
 * Set high on purpose: in heads-up you act first before the flop, so raising about half your
 * hands is ordinary play.
 */
export const RAISES_A_LOT = 0.7;
/** How many points more often the bot bluffs against a player who folds a lot, and its ceiling. */
export const BLUFF_BOOST = 0.15;
export const BLUFF_CEILING = 0.45;

export type Profile = Readonly<{
  /** Hands the profile is built from. */
  hands: number;
  /** True once there are MIN_PROFILE_HANDS hands. Before that nothing is adapted. */
  ready: boolean;
  /** Share of hands where you called or raised before the flop. */
  vpip: number;
  /** Share of hands where you raised before the flop. */
  pfr: number;
  betsFaced: number;
  /** Share of bets you folded to; null when you never faced one. */
  foldToBet: number | null;
}>;

export type Leak = "folds-too-much" | "calls-too-much" | "raises-a-lot";

export function buildProfile(stats: Stats): Profile {
  return {
    hands: stats.hands,
    ready: stats.hands >= MIN_PROFILE_HANDS,
    vpip: stats.vpip,
    pfr: stats.pfr,
    betsFaced: stats.betsFaced,
    foldToBet: stats.foldToBet
  };
}

/**
 * The habits of yours a smart opponent would use. Empty until the profile is ready. A player who
 * folds to bets is bluffed whatever else they do, so that habit hides "raises a lot": the list
 * never holds two habits that call for opposite moves.
 */
export function findLeaks(profile: Profile): Leak[] {
  if (!profile.ready) return [];
  const leaks: Leak[] = [];
  if (profile.foldToBet !== null && profile.betsFaced >= MIN_BETS_FACED) {
    if (profile.foldToBet >= FOLDS_TOO_MUCH) leaks.push("folds-too-much");
    else if (profile.foldToBet <= CALLS_TOO_MUCH) leaks.push("calls-too-much");
  }
  if (profile.pfr >= RAISES_A_LOT && !leaks.includes("folds-too-much")) leaks.push("raises-a-lot");
  return leaks;
}

/**
 * The Adaptive bot's genome for this player. A player who folds a lot is bluffed more; one who
 * rarely folds, or raises a lot, is never bluffed. Anything else, or too little data, keeps `base`.
 */
export function adaptGenome(profile: Profile, base: HeuristicGenome = defaultHeuristicGenome): HeuristicGenome {
  const leaks = findLeaks(profile);
  let bluffFrequency = base.bluffFrequency;
  if (leaks.includes("folds-too-much")) bluffFrequency = Math.min(BLUFF_CEILING, base.bluffFrequency + BLUFF_BOOST);
  else if (leaks.includes("calls-too-much") || leaks.includes("raises-a-lot")) bluffFrequency = 0;
  const adapted = { ...base, bluffFrequency };
  validateHeuristicGenome(adapted);
  return adapted;
}

/**
 * The Reader (roadmap 2.2): the Thinker (strategy search, 2.1) plus this profile of you. Measured the same
 * way as the Adaptive bot, in paired mirrored deals (profile.test.ts re-checks it on fresh seeds):
 * - against a player who folds to many bets, bluffing 30% of the time instead of 5% won about 0.1 to 0.3
 *   more chips per deal; against every other kind of player it lost 0.1 to 0.5, so it is used only here;
 * - against a player who rarely folds or raises a lot, never bluffing and raising with thinner hands
 *   (1.1 instead of 1.3 times a fair share) won about 0.3 to 0.7 more.
 * Raising thinner also helped against most other bots, but not against the Thinker itself, so it is
 * kept for the players it is aimed at rather than made the Thinker's normal style.
 */
export const READER_BLUFF = 0.3;
export const READER_RAISE_EDGE = 1.1;

export function readerSettings(profile: Profile, base: SearchSettings = defaultSearchSettings): SearchSettings {
  const leaks = findLeaks(profile);
  if (leaks.includes("folds-too-much")) return { ...base, bluffFrequency: READER_BLUFF };
  if (leaks.includes("calls-too-much") || leaks.includes("raises-a-lot")) return { ...base, bluffFrequency: 0, raiseEdge: READER_RAISE_EDGE };
  return base;
}
