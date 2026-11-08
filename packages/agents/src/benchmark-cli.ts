import { checkOrCallAgent, randomAgent } from "./index.js";
import { benchmarkHeadsUp } from "./benchmark.js";

const hands = Number(process.argv[2] ?? 10_000);
const seed = Number(process.argv[3] ?? 42);
console.log(JSON.stringify(benchmarkHeadsUp([checkOrCallAgent, randomAgent], hands, seed), null, 2));
