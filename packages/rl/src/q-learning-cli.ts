import {
  cautiousKuhnPolicy,
  createKuhnQPolicy,
  evaluateKuhnPolicy,
  trainKuhnQLearning
} from "./index.js";

const episodes = Number(process.argv[2] ?? 1000);
const hands = Number(process.argv[3] ?? 1000);
const seed = Number(process.argv[4] ?? 42);
const trained = trainKuhnQLearning(episodes, seed);
console.log(JSON.stringify({
  training: trained,
  evaluation: evaluateKuhnPolicy(createKuhnQPolicy(trained.qValues), cautiousKuhnPolicy, hands, seed)
}, null, 2));
