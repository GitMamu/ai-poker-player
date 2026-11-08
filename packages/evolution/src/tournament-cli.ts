import { aggressiveAgent, checkOrCallAgent, probabilityAwareAgent, randomAgent } from "@ai-poker/agents";
import { runRoundRobin } from "./index.js";

const deals = Number(process.argv[2] ?? 10);
const result = runRoundRobin([
  { name: "check-call", agent: checkOrCallAgent },
  { name: "random", agent: randomAgent },
  { name: "aggressive", agent: aggressiveAgent },
  { name: "probability-aware", agent: probabilityAwareAgent }
], 42, deals);
console.log(JSON.stringify(result, null, 2));
