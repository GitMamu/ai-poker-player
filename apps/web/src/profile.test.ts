import { describe, expect, it } from "vitest";
import { legalActions, type Action } from "@ai-poker/poker-engine";
import {
  createHeuristicAgent, createSearchAgent, defaultHeuristicGenome, defaultSearchSettings, evaluateMirroredMatchup, validateHeuristicGenome,
  type Agent, type SearchSettings
} from "@ai-poker/agents";
import {
  BLUFF_BOOST, BLUFF_CEILING, CALLS_TOO_MUCH, FOLDS_TOO_MUCH, MIN_BETS_FACED, MIN_PROFILE_HANDS, RAISES_A_LOT,
  READER_BLUFF, READER_RAISE_EDGE, adaptGenome, buildProfile, findLeaks, readerSettings, type Profile
} from "./profile.js";
import { computeStats } from "./stats.js";

const profile = (overrides: Partial<Profile> = {}): Profile => ({
  hands: 40, ready: true, vpip: 0.7, pfr: 0.2, betsFaced: 30, foldToBet: 0.3, ...overrides
});
const base = defaultHeuristicGenome;

describe("profile", () => {
  it("is ready from ten hands, and not before", () => {
    expect(buildProfile(computeStats([])).ready).toBe(false);
    const nine = { ...computeStats([]), hands: MIN_PROFILE_HANDS - 1, vpip: 0.5, pfr: 0.1, betsFaced: 4, foldToBet: 0.5 };
    const ten = { ...nine, hands: MIN_PROFILE_HANDS };
    expect(buildProfile(nine)).toMatchObject({ hands: 9, ready: false, vpip: 0.5, pfr: 0.1, betsFaced: 4, foldToBet: 0.5 });
    expect(buildProfile(ten).ready).toBe(true);
  });

  it("finds no leak in balanced play, or before the profile is ready", () => {
    expect(findLeaks(profile())).toEqual([]);
    expect(findLeaks(profile({ ready: false, hands: 9, foldToBet: 0.9, pfr: 0.9 }))).toEqual([]);
  });

  it("finds a player who folds too much, at the threshold, with enough bets faced", () => {
    expect(findLeaks(profile({ foldToBet: FOLDS_TOO_MUCH }))).toEqual(["folds-too-much"]);
    expect(findLeaks(profile({ foldToBet: FOLDS_TOO_MUCH - 0.01 }))).toEqual([]);
    expect(findLeaks(profile({ foldToBet: 0.9, betsFaced: MIN_BETS_FACED - 1 }))).toEqual([]);
    expect(findLeaks(profile({ foldToBet: 0.9, betsFaced: MIN_BETS_FACED }))).toEqual(["folds-too-much"]);
  });

  it("finds a player who almost never folds, and one who raises a lot", () => {
    expect(findLeaks(profile({ foldToBet: CALLS_TOO_MUCH }))).toEqual(["calls-too-much"]);
    expect(findLeaks(profile({ foldToBet: CALLS_TOO_MUCH + 0.01 }))).toEqual([]);
    expect(findLeaks(profile({ foldToBet: 0, betsFaced: MIN_BETS_FACED - 1 }))).toEqual([]);
    expect(findLeaks(profile({ foldToBet: null, betsFaced: 0 }))).toEqual([]);
    expect(findLeaks(profile({ pfr: RAISES_A_LOT }))).toEqual(["raises-a-lot"]);
    expect(findLeaks(profile({ pfr: RAISES_A_LOT - 0.01 }))).toEqual([]);
    // Raising about half your hands is ordinary heads-up play, not a habit to exploit.
    expect(findLeaks(profile({ pfr: 0.55 }))).toEqual([]);
    expect(findLeaks(profile({ foldToBet: 0.1, pfr: 0.8 }))).toEqual(["calls-too-much", "raises-a-lot"]);
  });

  it("never lists two habits that call for opposite moves: folding to bets hides raising a lot", () => {
    expect(findLeaks(profile({ foldToBet: 0.8, pfr: 0.9 }))).toEqual(["folds-too-much"]);
    expect(findLeaks(profile({ foldToBet: 0.8, pfr: 0.2 }))).toEqual(["folds-too-much"]);
  });
});

