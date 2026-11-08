import { aggressiveAgent, conservativeAgent, probabilityAwareAgent, randomAgent } from "./index.js";
import { evaluateDecisions, evaluateMirroredMatchup } from "./evaluate.js";

const agents = { random: randomAgent, conservative: conservativeAgent, aggressive: aggressiveAgent, probabilityAware: probabilityAwareAgent };
const hands = Number(process.argv[2] ?? 1000);
for (const [name, agent] of Object.entries(agents)) {
  const result = evaluateDecisions(agent, 42, hands);
  console.log(JSON.stringify({ agent: name, ...result }));
}

console.log(JSON.stringify({
  matchup: "probabilityAware-vs-conservative",
  ...evaluateMirroredMatchup(probabilityAwareAgent, conservativeAgent, 42, Math.max(2, Math.floor(hands / 2)))
}));
