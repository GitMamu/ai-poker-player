import { describe, expect, it } from "vitest";
import { aggressiveAgent, checkOrCallAgent, defaultHeuristicGenome, randomAgent } from "@ai-poker/agents";
import { createNextGeneration, mutateGenome, runEvolution, runRoundRobin, selectTopKParents } from "./index.js";

describe("round-robin tournament", () => {
  it("is deterministic and conserves chips across standings", () => {
    const participants = [
      { name: "check-call", agent: checkOrCallAgent },
      { name: "random", agent: randomAgent },
      { name: "aggressive", agent: aggressiveAgent }
    ];
    const first = runRoundRobin(participants, 42, 4);
    const second = runRoundRobin(participants, 42, 4);
    expect(first).toEqual(second);
    expect(first.matches).toHaveLength(3);
    expect(first.standings).toHaveLength(3);
    expect(first.standings.reduce((sum, standing) => sum + standing.netChips, 0)).toBe(0);
    expect(first.standings[0].name).toBeTruthy();
    for (const standing of first.standings) {
      const varianceOfTotal = first.matches
        .filter(({ agentA, agentB }) => agentA === standing.name || agentB === standing.name)
        .reduce((sum, { evaluation }) => (
          sum + evaluation.standardDeviationAgentANetChipsPerDeal ** 2 * first.dealsPerMatchup
        ), 0);
      const expectedStandardError = Math.sqrt(varianceOfTotal);
      expect(standing.standardErrorNetChips).toBeCloseTo(expectedStandardError);
      expect(standing.confidence95Lower).toBeCloseTo(standing.netChips - 1.96 * expectedStandardError);
      expect(standing.confidence95Upper).toBeCloseTo(standing.netChips + 1.96 * expectedStandardError);
    }
  });

  it("rejects a tournament without enough deals to estimate variance", () => {
    const participants = [
      { name: "check-call", agent: checkOrCallAgent },
      { name: "random", agent: randomAgent }
    ];
    expect(() => runRoundRobin(participants, 42, 1)).toThrow("at least 2");
  });

  it("uses distinct deal seeds across matchups and rejects overlapping or unsafe ranges", () => {
    const participants = [
      { name: "check-call", agent: checkOrCallAgent },
      { name: "random", agent: randomAgent },
      { name: "aggressive", agent: aggressiveAgent }
    ];
    const tournament = runRoundRobin(participants, 2 ** 32 - 3, 2);
    const seeds = tournament.matches.flatMap(({ evaluation }) =>
      Array.from({ length: evaluation.deals }, (_, index) => (evaluation.seed + index) >>> 0)
    );
    expect(new Set(seeds).size).toBe(seeds.length);
    expect(() => runRoundRobin(participants, 42, 2 ** 31)).toThrow("Tournament seed range");
    expect(() => runRoundRobin(participants, Number.MAX_SAFE_INTEGER - 4, 2)).toThrow("Tournament seed range");
  });

  it("keeps mutations bounded and preserves parent lineage", () => {
    const mutated = mutateGenome(defaultHeuristicGenome, 42, 0.05);
    expect(mutated.callThreshold).toBeGreaterThanOrEqual(0);
    expect(mutated.callThreshold).toBeLessThanOrEqual(1);
    expect(mutated.callThreshold).toBeLessThanOrEqual(mutated.raiseThreshold);
    const parents = [{ id: "seed", generation: 0, parentId: null, genome: defaultHeuristicGenome }];
    const first = createNextGeneration(parents, 1, 42, 2);
    const second = createNextGeneration(parents, 1, 42, 2);
    expect(first).toEqual(second);
    expect(first.children).toHaveLength(2);
    expect(first.children.every((child) => child.parentId === "seed" && child.generation === 1)).toBe(true);
  });

  it("rejects non-finite genome values and mutation rates", () => {
    for (const value of [NaN, Infinity, -Infinity]) {
      expect(() => mutateGenome(defaultHeuristicGenome, 42, value)).toThrow("mutationRate must be finite");
      for (const key of ["callThreshold", "raiseThreshold", "bluffFrequency"] as const) {
        const genome = { ...defaultHeuristicGenome, [key]: value };
        expect(() => mutateGenome(genome, 42)).toThrow("Heuristic genome values are invalid");
      }
    }
  });

  it("selects the default top-k parents from tournament standings", () => {
    const genomes = [
      { id: "a", generation: 0, parentId: null, genome: defaultHeuristicGenome },
      { id: "b", generation: 0, parentId: null, genome: defaultHeuristicGenome },
      { id: "c", generation: 0, parentId: null, genome: defaultHeuristicGenome }
    ];
    const tournament = runRoundRobin(genomes.map((genome) => ({ name: genome.id, agent: checkOrCallAgent })), 42, 2);
    expect(selectTopKParents(genomes, tournament, 2).map((parent) => parent.id)).toHaveLength(2);
  });

  it("uses the conservative confidence bound before net chips", () => {
    const genomes = [
      { id: "wide", generation: 0, parentId: null, genome: defaultHeuristicGenome },
      { id: "safe", generation: 0, parentId: null, genome: defaultHeuristicGenome }
    ];
    const selected = selectTopKParents(genomes, {
      seed: 1,
      dealsPerMatchup: 2,
      matches: [],
      standings: [
        { name: "wide", netChips: 100, wins: 1, losses: 0, ties: 0, standardErrorNetChips: 60, confidence95Lower: -20, confidence95Upper: 220 },
        { name: "safe", netChips: 5, wins: 1, losses: 0, ties: 0, standardErrorNetChips: 2, confidence95Lower: 2, confidence95Upper: 8 }
      ]
    }, 1);
    expect(selected[0]?.id).toBe("safe");
  });

  it("runs deterministic generations while preserving selected elites", () => {
    const population = [
      { id: "a", generation: 0, parentId: null, genome: defaultHeuristicGenome },
      { id: "b", generation: 0, parentId: null, genome: { ...defaultHeuristicGenome, bluffFrequency: 0.2 } }
    ];
    const options = {
      generations: 2,
      eliteCount: 1,
      childrenPerParent: 2,
      dealsPerMatchup: 2,
      seed: 42
    };
    const first = runEvolution(population, options);
    const second = runEvolution(population, options);
    expect(() => runEvolution(population, { ...options, dealsPerMatchup: 1 })).toThrow("at least 2");
    expect(() => runEvolution(population, { ...options, heldOutDealsPerMatchup: 1 })).toThrow("at least 2");
    expect(first).toEqual(second);
    expect(first.steps).toHaveLength(2);
    const firstStep = first.steps[0];
    expect(firstStep.heldOutTournament.seed).toBe(1_000_042);
    const dealSeeds = (tournament: typeof firstStep.tournament) => tournament.matches.flatMap(
      ({ evaluation }) => Array.from({ length: evaluation.deals }, (_, index) => (evaluation.seed + index) >>> 0)
    );
    const trainingSeeds = new Set(first.steps.flatMap(({ tournament }) => dealSeeds(tournament)));
    const heldOutSeeds = first.steps.flatMap(({ heldOutTournament }) => dealSeeds(heldOutTournament));
    expect(heldOutSeeds.every((seed) => !trainingSeeds.has(seed))).toBe(true);
    const wrapped = runEvolution(population, { ...options, seed: 2 ** 32 - 3 });
    const wrappedTraining = new Set(wrapped.steps.flatMap(({ tournament }) => dealSeeds(tournament)));
    expect(wrapped.steps.flatMap(({ heldOutTournament }) => dealSeeds(heldOutTournament))
      .every((seed) => !wrappedTraining.has(seed))).toBe(true);
    expect(firstStep.nextGeneration.children).toHaveLength(2);
    expect(firstStep.selectedParents[0].id).toBe(firstStep.nextGeneration.parents[0].id);
    expect(firstStep.selectedParents.map(({ id }) => id)).toEqual(
      selectTopKParents(population, firstStep.tournament, options.eliteCount).map(({ id }) => id)
    );
    expect(new Set(firstStep.heldOutTournament.matches.flatMap(({ agentA, agentB }) => [agentA, agentB]))).toEqual(
      new Set([...firstStep.selectedParents, ...firstStep.nextGeneration.children].map(({ id }) => id))
    );
    expect(first.finalPopulation).toHaveLength(3);
    expect(JSON.parse(JSON.stringify(first))).toEqual(first);
  });

  it("rejects configurations whose training or held-out seed ranges can overlap", () => {
    const population = [
      { id: "a", generation: 0, parentId: null, genome: defaultHeuristicGenome },
      { id: "b", generation: 0, parentId: null, genome: defaultHeuristicGenome }
    ];
    const options = { generations: 1, eliteCount: 1, childrenPerParent: 1, dealsPerMatchup: 2, seed: 42 };
    expect(() => runEvolution(population, { ...options, generations: 1_000_001 }))
      .toThrow("seed ranges");
    expect(() => runEvolution(population, { ...options, dealsPerMatchup: 1_000_001 }))
      .toThrow("seed ranges");
    expect(() => runEvolution(population, { ...options, heldOutDealsPerMatchup: 2 ** 32 }))
      .toThrow("seed ranges");
    expect(() => runEvolution(population, { ...options, seed: Number.MAX_SAFE_INTEGER }))
      .toThrow("seed ranges");
    const overflowSeed = Number.MAX_SAFE_INTEGER - 1_000_000;
    expect(() => runEvolution(population, { ...options, seed: overflowSeed }))
      .toThrow("seed ranges");
  });
});

