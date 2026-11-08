import { runHoldemLearningExperiment } from "./holdem-learning.js";

const trainingHands = Number(process.argv[2] ?? 1000);
const evaluationDeals = Number(process.argv[3] ?? 500);
const trainingSeed = Number(process.argv[4] ?? 42);
const evaluationSeed = Number(process.argv[5] ?? 1_000_042);
const { qValues: _qValues, ...report } = runHoldemLearningExperiment({
  trainingHands, evaluationDeals, trainingSeed, evaluationSeed
});
console.log(JSON.stringify(report, null, 2));
