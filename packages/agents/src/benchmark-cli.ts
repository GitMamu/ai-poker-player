import { checkOrCallAgent, randomAgent } from "./index.js";
import { benchmarkHeadsUp } from "./benchmark.js";

const deals = Number(process.argv[2] ?? 5_000);
const seed = Number(process.argv[3] ?? 42);
console.log(JSON.stringify(benchmarkHeadsUp([checkOrCallAgent, randomAgent], deals, seed), null, 2));
