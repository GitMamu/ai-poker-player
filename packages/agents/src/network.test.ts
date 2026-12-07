import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyAction, createMultiwayGame, dealNextStreet, isBettingRoundComplete, legalActions } from "@ai-poker/poker-engine";
import { createNetworkAgent, loadNetwork, networkScores, type NetworkFile } from "./network.js";

const MODEL_PATH = new URL("../../../ml/models/imitation-v1.json", import.meta.url);
const file = JSON.parse(readFileSync(MODEL_PATH, "utf8")) as NetworkFile & {
  paritySamples: { observation: number[]; scores: number[] }[];
};

const b64 = (values: number[]) => {
  const bytes = new Uint8Array(new Float32Array(values).buffer);
  return btoa(String.fromCharCode(...bytes));
};
/** A tiny two-layer model whose answer can be worked out by hand. */
const tiny = (weights1: number[], bias1: number[], weights2: number[], bias2: number[]): NetworkFile => ({
  format: "mlp-relu-v1",
  observationVersion: 1,
  layers: [
    { inputs: 178, outputs: 1, weights: b64(weights1), bias: b64(bias1) },
    { inputs: 1, outputs: 3, weights: b64(weights2), bias: b64(bias2) }
  ]
});

describe("network agent", () => {
  it.each(["imitation-v1", "selfplay-v1"])("gives the same scores as PyTorch for %s on the samples stored with it", (name) => {
    const model = JSON.parse(readFileSync(new URL(`../../../ml/models/${name}.json`, import.meta.url), "utf8")) as typeof file;
    const network = loadNetwork(model);
    expect(model.paritySamples.length).toBeGreaterThan(0);
    for (const sample of model.paritySamples) {
      const scores = networkScores(network, sample.observation);
      scores.forEach((score, index) => expect(Math.abs(score - sample.scores[index]!)).toBeLessThan(1e-4));
    }
  });

  it("computes a forward pass with ReLU between layers", () => {
    const first = Array(178).fill(0);
    first[0] = 2;
    first[1] = -3;
    const network = loadNetwork(tiny(first, [0.5], [1, -1, 2], [0, 1, -1]));
    const observation = Array(178).fill(0);
    observation[0] = 1; // hidden = 2 + 0.5 = 2.5
    expect(networkScores(network, observation)).toEqual([2.5, -1.5, 4]);
    observation[1] = 1; // hidden = 2 - 3 + 0.5 < 0, so ReLU gives 0
    expect(networkScores(network, observation)).toEqual([0, 1, -1]);
  });

  it("only ever plays legal actions, at every table size", () => {
    const agent = createNetworkAgent(loadNetwork(file));
    for (let seats = 2; seats <= 8; seats += 1) {
      for (let seed = 1; seed <= 15; seed += 1) {
        let state = createMultiwayGame(seed, seats);
        while (state.street !== "showdown") {
          if (isBettingRoundComplete(state)) {
            state = dealNextStreet(state);
            continue;
          }
          const { action, rngState } = agent({ state, playerIndex: state.currentPlayer, rngState: 99 });
          expect(rngState).toBe(99);
          expect(legalActions(state)).toContainEqual(action);
          state = applyAction(state, action);
        }
      }
    }
  });

  it("refuses model files that do not fit this code", () => {
    expect(() => loadNetwork({ ...file, observationVersion: 2 })).toThrow("observation version");
    expect(() => loadNetwork({ ...file, format: "other" as "mlp-relu-v1" })).toThrow("unknown model format");
    const broken = { ...file, layers: [{ ...file.layers[0]!, bias: b64([1]) }, ...file.layers.slice(1)] };
    expect(() => loadNetwork(broken)).toThrow("expected 256 weights");
  });
});
