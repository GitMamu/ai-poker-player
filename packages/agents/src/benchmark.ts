import { type Agent } from "./index.js";
import { simulateHand } from "./simulate.js";

export type SimulationBenchmark = Readonly<{
  seed: number;
  hands: number;
  elapsedMs: number;
  handsPerSecond: number;
  targetHandsPerSecond: number;
  meetsCliTarget: boolean;
}>;

export function benchmarkHeadsUp(
  agents: readonly [Agent, Agent],
  hands: number,
  seed: number,
  targetHandsPerSecond = 2000
): SimulationBenchmark {
  if (!Number.isInteger(hands) || hands < 1) throw new Error("hands must be a positive integer");
  if (!Number.isInteger(seed)) throw new Error("seed must be an integer");
  if (targetHandsPerSecond <= 0) throw new Error("targetHandsPerSecond must be positive");
  const started = performance.now();
  for (let offset = 0; offset < hands; offset += 1) {
    simulateHand(agents, seed + offset);
  }
  const elapsedMs = performance.now() - started;
  const handsPerSecond = elapsedMs === 0 ? Infinity : hands / (elapsedMs / 1000);
  return {
    seed,
    hands,
    elapsedMs,
    handsPerSecond,
    targetHandsPerSecond,
    meetsCliTarget: handsPerSecond >= targetHandsPerSecond
  };
}