describe("watching an evolution run", () => {
  const seedPopulation = [
    { id: "a", generation: 0, parentId: null, genome: defaultHeuristicGenome },
    { id: "b", generation: 0, parentId: null, genome: { ...defaultHeuristicGenome, bluffFrequency: 0.3 } },
    { id: "c", generation: 0, parentId: null, genome: { ...defaultHeuristicGenome, callThreshold: 0.5, raiseThreshold: 0.7 } }
  ];
  const options = { generations: 3, eliteCount: 2, childrenPerParent: 1, dealsPerMatchup: 10, seed: 21 } as const;

  it("reports every generation, in order, as the same objects that end up in the result", () => {
    const seen: unknown[] = [];
    const result = runEvolution(seedPopulation, { ...options, onStep: (step) => seen.push(step) });
    expect(seen).toHaveLength(3);
    expect(seen.map((step) => (step as { generation: number }).generation)).toEqual([0, 1, 2]);
    seen.forEach((step, index) => expect(step).toBe(result.steps[index]));
  });

  it("reports each generation while the run is still going, not all at the end", () => {
    const stepsWhenReported: number[] = [];
    let reported = 0;
    runEvolution(seedPopulation, { ...options, onStep: () => { reported += 1; stepsWhenReported.push(reported); } });
    expect(stepsWhenReported).toEqual([1, 2, 3]);
  });

  it("does not change the result: it is the same with and without watching", () => {
    const plain = runEvolution(seedPopulation, options);
    const watched = runEvolution(seedPopulation, { ...options, onStep: () => undefined });
    expect(watched).toEqual(plain);
  });

  it("does not hide a failure in the watcher: it stops the run", () => {
    expect(() => runEvolution(seedPopulation, { ...options, onStep: () => { throw new Error("watcher failed"); } })).toThrow("watcher failed");
  });
});
