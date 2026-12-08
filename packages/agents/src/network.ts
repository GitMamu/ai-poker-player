import type { Agent, BotReason } from "./index.js";
import { actionForIndex, encodeObservation, legalActionMask, OBSERVATION_SIZE, OBSERVATION_VERSION } from "./observationSpec.js";

/**
 * A network trained in Python (ml/train_imitation.py, roadmap 3.3), run in TypeScript so it plays in the same
 * engine and is measured the same way as every other bot. The model file is JSON: fully connected layers with
 * ReLU between them, weights as little-endian float32 in base64, [outputs][inputs] row by row.
 */
export type NetworkFile = Readonly<{
  format: "mlp-relu-v1";
  observationVersion: number;
  layers: readonly Readonly<{ inputs: number; outputs: number; weights: string; bias: string }>[];
}>;

export type Network = Readonly<{ layers: readonly Readonly<{ inputs: number; outputs: number; weights: Float32Array; bias: Float32Array }>[] }>;

const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Base64 to bytes without Buffer or atob, so it runs the same in Node, a browser and a worker. */
function decodeBase64(text: string): Uint8Array {
  const clean = text.replace(/=+$/, "");
  const bytes = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let buffer = 0;
  let bits = 0;
  let index = 0;
  for (const char of clean) {
    const value = BASE64.indexOf(char);
    if (value < 0) throw new Error("model weights are not valid base64");
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[index++] = (buffer >> bits) & 0xff;
    }
  }
  return bytes;
}

function floats(text: string, count: number): Float32Array {
  const bytes = decodeBase64(text);
  if (bytes.length !== count * 4) throw new Error(`expected ${count} weights, got ${bytes.length / 4}`);
  const view = new DataView(bytes.buffer);
  return Float32Array.from({ length: count }, (_, index) => view.getFloat32(index * 4, true));
}

export function loadNetwork(file: NetworkFile): Network {
  if (file.format !== "mlp-relu-v1") throw new Error(`unknown model format ${String(file.format)}`);
  if (file.observationVersion !== OBSERVATION_VERSION) {
    throw new Error(`model expects observation version ${file.observationVersion}, this code has ${OBSERVATION_VERSION}`);
  }
  const layers = file.layers.map((layer) => ({
    inputs: layer.inputs,
    outputs: layer.outputs,
    weights: floats(layer.weights, layer.inputs * layer.outputs),
    bias: floats(layer.bias, layer.outputs)
  }));
  if (layers[0]?.inputs !== OBSERVATION_SIZE || layers.at(-1)?.outputs !== 3) throw new Error("model must map 178 inputs to 3 actions");
  layers.forEach((layer, index) => {
    if (index > 0 && layer.inputs !== layers[index - 1]!.outputs) throw new Error(`layer ${index} does not fit the one before`);
  });
  return { layers };
}

/** The network's score for each action, before masking. */
export function networkScores(network: Network, observation: readonly number[]): number[] {
  let values = Float64Array.from(observation);
  network.layers.forEach((layer, index) => {
    const next = new Float64Array(layer.outputs);
    for (let out = 0; out < layer.outputs; out += 1) {
      let sum = layer.bias[out]!;
      const row = out * layer.inputs;
      for (let input = 0; input < layer.inputs; input += 1) sum += layer.weights[row + input]! * values[input]!;
      next[out] = index < network.layers.length - 1 && sum < 0 ? 0 : sum;
    }
    values = next;
  });
  return Array.from(values);
}

/** Plays the legal action with the highest score. It uses no randomness, so the RNG state passes through. */
export function createNetworkAgent(network: Network): Agent {
  return ({ state, playerIndex, rngState }) => {
    const mask = legalActionMask(state, playerIndex);
    const scores = networkScores(network, encodeObservation(state, playerIndex));
    let best = -1;
    for (let index = 0; index < 3; index += 1) {
      if (mask[index] && (best < 0 || scores[index]! > scores[best]!)) best = index;
    }
    if (best < 0) throw new Error("no legal action for the network");
    const action = actionForIndex(state, playerIndex, best as 0 | 1 | 2);
    // The recorded reason: its preference over the legal moves (a softmax of the scores), so the Replay tab can
    // say how sure it was. It only explains the choice; the move itself is still the highest score.
    const top = scores[best]!;
    const weights = scores.map((score, index) => (mask[index] ? Math.exp(score - top) : 0));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const share = (index: number) => (mask[index] ? weights[index]! / total : undefined);
    const reason: BotReason = {
      rule: "network", wanted: action.type, facingBet: state.currentBet > state.players[playerIndex]!.streetCommitted,
      ...(mask[0] ? { foldShare: share(0) } : {}), ...(mask[1] ? { callShare: share(1) } : {}), ...(mask[2] ? { raiseShare: share(2) } : {})
    };
    return { action, rngState, reason };
  };
}
