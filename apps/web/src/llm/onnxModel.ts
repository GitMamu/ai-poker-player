/// <reference lib="webworker" />
import { AutoTokenizer, PreTrainedTokenizer } from "@huggingface/transformers";
import * as ort from "onnxruntime-web/webgpu";
import type { SpeedTestModel } from "../speedTest/models";
import { generateGreedy, type SessionLike, type TensorConstructor } from "./onnxDecoder";

// Loads a model exported with Liquid AI's exporter and answers chats with our own loop on ONNX Runtime Web and
// WebGPU. Used in workers by the speed test and the language-model gate.

export type Message = { role: string; content: string };

/** A loaded model that answers a chat, calling onToken for every new token, greedily (no sampling). */
export type Answerer = {
  answer(messages: Message[], maxNewTokens: number, onToken: () => void): Promise<string>;
  dispose(): Promise<void>;
};

const ONNX_CACHE = "ai-poker-onnx-models";

/**
 * Downloads a file with progress, kept in the browser's cache so the next load reads no network. The file is
 * written straight into one buffer of its announced size, so a 1.4 GB file is held once, not twice. A file whose
 * size is not announced is gathered in pieces instead.
 */
async function cachedBytes(url: string, onBytes: (bytes: number, total: number) => void, useCache = true): Promise<Uint8Array> {
  // A local export is replaced by the next one at the same address, so it is never cached.
  const cache = !useCache || typeof caches === "undefined" ? null : await caches.open(ONNX_CACHE);
  const hit = await cache?.match(url);
  if (hit) return new Uint8Array(await hit.arrayBuffer());
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`${url} answered ${response.status}`);
  const total = Number(response.headers.get("content-length"));
  if (!Number.isFinite(total) || total <= 0) {
    // No size (a local server compressing on the fly): gather the pieces, then join them, briefly holding twice.
    const parts: Uint8Array[] = [];
    let received = 0;
    const pieces = response.body.getReader();
    for (;;) {
      const { done, value } = await pieces.read();
      if (done) break;
      parts.push(value);
      received += value.length;
      onBytes(value.length, Number.NaN); // NaN: the total is not known
    }
    const whole = new Uint8Array(received);
    parts.reduce((at, part) => (whole.set(part, at), at + part.length), 0);
    await cache?.put(url, new Response(whole)).catch(() => undefined);
    return whole;
  }
  const bytes = new Uint8Array(total);
  const reader = response.body.getReader();
  let offset = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (offset + value.length > total) throw new Error(`${url} sent more than its announced size`);
    bytes.set(value, offset);
    offset += value.length;
    onBytes(value.length, total);
  }
  if (offset !== total) throw new Error(`${url} ended after ${offset} of ${total} bytes`);
  await cache?.put(url, new Response(bytes)).catch(() => undefined); // a full cache only costs a new download next time
  return bytes;
}

/**
 * A tokenizer built from the two files of a local export (Transformers.js's own local loading did not find them).
 * LFM3 names `TokenizersBackend`, which Transformers.js defines as this same base class, so both paths match.
 */
async function localTokenizer(base: string): Promise<PreTrainedTokenizer> {
  const json = async (file: string) => {
    const response = await fetch(`${base}/${file}`);
    if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
    return response.json();
  };
  const [tokenizerJson, tokenizerConfig] = await Promise.all([json("tokenizer.json"), json("tokenizer_config.json")]);
  return new PreTrainedTokenizer(tokenizerJson, tokenizerConfig);
}

/** Liquid AI's own ONNX graph, run with our loop on ONNX Runtime and WebGPU (see src/llm/onnxDecoder.ts). */
export async function onnxRuntimeAnswerer(model: SpeedTestModel, onProgress: (loaded: number, total: number) => void): Promise<Answerer> {
  const base = baseUrl(model);
  const graph = `onnx/model_${model.dtype}.onnx`;
  const tokenizer = model.localPath ? await localTokenizer(base) : await AutoTokenizer.from_pretrained(model.repo);
  const config = await fetch(`${base}/generation_config.json`);
  const generation = (config.ok ? await config.json().catch(() => ({})) : {}) as { eos_token_id?: number | number[] };
  const imEnd = tokenizer.encode("<|im_end|>", { add_special_tokens: false } as never) as number[];
  const stopIds = new Set([...[generation.eos_token_id ?? []].flat(), ...(imEnd.length === 1 ? imEnd : [])]);
  if (stopIds.size === 0) throw new Error("no end-of-turn token found, so answers would never stop on their own");

  // Progress counts only bytes really downloaded, against the sizes the server announces.
  const totals = new Map<string, number>();
  let loaded = 0;
  const progressFor = (file: string) => (bytes: number, total: number) => {
    totals.set(file, total);
    loaded += bytes;
    onProgress(loaded, [...totals.values()].reduce((sum, size) => sum + size, 0));
  };
  const [graphBytes, dataBytes] = await Promise.all([
    cachedBytes(`${base}/${graph}`, progressFor("graph"), !model.localPath),
    cachedBytes(`${base}/${graph}_data`, progressFor("data"), !model.localPath)
  ]);
  const session = await ort.InferenceSession.create(graphBytes, {
    executionProviders: ["webgpu"],
    externalData: [{ path: `model_${model.dtype}.onnx_data`, data: dataBytes }],
    // The caches stay on the GPU between steps; the loop reads back only the logits.
    preferredOutputLocation: "gpu-buffer"
  });
  return {
    async answer(messages, maxNewTokens, onToken) {
      const prompt = tokenizer.apply_chat_template(messages, { add_generation_prompt: true, tokenize: false, enable_thinking: false } as never) as unknown as string;
      const ids = tokenizer.encode(prompt, { add_special_tokens: false } as never) as number[];
      const out = await generateGreedy(session as unknown as SessionLike, ort.Tensor as unknown as TensorConstructor, ids, { maxNewTokens, stopIds, onToken });
      return tokenizer.decode(out, { skip_special_tokens: true }).trim();
    },
    dispose: () => session.release()
  };
}

const baseUrl = (model: SpeedTestModel) =>
  model.localPath ? new URL(`${model.localPath}${model.repo}`, self.location.origin).href : `https://huggingface.co/${model.repo}/resolve/main`;

/** Whether the ONNX Runtime path already holds the model's weights in its cache. */
export async function onnxCached(model: SpeedTestModel): Promise<boolean> {
  if (typeof caches === "undefined") return false;
  const url = `${baseUrl(model)}/onnx/model_${model.dtype}.onnx_data`;
  return Boolean(await (await caches.open(ONNX_CACHE)).match(url));
}

