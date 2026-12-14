/// <reference lib="webworker" />
import { AutoTokenizer, env, pipeline, PreTrainedTokenizer, TextStreamer, type TextGenerationPipeline } from "@huggingface/transformers";
import * as ort from "onnxruntime-web/webgpu";
import { legalActions } from "@ai-poker/poker-engine";
import { generateGreedy, type SessionLike, type TensorConstructor } from "../llm/onnxDecoder";
import { findModel, type SpeedTestModel } from "./models";
import { describeSeat, parseMove, speedTestPosition, SYSTEM_PROMPT } from "./prompt";
import type { MoveTiming } from "./stats";

// Loads one language model in the browser and times it answering the same poker position several times.
// The first answer is a warm-up (WebGPU compiles its shaders then) and is reported but not counted.
export type SpeedTestRequest = Readonly<{ type: "run"; modelId: string; runs: number; maxNewTokens: number }>;
export type SpeedTestMessage =
  | Readonly<{ type: "progress"; loaded: number; total: number }>
  | Readonly<{ type: "loaded"; loadMs: number; downloaded: boolean }>
  | Readonly<{ type: "move"; index: number; warmup: boolean; timing: MoveTiming }>
  | Readonly<{ type: "done" }>
  | Readonly<{ type: "error"; stage: "load" | "answer"; message: string }>;

const post = (message: SpeedTestMessage) => self.postMessage(message);

/** Whether the model's weights are already in Transformers.js's browser cache, so loading reads no network. */
async function weightsCached(repo: string, dtype: string): Promise<boolean> {
  if (typeof caches === "undefined") return false;
  const cache = await caches.open(env.cacheKey);
  const file = `${repo}/resolve/main/onnx/model_${dtype}.onnx_data`;
  return (await cache.keys()).some((request) => request.url.endsWith(file));
}

type Message = { role: string; content: string };

/** A loaded model that answers a chat, calling onToken for every new token, greedily (no sampling). */
type Answerer = {
  answer(messages: Message[], maxNewTokens: number, onToken: () => void): Promise<string>;
  dispose(): Promise<void>;
};

async function transformersAnswerer(model: SpeedTestModel): Promise<Answerer> {
  const generator = await pipeline("text-generation", model.repo, {
    dtype: model.dtype,
    device: "webgpu",
    progress_callback: (info) => {
      if (info.status === "progress_total") post({ type: "progress", loaded: info.loaded, total: info.total });
    }
  }) as TextGenerationPipeline;
  return {
    async answer(messages, maxNewTokens, onToken) {
      const streamer = new TextStreamer(generator.tokenizer, { skip_prompt: true, skip_special_tokens: true, token_callback_function: onToken });
      const output = await generator(messages, {
        max_new_tokens: maxNewTokens,
        do_sample: false,
        streamer,
        tokenizer_encode_kwargs: { enable_thinking: false }
      });
      return lastReply(output);
    },
    dispose: () => generator.dispose()
  };
}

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
async function onnxRuntimeAnswerer(model: SpeedTestModel): Promise<Answerer> {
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
    post({ type: "progress", loaded, total: [...totals.values()].reduce((sum, size) => sum + size, 0) });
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
async function onnxCached(model: SpeedTestModel): Promise<boolean> {
  if (typeof caches === "undefined") return false;
  const url = `${baseUrl(model)}/onnx/model_${model.dtype}.onnx_data`;
  return Boolean(await (await caches.open(ONNX_CACHE)).match(url));
}

async function run({ modelId, runs, maxNewTokens }: SpeedTestRequest) {
  const model = findModel(modelId);
  if (!model) {
    post({ type: "error", stage: "load", message: `Unknown model ${modelId}` });
    return;
  }
  let answerer: Answerer;
  let downloaded = true;
  const loadStart = performance.now();
  try {
    const cached = model.runtime === "onnxruntime" ? onnxCached(model) : weightsCached(model.repo, model.dtype);
    downloaded = !(await cached.catch(() => false));
    answerer = model.runtime === "onnxruntime" ? await onnxRuntimeAnswerer(model) : await transformersAnswerer(model);
  } catch (error) {
    post({ type: "error", stage: "load", message: messageOf(error) });
    return;
  }
  post({ type: "loaded", loadMs: performance.now() - loadStart, downloaded });

  const position = speedTestPosition();
  const legal = legalActions(position.state, position.seat);
  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: describeSeat(position) }
  ];
  try {
    for (let index = 0; index <= runs; index += 1) {
      let tokens = 0;
      let firstTokenMs: number | null = null;
      const start = performance.now();
      const answer = await answerer.answer(messages, maxNewTokens, () => {
        if (tokens === 0) firstTokenMs = performance.now() - start;
        tokens += 1;
      });
      const totalMs = performance.now() - start;
      post({
        type: "move",
        index,
        warmup: index === 0,
        timing: { firstTokenMs, totalMs, tokens, answer, legal: parseMove(answer, legal) !== null }
      });
    }
  } catch (error) {
    post({ type: "error", stage: "answer", message: messageOf(error) });
    return;
  } finally {
    // A failed release (for example a lost GPU device) must not stop the page from hearing that the test ended.
    await answerer.dispose().catch(() => undefined);
  }
  post({ type: "done" });
}

const messageOf = (error: unknown) => String(error instanceof Error ? error.message : error);

/** The pipeline returns the whole chat; the model's answer is the last message. */
function lastReply(output: unknown): string {
  const first = Array.isArray(output) ? output[0] : undefined;
  const text = (first as { generated_text?: unknown } | undefined)?.generated_text;
  if (typeof text === "string") return text.trim();
  if (Array.isArray(text)) {
    const last = text.at(-1) as { content?: unknown } | undefined;
    if (typeof last?.content === "string") return last.content.trim();
  }
  return "";
}

self.onmessage = (event: MessageEvent<SpeedTestRequest>) => {
  if (event.data?.type !== "run") return;
  run(event.data).catch((error: unknown) => post({ type: "error", stage: "answer", message: messageOf(error) }));
};
