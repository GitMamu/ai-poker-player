import { describe, expect, it } from "vitest";
import { BUILT_IN_BOTS, resolveBot } from "./bots.js";
import { EVOLUTION_SEED_POPULATION, KUHN_GAME_VALUE, LAB_LIMITS, runEvolveLab, runGauntletLab, runKuhnLab, runLab, runMatchupLab } from "./lab.js";

// Validation command: npm test -- apps/web/src/lab.test.ts (seeds are listed in each request).

describe("bot registry", () => {
  it("resolves every built-in bot and rejects unknown ids", () => {
    for (const bot of BUILT_IN_BOTS) expect(resolveBot({ id: bot.id })).toBe(bot);
    expect(() => resolveBot({ id: "nope" })).toThrow("Unknown bot");
    expect(resolveBot({ id: "g1", genome: EVOLUTION_SEED_POPULATION[0]!.genome }).label).toBe("Evolved g1");
  });

  it("builds the Adaptive bot only from the genome it learned, and says so when that is missing", () => {
    expect(() => resolveBot({ id: "adaptive" })).toThrow("needs the genome it learned");
    const genome = { callThreshold: 0.35, raiseThreshold: 0.62, bluffFrequency: 0.27 };
    const bot = resolveBot({ id: "adaptive", genome });
    expect(bot).toMatchObject({ id: "adaptive", label: "Adaptive", genome });
  });
});

describe("gauntlet lab", () => {
  const genome = { callThreshold: 0.3, raiseThreshold: 0.6, bluffFrequency: 0.1 };
  const request = { kind: "gauntlet", bot: { id: "custom-1", genome }, deals: 40, seed: 7 } as const;

  it("tests one bot against every built-in bot, from its own side, on the deals asked for", () => {
    const result = runGauntletLab(request);
    expect(result.kind).toBe("gauntlet");
    expect(result.rows.map((row) => row.opponentId)).toEqual(BUILT_IN_BOTS.map((bot) => bot.id));
    for (const row of result.rows) {
      expect(row.evaluation.deals).toBe(40);
      expect(row.evaluation.mirroredHands).toBe(80);
      expect(row.evaluation.seed).toBe(7);
      expect(row.evaluation.agentANetChips + row.evaluation.agentBNetChips).toBe(0);
    }
  });

  it("needs the genome of the bot to test: a name alone would pick a built-in bot and pit it against itself", () => {
    expect(() => runGauntletLab({ ...request, bot: { id: "aggressive" } })).toThrow("needs the genome of the bot to test");
    expect(() => runGauntletLab({ ...request, bot: { id: "custom-1" } })).toThrow("needs the genome of the bot to test");
    // A genome under a built-in name is still a genome: it is tested as given, against all six.
    expect(runGauntletLab({ ...request, bot: { id: "aggressive", genome } }).rows).toHaveLength(BUILT_IN_BOTS.length);
  });

  it("refuses a genome that is not valid", () => {
    for (const bad of [
      { callThreshold: Number.NaN, raiseThreshold: 0.6, bluffFrequency: 0.1 },
      { callThreshold: 0.7, raiseThreshold: 0.6, bluffFrequency: 0.1 },
      { callThreshold: 0.3, raiseThreshold: 0.6, bluffFrequency: 2 }
    ]) {
      expect(() => runGauntletLab({ ...request, bot: { id: "custom-1", genome: bad } }), JSON.stringify(bad)).toThrow("Heuristic genome values are invalid");
    }
  });

  it("is repeatable: the same request gives the same result, and runLab dispatches it", () => {
    expect(runGauntletLab(request)).toEqual(runGauntletLab(request));
    expect(runLab(request)).toEqual(runGauntletLab(request));
  });

  it("is checked against the limits", () => {
    expect(() => runGauntletLab({ ...request, deals: LAB_LIMITS.gauntletDeals.min - 1 })).toThrow("deals must be a whole number from 10 to 2,000");
    expect(() => runGauntletLab({ ...request, deals: LAB_LIMITS.gauntletDeals.max + 1 })).toThrow("deals must be a whole number");
    expect(() => runGauntletLab({ ...request, deals: 10.5 })).toThrow("deals must be a whole number");
    expect(() => runGauntletLab({ ...request, seed: -1 })).toThrow("seed must be a whole number");
    expect(() => runGauntletLab({ ...request, bot: { id: "adaptive" } })).toThrow("needs the genome of the bot to test");
  });
});

