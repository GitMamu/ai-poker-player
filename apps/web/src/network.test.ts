import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createNetworkAgent, evaluateTable, loadNetwork, type Agent } from "@ai-poker/agents";
import { resolveBot } from "./bots.js";

/**
 * The imitation network (roadmap 3.3) on seeds it was neither trained nor first measured on (training data
 * 30,000,000 and 40,000,000 on; npm run network:evaluate 50,000,000 on). It copies the Thinker, so it should
 * beat the Champion, the best bot below the Thinker, heads-up and at a full table.
 */
describe("the imitation network", () => {
  const network = createNetworkAgent(loadNetwork(JSON.parse(readFileSync("ml/models/imitation-v1.json", "utf8"))));
  const champion = resolveBot({ id: "champion" }).agent;

  it.each([2, 6])("beats the Champion at %i seats", (seats) => {
    const result = evaluateTable(network, Array<Agent>(seats - 1).fill(champion), 51_000_000, 1_500);
    expect(result.confidence95ChipsPerHand[0]).toBeGreaterThan(0);
  });
}, 300_000);
