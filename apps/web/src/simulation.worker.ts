import { benchmarkHeadsUp, checkOrCallAgent, randomAgent, type SimulationBenchmark } from "@ai-poker/agents";

type BenchmarkRequest = Readonly<{
  hands: number;
  seed: number;
}>;

self.onmessage = (message: MessageEvent<BenchmarkRequest>) => {
  const result: SimulationBenchmark = benchmarkHeadsUp(
    [checkOrCallAgent, randomAgent],
    message.data.hands,
    message.data.seed
  );
  self.postMessage(result);
};
