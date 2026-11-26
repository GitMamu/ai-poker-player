import { describe, expect, it } from "vitest";
import { defaultHeuristicGenome, type HeuristicGenome } from "@ai-poker/agents";
import type { EvolutionStep, EvolvedGenome } from "@ai-poker/evolution";
import { CHAMPION_GENOME } from "./bots.js";
import { LAB_LIMITS } from "./lab.js";
import { evaluateMirroredMatchup } from "@ai-poker/agents";
import { evolvedBot, resolveBot } from "./bots.js";
import { YARDSTICK_BOT_IDS, YARDSTICK_DEALS, YARDSTICK_SEED_OFFSET, measureLeader, strategyChange, winRate, type GenerationPoint } from "./evolveTrend.js";

/** Only the parts of a step that measuring looks at. */
function stepWith(survivors: readonly EvolvedGenome[], generation = 0): EvolutionStep {
  return { generation, selectedParents: survivors } as unknown as EvolutionStep;
}
const bot = (id: string, genome: HeuristicGenome): EvolvedGenome => ({ id, generation: 0, parentId: null, genome });
// A bot that almost never calls or raises, so it folds nearly everything and bleeds its blind.
const TIMID: HeuristicGenome = { callThreshold: 0.98, raiseThreshold: 0.99, bluffFrequency: 0 };

describe("measuring the best bot of a generation", () => {
  it("plays 200 deals against each of five built-in bots, and counts every deal once", () => {
    expect(YARDSTICK_BOT_IDS).toEqual(["random", "check-call", "conservative", "aggressive", "probability"]);
    const point = measureLeader(stepWith([bot("a", defaultHeuristicGenome)], 3), 42);
    expect(point.deals).toBe(5 * YARDSTICK_DEALS);
    expect(point.dealsWon + point.dealsLost + point.dealsTied).toBe(1_000);
    expect(point).toMatchObject({ generation: 3, leaderId: "a", genome: defaultHeuristicGenome });
    expect(Number.isFinite(point.chipsPerDeal)).toBe(true);
  });

  it("measures the first survivor, which is the best", () => {
    const point = measureLeader(stepWith([bot("best", CHAMPION_GENOME), bot("second", TIMID)]), 42);
    expect(point.leaderId).toBe("best");
    expect(point.genome).toBe(CHAMPION_GENOME);
  });

  it("separates a strong bot from a weak one", () => {
    const strong = measureLeader(stepWith([bot("strong", CHAMPION_GENOME)]), 42);
    const weak = measureLeader(stepWith([bot("weak", TIMID)]), 42);
    expect(strong.dealsWon).toBeGreaterThan(strong.dealsLost);
    expect(strong.chipsPerDeal).toBeGreaterThan(0);
    expect(weak.dealsLost).toBeGreaterThan(weak.dealsWon);
    expect(weak.chipsPerDeal).toBeLessThan(0);
    expect(strong.dealsWon).toBeGreaterThan(weak.dealsWon);
  });

  it("plays the same deals for every generation, so only the bot makes a difference", () => {
    const survivors = [bot("same", CHAMPION_GENOME)];
    const first = measureLeader(stepWith(survivors, 0), 42);
    const later = measureLeader(stepWith(survivors, 6), 42);
    expect({ ...later, generation: 0 }).toEqual(first);
    expect(later.generation).toBe(6);
  });

  it("uses the run's seed, so a different seed plays different deals", () => {
    const survivors = [bot("same", CHAMPION_GENOME)];
    expect(measureLeader(stepWith(survivors), 43)).not.toEqual(measureLeader(stepWith(survivors), 42));
    expect(measureLeader(stepWith(survivors), 42)).toEqual(measureLeader(stepWith(survivors), 42));
  });

  it("works with the largest seed a run may have", () => {
    const point = measureLeader(stepWith([bot("a", defaultHeuristicGenome)]), 0xffff_ffff);
    expect(point.dealsWon + point.dealsLost + point.dealsTied).toBe(1_000);
  });

  it("refuses a generation without survivors", () => {
    expect(() => measureLeader(stepWith([]), 42)).toThrow("no survivors");
  });

  it("keeps its deals clear of the deals used to breed and to pick, for every run the page allows", () => {
    // The largest population is the survivors plus their children; every pair plays once.
    const population = LAB_LIMITS.evolveEliteCount.max * (1 + LAB_LIMITS.evolveChildrenPerParent.max);
    const matchups = (population * (population - 1)) / 2;
    const span = matchups * LAB_LIMITS.evolveDealsPerMatchup.max + LAB_LIMITS.evolveGenerations.max;
    const heldOutOffset = 1_000_000; // the evolution package's offset for picking deals
    expect(span).toBeLessThan(heldOutOffset); // breeding deals end before picking deals start
    expect(heldOutOffset + span).toBeLessThan(YARDSTICK_SEED_OFFSET); // and picking deals end before these start
  });

  it("keeps them clear of those deals for seeds near the top of the range too, where seeds wrap round 2^32", () => {
    const period = 2 ** 32;
    const population = LAB_LIMITS.evolveEliteCount.max * (1 + LAB_LIMITS.evolveChildrenPerParent.max);
    const span = ((population * (population - 1)) / 2) * LAB_LIMITS.evolveDealsPerMatchup.max + LAB_LIMITS.evolveGenerations.max;
    type Range = { start: number; length: number };
    const modulo = (value: number) => ((value % period) + period) % period;
    // Two stretches of seeds on a circle of 2^32 seeds are apart if each starts at least the other's length after the other's start.
    const apart = (a: Range, b: Range) => modulo(b.start - a.start) >= a.length && modulo(a.start - b.start) >= b.length;
    for (const seed of [0, 42, 2 ** 31, period - 1_000_000, period - 1]) {
      const breeding = { start: seed, length: span };
      const picking = { start: seed + 1_000_000, length: span };
      const yardstick = { start: seed + YARDSTICK_SEED_OFFSET, length: YARDSTICK_BOT_IDS.length * YARDSTICK_DEALS };
      expect(apart(breeding, yardstick), `seed ${seed}: breeding deals`).toBe(true);
      expect(apart(picking, yardstick), `seed ${seed}: picking deals`).toBe(true);
    }
  });

  it("relies on the engine reading a seed past 2^32 as the seed it wraps to, which it does", () => {
    const survivors = [bot("a", defaultHeuristicGenome)];
    // The yardstick deals start at seed + 2,000,000, so for the largest seed they start past 2^32.
    const top = 0xffff_ffff;
    expect(measureLeader(stepWith(survivors), top)).toEqual(measureLeader(stepWith(survivors), top - 2 ** 32));
  });
});