describe("adapted genome", () => {
  it("keeps the normal style when there is nothing to exploit or too little data", () => {
    expect(adaptGenome(profile())).toEqual(base);
    expect(adaptGenome(profile({ ready: false, hands: 3, foldToBet: 1 }))).toEqual(base);
  });

  it("bluffs 15 points more against a player who folds a lot, up to a ceiling", () => {
    expect(adaptGenome(profile({ foldToBet: 0.8 })).bluffFrequency).toBeCloseTo(base.bluffFrequency + BLUFF_BOOST, 12);
    const bluffy = { ...base, bluffFrequency: 0.4 };
    expect(adaptGenome(profile({ foldToBet: 0.8 }), bluffy).bluffFrequency).toBe(BLUFF_CEILING);
  });

  it("stops bluffing against a player who rarely folds, or who raises a lot", () => {
    expect(adaptGenome(profile({ foldToBet: 0.05 })).bluffFrequency).toBe(0);
    expect(adaptGenome(profile({ pfr: 0.9 })).bluffFrequency).toBe(0);
  });

  it("lets the fold habit win when it clashes with raising: a player who folds is still bluffed", () => {
    expect(adaptGenome(profile({ foldToBet: 0.8, pfr: 0.9 })).bluffFrequency).toBeGreaterThan(base.bluffFrequency);
  });

  it("changes only the bluff frequency and always gives a valid genome", () => {
    for (const p of [profile(), profile({ foldToBet: 0.9 }), profile({ foldToBet: 0 }), profile({ pfr: 1 })]) {
      const adapted = adaptGenome(p);
      expect(() => validateHeuristicGenome(adapted)).not.toThrow();
      expect({ ...adapted, bluffFrequency: 0 }).toEqual({ ...base, bluffFrequency: 0 });
    }
  });
});

/**
 * The evidence behind the rules: bots built with each habit, and how the adapted bot does against
 * them on mirrored deals it has never seen, compared with the normal bot.
 */
describe("adapting helps against the habit it found", () => {
  const SEED = 8_000_000;
  const DEALS = 2_000;
  const pick = (choose: (actions: readonly Action[]) => Action): Agent => ({ state, playerIndex, rngState }) =>
    ({ action: choose(legalActions(state, playerIndex)), rngState });
  const first = (actions: readonly Action[], ...types: Action["type"][]): Action => {
    for (const type of types) {
      const found = actions.find((action) => action.type === type);
      if (found) return found;
    }
    return actions[0]!;
  };
  const folder = pick((actions) => (actions.some((action) => action.type === "call") ? first(actions, "fold") : first(actions, "check")));
  const caller = pick((actions) => first(actions, "check", "call"));
  const raiser = pick((actions) => first(actions, "raise", "check", "call"));
  const tightRaiser = createHeuristicAgent({ callThreshold: 0.2, raiseThreshold: 0.8, bluffFrequency: 0 });
  const result = (genome: typeof base, opponent: Agent) =>
    evaluateMirroredMatchup(createHeuristicAgent(genome), opponent, SEED, DEALS);

  it("wins clearly more against a player who folds to every bet once it bluffs more", () => {
    const normal = result(base, folder);
    const adapted = result(adaptGenome(profile({ foldToBet: 0.9 })), folder);
    expect(adapted.confidence95AgentANetChipsPerDeal[0]).toBeGreaterThan(normal.confidence95AgentANetChipsPerDeal[1]);
  });

  it.each([
    ["never folds", caller, { foldToBet: 0 }],
    ["always raises", raiser, { pfr: 1 }],
    ["raises only strong hands", tightRaiser, { pfr: 1 }]
  ])("does better against a player who %s once it stops bluffing, and bluffing more would do worse", (_name, opponent, habit) => {
    const normal = result(base, opponent);
    const adapted = result(adaptGenome(profile(habit)), opponent);
    const bluffMore = result({ ...base, bluffFrequency: base.bluffFrequency + BLUFF_BOOST }, opponent);
    expect(adapted.meanAgentANetChipsPerDeal).toBeGreaterThanOrEqual(normal.meanAgentANetChipsPerDeal);
    expect(bluffMore.meanAgentANetChipsPerDeal).toBeLessThan(normal.meanAgentANetChipsPerDeal);
  });
}, 120_000);

