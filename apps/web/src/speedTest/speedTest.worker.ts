/// <reference lib="webworker" />
import { env, pipeline, TextStreamer, type TextGenerationPipeline } from "@huggingface/transformers";
import { legalActions } from "@ai-poker/poker-engine";
import { onnxCached, onnxRuntimeAnswerer } from "../llm/onnxModel";
import type { Answerer } from "../llm/onnxModel";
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
    answerer = model.runtime === "onnxruntime" ? await onnxRuntimeAnswerer(model, (loaded, total) => post({ type: "progress", loaded, total })) : await transformersAnswerer(model);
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