describe("matchup lab", () => {
  const request = { kind: "matchup", botA: { id: "aggressive" }, botB: { id: "check-call" }, deals: 50, seed: 7 } as const;

  it("is deterministic for a seed and plays every deal in both seats", () => {
    const first = runMatchupLab(request);
    expect(JSON.stringify(runMatchupLab(request))).toBe(JSON.stringify(first));
    expect(first.evaluation.mirroredHands).toBe(100);
    expect(first.evaluation.agentANetChips + first.evaluation.agentBNetChips).toBe(0);
    expect(first.labelA).toBe("Aggressive");
  });

  it("rejects out-of-range requests instead of freezing the worker", () => {
    expect(() => runLab({ ...request, deals: 1_000_000 })).toThrow("deals must be");
    expect(() => runLab({ ...request, seed: -1 })).toThrow("seed must be");
  });
});

describe("Kuhn learning lab", () => {
  const result = runKuhnLab({ kind: "kuhn", iterations: 3_000, evaluationHands: 2_000, seed: 42 });

  it("records checkpoints up to the requested iterations and CFR becomes less exploitable", () => {
    expect(result.checkpoints.map((point) => point.iterations)).toEqual([10, 30, 100, 300, 1_000, 3_000]);
    const first = result.checkpoints[0]!.exploitability;
    const last = result.checkpoints.at(-1)!.exploitability;
    expect(last).toBeLessThan(first);
    expect(last).toBeLessThan(0.05);
    expect(result.cfrExploitability.value).toBeCloseTo(KUHN_GAME_VALUE, 1);
  });

  it("evaluates every policy on the same separate evaluation seed", () => {
    expect(result.evaluationSeed).not.toBe(42);
    const { cfr, qLearning, untrained } = result.vsCautious;
    for (const evaluation of [cfr, qLearning, untrained]) {
      expect(evaluation.seed).toBe(result.evaluationSeed);
      expect(evaluation.hands).toBe(2_000);
    }
  });
});

describe("evolution lab", () => {
  const request = {
    kind: "evolve", generations: 2, eliteCount: 2, childrenPerParent: 2, dealsPerMatchup: 20, mutationRate: 0.05, seed: 42
  } as const;

  it("keeps the top survivors, eliminates the rest, and is reproducible", () => {
    const result = runEvolveLab(request);
    expect(JSON.stringify(runEvolveLab(request))).toBe(JSON.stringify(result));
    expect(result.evolution.steps).toHaveLength(2);
    for (const step of result.evolution.steps) {
      const kept = new Set(step.selectedParents.map((parent) => parent.id));
      expect(kept.size).toBe(2);
      const eliminated = step.population.filter((genome) => !kept.has(genome.id));
      expect(eliminated.length).toBe(step.population.length - 2);
      expect(step.nextGeneration.children).toHaveLength(4);
      expect(step.nextGeneration.children.every((child) => kept.has(child.parentId ?? ""))).toBe(true);
    }
    expect(result.evolution.finalPopulation.map((genome) => genome.id)).toContain(result.champion.id);
  });

  it("rejects runs larger than the browser limits", () => {
    expect(() => runLab({ ...request, generations: 50 })).toThrow("generations must be");
    expect(() => runLab({ ...request, mutationRate: 2 })).toThrow("mutation rate");
  });
});