describe("the Reader's settings", () => {
  it("play like the Thinker until there is a habit to use", () => {
    expect(readerSettings(profile())).toEqual(defaultSearchSettings);
    expect(readerSettings(profile({ ready: false, hands: 3, foldToBet: 1 }))).toEqual(defaultSearchSettings);
  });

  it("bluff a player who folds a lot, and stop bluffing and bet thinner against one who calls or raises a lot", () => {
    expect(readerSettings(profile({ foldToBet: 0.8 }))).toEqual({ ...defaultSearchSettings, bluffFrequency: READER_BLUFF });
    const value = { ...defaultSearchSettings, bluffFrequency: 0, raiseEdge: READER_RAISE_EDGE };
    expect(readerSettings(profile({ foldToBet: 0.05 }))).toEqual(value);
    expect(readerSettings(profile({ pfr: 0.9 }))).toEqual(value);
    // A player who folds is still bluffed, whatever else they do (the same priority as findLeaks).
    expect(readerSettings(profile({ foldToBet: 0.8, pfr: 0.9 })).bluffFrequency).toBe(READER_BLUFF);
  });
});

/**
 * The evidence for the Reader, on deals it was not measured on (those were 9,000,000 on). Each change is
 * compared with the plain Thinker on the same deals, two at a time, so the luck of the cards cancels out.
 */
describe("reading helps the Thinker against the habit it found", () => {
  const SEED = 7_000_000;
  const DEALS = 1_000;
  const pick = (choose: (actions: readonly Action[]) => Action): Agent => ({ state, playerIndex, rngState }) =>
    ({ action: choose(legalActions(state, playerIndex)), rngState });
  const first = (actions: readonly Action[], ...types: Action["type"][]): Action => {
    for (const type of types) {
      const found = actions.find((action) => action.type === type);
      if (found) return found;
    }
    return actions[0]!;
  };
  const folder = createHeuristicAgent({ callThreshold: 0.6, raiseThreshold: 0.75, bluffFrequency: 0 });
  const caller = pick((actions) => first(actions, "check", "call"));
  const raiser = createHeuristicAgent({ callThreshold: 0.1, raiseThreshold: 0.2, bluffFrequency: 0.4 });
  /** Mean extra chips per deal of `settings` over the plain Thinker, with a 95% range, from paired blocks of two deals. */
  const gain = (settings: SearchSettings, opponent: Agent, deals = DEALS) => {
    const changed = createSearchAgent(settings);
    const plain = createSearchAgent(defaultSearchSettings);
    const blocks: number[] = [];
    for (let offset = 0; offset < deals; offset += 2) {
      blocks.push(evaluateMirroredMatchup(changed, opponent, SEED + offset, 2).meanAgentANetChipsPerDeal -
        evaluateMirroredMatchup(plain, opponent, SEED + offset, 2).meanAgentANetChipsPerDeal);
    }
    const mean = blocks.reduce((sum, value) => sum + value, 0) / blocks.length;
    const sd = Math.sqrt(blocks.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (blocks.length - 1));
    const half = 1.96 * sd / Math.sqrt(blocks.length);
    return { mean, low: mean - half, high: mean + half };
  };
  const bluffs = readerSettings(profile({ foldToBet: 0.8 }));
  const valueBets = readerSettings(profile({ foldToBet: 0.05 }));

  it("wins more against a player who folds to most bets once it bluffs more", () => {
    // The gain is smaller (about 0.15 chips per deal), so it needs more deals to show.
    expect(gain(bluffs, folder, 4_000).low).toBeGreaterThan(0);
  });

  it.each([["never folds", caller], ["raises almost everything", raiser]])(
    "wins more against a player who %s once it stops bluffing and bets thinner", (_name, opponent) => {
      expect(gain(valueBets, opponent).low).toBeGreaterThan(0);
    });

  it("would lose chips by bluffing more against a player who never folds: reading the player matters", () => {
    expect(gain(bluffs, caller).high).toBeLessThan(0);
  });
}, 120_000);