describe("the luck range around a generation's chips per deal", () => {
  it("is the 95% range of the average over the five opponents, worked out from each matchup's spread", () => {
    const survivors = [bot("a", CHAMPION_GENOME)];
    const point = measureLeader(stepWith(survivors), 42);
    // Recompute it from the five matchups, the way the page's other 95% ranges are made: 1.96 standard errors.
    const agent = evolvedBot("a", CHAMPION_GENOME).agent;
    const matchups = YARDSTICK_BOT_IDS.map((id, index) => evaluateMirroredMatchup(agent, resolveBot({ id }).agent, 42 + YARDSTICK_SEED_OFFSET + index * YARDSTICK_DEALS, YARDSTICK_DEALS));
    const mean = matchups.reduce((sum, m) => sum + m.meanAgentANetChipsPerDeal, 0) / 5;
    const standardError = Math.sqrt(matchups.reduce((sum, m) => sum + m.standardDeviationAgentANetChipsPerDeal ** 2 / YARDSTICK_DEALS, 0)) / 5;
    expect(point.chipsPerDeal).toBeCloseTo(mean, 10);
    expect(point.chipsPerDealRange).toBeCloseTo(1.96 * standardError, 10);
  });

  it("is a few chips wide for 1,000 deals, wide enough that small steps between generations are not news", () => {
    const point = measureLeader(stepWith([bot("a", CHAMPION_GENOME)]), 42);
    expect(point.chipsPerDealRange).toBeGreaterThan(0.3);
    expect(point.chipsPerDealRange).toBeLessThan(5);
  });
});

describe("win rate", () => {
  const point = (dealsWon: number, dealsLost: number, dealsTied: number): GenerationPoint => ({
    generation: 0, leaderId: "a", genome: defaultHeuristicGenome, deals: dealsWon + dealsLost + dealsTied, dealsWon, dealsLost, dealsTied, chipsPerDeal: 0, chipsPerDealRange: 0
  });

  it("is the share of the deals that were not level which were won", () => {
    expect(winRate(point(387, 240, 373))).toBeCloseTo(387 / 627, 12);
    expect(winRate(point(10, 0, 990))).toBe(1);
    expect(winRate(point(0, 10, 990))).toBe(0);
  });

  it("does not count level deals either way", () => {
    expect(winRate(point(30, 30, 0))).toBe(0.5);
    expect(winRate(point(30, 30, 940))).toBe(0.5);
  });

  it("is missing when every deal was level, instead of dividing by zero", () => {
    expect(winRate(point(0, 0, 1000))).toBeNull();
  });
});

describe("how the strategy changed", () => {
  const base: HeuristicGenome = { callThreshold: 0.45, raiseThreshold: 0.65, bluffFrequency: 0.1 };

  it("is zero for the same strategy", () => {
    expect(strategyChange(base, base)).toEqual({ callThreshold: 0, raiseThreshold: 0, bluffFrequency: 0 });
  });

  it("gives each setting's move in percentage points, up positive and down negative", () => {
    expect(strategyChange(base, { callThreshold: 0.5, raiseThreshold: 0.6, bluffFrequency: 0.1 })).toEqual({ callThreshold: 5, raiseThreshold: -5, bluffFrequency: 0 });
    expect(strategyChange(base, { callThreshold: 0.45, raiseThreshold: 0.65, bluffFrequency: 0.25 })).toEqual({ callThreshold: 0, raiseThreshold: 0, bluffFrequency: 15 });
  });

  it("measures what the page shows: two values that show the same percentage have not changed", () => {
    // 0.454 and 0.446 both show as 45%.
    expect(strategyChange({ ...base, callThreshold: 0.446 }, { ...base, callThreshold: 0.454 }).callThreshold).toBe(0);
    // 0.454 shows as 45%, 0.456 as 46%: a visible step of one.
    expect(strategyChange({ ...base, callThreshold: 0.454 }, { ...base, callThreshold: 0.456 }).callThreshold).toBe(1);
  });
});
