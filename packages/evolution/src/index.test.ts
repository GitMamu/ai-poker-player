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

  it("selects the default top-k parents from tournament standings", () => {
    const genomes = [
      { id: "a", generation: 0, parentId: null, genome: defaultHeuristicGenome },
      { id: "b", generation: 0, parentId: null, genome: defaultHeuristicGenome },
      { id: "c", generation: 0, parentId: null, genome: defaultHeuristicGenome }
    ];
    const tournament = runRoundRobin(genomes.map((genome) => ({ name: genome.id, agent: checkOrCallAgent })), 42, 2);
    expect(selectTopKParents(genomes, tournament, 2).map((parent) => parent.id)).toHaveLength(2);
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
    expect(first).toEqual(second);
    expect(first.steps).toHaveLength(2);
    expect(first.steps[0].nextGeneration.children).toHaveLength(2);
    expect(first.steps[0].selectedParents[0].id).toBe(first.steps[0].nextGeneration.parents[0].id);
    expect(first.finalPopulation).toHaveLength(3);
    expect(JSON.parse(JSON.stringify(first))).toEqual(first);
  });
});
