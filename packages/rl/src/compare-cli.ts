import {
  cautiousKuhnPolicy,
  createKuhnQPolicy,
  createKuhnStrategyPolicy,
  evaluateKuhnPolicy,
  trainKuhnCfr,
  trainKuhnQLearning
} from "./index.js";

const iterations = Number(process.argv[2] ?? 1000);
const hands = Number(process.argv[3] ?? 1000);
const seed = Number(process.argv[4] ?? 42);
const cfr = trainKuhnCfr(iterations, seed);
const qLearning = trainKuhnQLearning(iterations, seed);

console.log(JSON.stringify({
  seed,
  iterations,
  hands,
  opponent: "cautious",
  cfr: evaluateKuhnPolicy(createKuhnStrategyPolicy(cfr.strategy), cautiousKuhnPolicy, hands, seed),
  qLearning: evaluateKuhnPolicy(createKuhnQPolicy(qLearning.qValues), cautiousKuhnPolicy, hands, seed)
}, null, 2));
