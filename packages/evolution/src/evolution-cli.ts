import { defaultHeuristicGenome } from "@ai-poker/agents";
import { runEvolution } from "./index.js";

const generations = Number(process.argv[2] ?? 2);
const dealsPerMatchup = Number(process.argv[3] ?? 10);

const result = runEvolution([
  {
    id: "seed-balanced",
    generation: 0,
    parentId: null,
    genome: defaultHeuristicGenome
  },
  {
    id: "seed-bluffer",
    generation: 0,
    parentId: null,
    genome: { ...defaultHeuristicGenome, bluffFrequency: 0.25 }
  },
  {
    id: "seed-tight",
    generation: 0,
    parentId: null,
    genome: { ...defaultHeuristicGenome, callThreshold: 0.5, raiseThreshold: 0.72 }
  }
], {
  generations,
  eliteCount: 2,
  childrenPerParent: 1,
  dealsPerMatchup,
  seed: 42
});

console.log(JSON.stringify(result, null, 2));
