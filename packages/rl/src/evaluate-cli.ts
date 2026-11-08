import {
  cautiousKuhnPolicy,
  createKuhnStrategyPolicy,
  evaluateKuhnPolicy,
  trainKuhnCfr
} from "./index.js";

const iterations = Number(process.argv[2] ?? 1000);
const hands = Number(process.argv[3] ?? 1000);
const seed = Number(process.argv[4] ?? 42);
const trained = trainKuhnCfr(iterations, seed);
console.log(JSON.stringify({
  training: trained,
  evaluation: evaluateKuhnPolicy(createKuhnStrategyPolicy(trained.strategy), cautiousKuhnPolicy, hands, seed)
}, null, 2));
