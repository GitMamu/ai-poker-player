import { hashSeed } from "@ai-poker/poker-engine";

import {
  cautiousKuhnPolicy,
  createKuhnQPolicy,
  createKuhnStrategyPolicy,
  evaluateKuhnExploitability,
  evaluateKuhnPolicy,
  trainKuhnCfr,
  trainKuhnQLearning
} from "./index.js";

const iterations = Number(process.argv[2] ?? 1000);
const hands = Number(process.argv[3] ?? 1000);
const seed = Number(process.argv[4] ?? 42);
const evaluationSeed = hashSeed(seed, "kuhn-evaluation");
const cfr = trainKuhnCfr(iterations, seed);
const qLearning = trainKuhnQLearning(iterations, seed);

console.log(JSON.stringify({
  trainingSeed: seed,
  evaluationSeed,
  iterations,
  hands,
  opponent: "cautious",
  cfr: evaluateKuhnPolicy(createKuhnStrategyPolicy(cfr.strategy), cautiousKuhnPolicy, hands, evaluationSeed),
  qLearning: evaluateKuhnPolicy(createKuhnQPolicy(qLearning.qValues), cautiousKuhnPolicy, hands, evaluationSeed),
  cfrExploitability: evaluateKuhnExploitability(cfr.strategy)
}, null, 2));
