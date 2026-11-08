import { aggressiveAgent, checkOrCallAgent, probabilityAwareAgent, randomAgent } from "./index.js";
import { simulateHand } from "./simulate.js";

const seed = Number(process.argv[2] ?? 42);
const result = simulateHand([probabilityAwareAgent, aggressiveAgent], seed);
console.log(JSON.stringify({
  seed,
  street: result.finalState.street,
  board: result.finalState.board,
  winners: result.winnerIndexes,
  payouts: result.payouts,
  finalStacks: result.finalStacks,
  decisions: result.telemetry.map((telemetry) => telemetry.decisions),
  eventCount: result.events.length
}, null, 2));
