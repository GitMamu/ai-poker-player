import { readFileSync } from "node:fs";
import { createNetworkAgent, createSearchAgent, defaultSearchSettings, evaluateTable, loadNetwork, type Agent } from "@ai-poker/agents";
import { resolveBot } from "../apps/web/src/bots.js";
import { DIFFICULTY_LEVELS } from "../apps/web/src/difficulty.js";

// How a trained network plays (roadmap 3.3), measured like every other bot: tables of 2, 3 and 6 seats, each
// deal played with it in every seat, on seeds it was not trained on. The Thinker, its teacher, is measured on
// the same deals for comparison. Usage: npm run network:evaluate [-- model.json deals]
const path = process.argv[2] ?? "ml/models/imitation-v1.json";
const DEALS = Number(process.argv[3] ?? 1_000);
const SEED = 50_000_000;
const network = createNetworkAgent(loadNetwork(JSON.parse(readFileSync(path, "utf8"))));
const thinker = createSearchAgent(defaultSearchSettings);
const fmt = (n: number) => (n >= 0 ? "+" : "") + n.toFixed(2);

console.log(`${path}, ${DEALS} deals from seed ${SEED}, chips per hand (95% range)\n`);
console.log("| Field | Seats | Network | Thinker |\n|---|---|---|---|");
for (const level of DIFFICULTY_LEVELS) {
  const opponent: Agent = resolveBot({ id: level.botId }).agent;
  for (const seats of [2, 3, 6]) {
    const field = Array<Agent>(seats - 1).fill(opponent);
    const cell = (agent: Agent) => {
      const r = evaluateTable(agent, field, SEED, DEALS);
      return `${fmt(r.meanChipsPerHand)} (${fmt(r.confidence95ChipsPerHand[0])} to ${fmt(r.confidence95ChipsPerHand[1])})`;
    };
    console.log(`| ${level.id} | ${seats} | ${cell(network)} | ${cell(thinker)} |`);
  }
}
