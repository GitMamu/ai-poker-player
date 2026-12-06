import { describe, expect, it } from "vitest";
import { runEvolution } from "@ai-poker/evolution";
import { BUILT_IN_BOTS, resolveBot } from "./bots.js";
import { measureLeader } from "./evolveTrend.js";
import {
  ARENA_MAX_WORK, EVOLUTION_SEED_POPULATION, KUHN_GAME_VALUE, LAB_LIMITS, pickChampion, runArenaLab, runEvolveLab, runGauntletLab, runKuhnLab, runLab, runMatchupLab,
  type LabProgress
} from "./lab.js";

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

describe("arena lab", () => {
  const builtIns = BUILT_IN_BOTS.map((bot) => ({ id: bot.id }));
  const others = builtIns.length - 1;
  const request = { kind: "arena", bots: builtIns, deals: 60, seed: 11 } as const;
  const genome = { callThreshold: 0.3, raiseThreshold: 0.6, bluffFrequency: 0.1 };

  it("plays every bot against every other, once, on the same deals", () => {
    const result = runArenaLab(request);
    expect(result.kind).toBe("arena");
    expect(result.matches).toHaveLength((builtIns.length * others) / 2);
    const pairs = result.matches.map((match) => `${match.botA}|${match.botB}`);
    expect(new Set(pairs).size).toBe((builtIns.length * others) / 2);
    for (const match of result.matches) {
      expect(match.evaluation.deals).toBe(60);
      expect(match.evaluation.seed).toBe(11);
      expect(match.botA).not.toBe(match.botB);
    }
    expect(result.standings.map((standing) => standing.botId).sort()).toEqual(builtIns.map((bot) => bot.id).sort());
  });

  it("scores each bot as its average chips per deal against the others, and the scores add up to zero", () => {
    const result = runArenaLab(request);
    for (const standing of result.standings) {
      const mine = result.matches.filter((match) => match.botA === standing.botId || match.botB === standing.botId);
      expect(mine).toHaveLength(others);
      const expected = mine.reduce((sum, match) => sum + (match.botA === standing.botId ? 1 : -1) * match.evaluation.meanAgentANetChipsPerDeal, 0) / others;
      expect(standing.score).toBeCloseTo(expected, 12);
      expect(standing.beats + standing.loses + standing.even).toBe(others);
    }
    // Chips only move between bots, so what one wins another loses.
    expect(result.standings.reduce((sum, standing) => sum + standing.score, 0)).toBeCloseTo(0, 9);
    const wins = result.standings.reduce((sum, standing) => sum + standing.beats, 0);
    const losses = result.standings.reduce((sum, standing) => sum + standing.loses, 0);
    expect(wins).toBe(losses);
  });

  it("lists the best first, and the Random bot, which loses to everyone, last", () => {
    const { standings } = runArenaLab(request);
    expect(standings.map((standing) => standing.score)).toEqual([...standings.map((standing) => standing.score)].sort((a, b) => b - a));
    expect(standings.at(-1)!.botId).toBe("random");
    expect(standings.at(-1)).toMatchObject({ beats: 0, loses: others, even: 0 });
    expect(standings[0]!.score).toBeGreaterThan(0);
  });

  it("counts a bot as better only when its whole 95% range is above zero, from either side of the pairing", () => {
    const result = runArenaLab({ ...request, bots: [{ id: "random" }, { id: "champion" }] });
    const [only] = result.matches;
    expect(only!.evaluation.confidence95AgentANetChipsPerDeal[1]).toBeLessThan(0);
    expect(result.standings).toEqual([
      expect.objectContaining({ botId: "champion", beats: 1, loses: 0, even: 0 }),
      expect.objectContaining({ botId: "random", beats: 0, loses: 1, even: 0 })
    ]);
    expect(result.standings[0]!.score).toBeCloseTo(-result.standings[1]!.score, 12);
  });

  it("is repeatable, and runLab dispatches it", () => {
    expect(runArenaLab(request)).toEqual(runArenaLab(request));
    expect(runLab(request)).toEqual(runArenaLab(request));
  }, 30_000); // Three full arena runs; can pass 5 s while the heavy network tests run alongside.

  it("lets bots you built sit down, with the genome that defines them", () => {
    const result = runArenaLab({ ...request, bots: [{ id: "custom-1", genome }, { id: "champion" }, { id: "adaptive", genome }], deals: 20 });
    expect(result.standings.map((standing) => standing.botId).sort()).toEqual(["adaptive", "champion", "custom-1"]);
    expect(result.matches).toHaveLength(3);
  });

  it("is checked against the limits", () => {
    expect(() => runArenaLab({ ...request, bots: [] })).toThrow("Pick from 2 to 12 bots");
    expect(() => runArenaLab({ ...request, bots: [{ id: "champion" }] })).toThrow("Pick from 2 to 12 bots");
    expect(() => runArenaLab({ ...request, bots: Array.from({ length: 13 }, (_, index) => ({ id: `custom-${index + 1}`, genome })) })).toThrow("Pick from 2 to 12 bots");
    expect(() => runArenaLab({ ...request, bots: [{ id: "champion" }, { id: "champion" }] })).toThrow("only once");
    expect(() => runArenaLab({ ...request, deals: LAB_LIMITS.arenaDeals.min - 1 })).toThrow("deals must be a whole number from 10 to 1,000");
    expect(() => runArenaLab({ ...request, deals: LAB_LIMITS.arenaDeals.max + 1 })).toThrow("deals must be a whole number");
    expect(() => runArenaLab({ ...request, seed: -1 })).toThrow("seed must be a whole number");
    expect(() => runArenaLab({ ...request, bots: [{ id: "champion" }, { id: "nope" }] })).toThrow("Unknown bot");
    expect(() => runArenaLab({ ...request, bots: [{ id: "champion" }, { id: "adaptive" }] })).toThrow("needs the genome");
  });

  it("refuses a genome that is not valid, as the gauntlet does", () => {
    for (const bad of [
      { callThreshold: Number.NaN, raiseThreshold: 0.6, bluffFrequency: 0.1 },
      { callThreshold: 0.7, raiseThreshold: 0.6, bluffFrequency: 0.1 },
      { callThreshold: 0.3, raiseThreshold: 0.6, bluffFrequency: 2 }
    ]) {
      expect(() => runArenaLab({ ...request, bots: [{ id: "champion" }, { id: "custom-1", genome: bad }] }), JSON.stringify(bad)).toThrow("Heuristic genome values are invalid");
    }
  });

  it("refuses more games than a phone can play in one go, before playing any", () => {
    const twelve = Array.from({ length: 12 }, (_, index) => ({ id: `custom-${index + 1}`, genome }));
    // 66 pairs x 500 deals = 33,000 games, over the limit.
    expect(() => runArenaLab({ ...request, bots: twelve, deals: 500 })).toThrow("The arena would play 33,000 games; the limit is 30,000");
    // Twelve bots at the default 200 deals is 13,200 games, which is fine; the line falls at 454 deals.
    expect(66 * 200).toBeLessThanOrEqual(ARENA_MAX_WORK);
    expect(66 * 454).toBeLessThanOrEqual(ARENA_MAX_WORK);
    expect(66 * 455).toBeGreaterThan(ARENA_MAX_WORK);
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

  it("reports each generation as it finishes, with the same objects that end up in the result", () => {
    const reported: LabProgress[] = [];
    const result = runEvolveLab(request, (progress) => reported.push(progress));
    expect(reported).toHaveLength(2);
    reported.forEach((progress, index) => {
      expect(progress.kind).toBe("evolve");
      expect(progress.total).toBe(2);
      expect(progress.step).toBe(result.evolution.steps[index]);
      expect(progress.point).toBe(result.trend[index]);
    });
  });

  it("measures the best bot of every generation, without changing the breeding", () => {
    const result = runEvolveLab(request);
    expect(result.trend).toHaveLength(2);
    result.trend.forEach((point, index) => {
      expect(point.generation).toBe(index);
      expect(point.leaderId).toBe(result.evolution.steps[index]!.selectedParents[0]!.id);
      expect(point.dealsWon + point.dealsLost + point.dealsTied).toBe(1_000);
      // Measured on the run's own seed, the same deals for every generation.
      expect(point).toEqual(measureLeader(result.evolution.steps[index]!, request.seed));
    });
    // The same run without any measuring: the same generations and the same champion.
    const bare = runEvolution(EVOLUTION_SEED_POPULATION, { generations: 2, eliteCount: 2, childrenPerParent: 2, dealsPerMatchup: 20, mutationRate: 0.05, seed: 42 });
    expect(JSON.stringify(result.evolution)).toBe(JSON.stringify(bare));
    expect(result.champion).toEqual(pickChampion(bare));
  });

  it("reports nothing for jobs that run in one go", () => {
    const reported: LabProgress[] = [];
    runLab({ kind: "matchup", botA: { id: "champion" }, botB: { id: "random" }, deals: 10, seed: 1 }, (progress) => reported.push(progress));
    expect(reported).toEqual([]);
  });

  it("stops the run if reporting fails, instead of hiding it", () => {
    expect(() => runEvolveLab(request, () => { throw new Error("could not send"); })).toThrow("could not send");
  });

  it("rejects runs larger than the browser limits", () => {
    expect(() => runLab({ ...request, generations: 50 })).toThrow("generations must be");
    expect(() => runLab({ ...request, mutationRate: 2 })).toThrow("mutation rate");
  });
});
