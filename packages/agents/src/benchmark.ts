import { type Agent } from "./index.js";
import { simulateHand } from "./simulate.js";

export type SimulationBenchmark = Readonly<{
  seed: number;
  deals: number;
  mirroredHands: number;
  elapsedMs: number;
  mirroredHandsPerSecond: number;
  targetMirroredHandsPerSecond: number;
  meetsTarget: boolean;
}>;

export function benchmarkHeadsUp(
  agents: readonly [Agent, Agent],
  deals: number,
  seed: number,
  targetMirroredHandsPerSecond = 2000
): SimulationBenchmark {
  if (!Number.isInteger(deals) || deals < 1) throw new Error("deals must be a positive integer");
  if (!Number.isInteger(seed)) throw new Error("seed must be an integer");
  if (targetMirroredHandsPerSecond <= 0) throw new Error("targetMirroredHandsPerSecond must be positive");
  const started = performance.now();
  for (let offset = 0; offset < deals; offset += 1) {
    const dealSeed = seed + offset;
    simulateHand(agents, dealSeed);
    simulateHand([agents[1], agents[0]], dealSeed);
  }
  const elapsedMs = performance.now() - started;
  const mirroredHands = deals * 2;
  const mirroredHandsPerSecond = elapsedMs === 0 ? Infinity : mirroredHands / (elapsedMs / 1000);
  return {
    seed,
    deals,
    mirroredHands,
    elapsedMs,
    mirroredHandsPerSecond,
    targetMirroredHandsPerSecond,
    meetsTarget: mirroredHandsPerSecond >= targetMirroredHandsPerSecond
  };
}
