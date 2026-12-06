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

/**
 * The self-play network (roadmap 3.4), chosen from three runs on seeds 50,000,000 on and confirmed on
 * 52,000,000 on; checked here on 53,000,000 on. It is the first bot to beat the Thinker heads-up.
 */
describe("the self-play network", () => {
  const network = createNetworkAgent(loadNetwork(JSON.parse(readFileSync("ml/models/selfplay-v1.json", "utf8"))));

  it("beats the Thinker heads-up", () => {
    const result = evaluateTable(network, [resolveBot({ id: "search" }).agent], 53_000_000, 2_000);
    expect(result.confidence95ChipsPerHand[0]).toBeGreaterThan(0);
  });

  it.each([2, 6])("beats the Champion at %i seats", (seats) => {
    const champion = resolveBot({ id: "champion" }).agent;
    const result = evaluateTable(network, Array<Agent>(seats - 1).fill(champion), 53_000_000, 1_500);
    expect(result.confidence95ChipsPerHand[0]).toBeGreaterThan(0);
  });
}, 300_000);
