import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createNetworkAgent, loadNetwork, networkScores, type NetworkFile } from "@ai-poker/agents";
import { applyAction, createMultiwayGame, dealNextStreet, isBettingRoundComplete } from "@ai-poker/poker-engine";
import { loadNetworkBot, NETWORK_ID } from "./networkBot.js";

const web = JSON.parse(readFileSync("apps/web/src/models/network.json", "utf8")) as NetworkFile & { source: string };
const source = JSON.parse(readFileSync(`ml/models/${web.source}.json`, "utf8")) as NetworkFile & {
  paritySamples: { observation: number[]; scores: number[] }[];
};

describe("the network bot in the app", () => {
  it("ships exactly the trained weights (run npm run network:web after training a new model)", () => {
    expect(web.layers).toEqual(source.layers);
    expect(web.observationVersion).toBe(source.observationVersion);
  });

  it("loads once, lazily, as a bot", async () => {
    const first = loadNetworkBot();
    expect(loadNetworkBot()).toBe(first);
    expect((await first).id).toBe(NETWORK_ID);
  });

  it("tries the download again after a failure, instead of repeating the old failure", async () => {
    vi.resetModules();
    vi.doMock("./models/network.json", () => { throw new Error("offline"); });
    try {
      const { loadNetworkBot: load } = await import("./networkBot.js");
      const first = load();
      await expect(first).rejects.toThrow();
      const second = load();
      expect(second).not.toBe(first); // a new attempt, not the cached failure
      await expect(second).rejects.toThrow();
    } finally {
      vi.doUnmock("./models/network.json");
      vi.resetModules();
    }
  });

  it("matches PyTorch's scores through the app's own loading path", async () => {
    const network = loadNetwork((await import("./models/network.json")).default as unknown as NetworkFile);
    for (const sample of source.paritySamples) {
      networkScores(network, sample.observation).forEach((score, index) =>
        expect(Math.abs(score - sample.scores[index]!)).toBeLessThan(1e-4));
    }
  });

  it("plays exactly the moves of the tested agent, hand after hand", async () => {
    const app = (await loadNetworkBot()).agent;
    const reference = createNetworkAgent(loadNetwork(source));
    for (let seed = 1; seed <= 40; seed += 1) {
      let state = createMultiwayGame(seed, 2 + (seed % 5));
      while (state.street !== "showdown") {
        if (isBettingRoundComplete(state)) {
          state = dealNextStreet(state);
          continue;
        }
        const input = { state, playerIndex: state.currentPlayer, rngState: seed };
        const move = app(input);
        expect(move).toEqual(reference(input));
        state = applyAction(state, move.action);
      }
    }
  });
});
