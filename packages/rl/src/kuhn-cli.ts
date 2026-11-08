import { trainKuhnCfr } from "./index.js";

const iterations = Number(process.argv[2] ?? 1000);
const seed = Number(process.argv[3] ?? 42);
console.log(JSON.stringify(trainKuhnCfr(iterations, seed), null, 2));
