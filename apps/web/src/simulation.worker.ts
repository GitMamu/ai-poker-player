import { benchmarkHeadsUp, checkOrCallAgent, randomAgent, type SimulationBenchmark } from "@ai-poker/agents";

type BenchmarkRequest = Readonly<{
  deals: number;
  seed: number;
}>;

self.onmessage = (message: MessageEvent<BenchmarkRequest>) => {
  const result: SimulationBenchmark = benchmarkHeadsUp(
    [checkOrCallAgent, randomAgent],
    message.data.deals,
    message.data.seed
  );
  self.postMessage(result);
};
