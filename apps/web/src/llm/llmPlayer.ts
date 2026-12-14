import { findModel, GAME_MODEL } from "../speedTest/models";
import type { Message } from "./onnxModel";
import type { LlmPlayerMessage, LlmPlayerRequest } from "./llmPlayer.worker";

/**
 * The loaded language model: ask it a chat, get its answer. The game asks it for moves, table talk, chat replies,
 * explanations and coach answers; `maxNewTokens` caps each answer (a move by default).
 */
export type LlmPlayer = Readonly<{ ask(messages: readonly Message[], maxNewTokens?: number): Promise<string>; dispose(): void }>;

/** Room for the move, its one-sentence reason and a line of table talk (about 45 tokens in the training data). */
export const ANSWER_TOKENS = 96;


/**
 * Which model the game loads: the fine-tuned one from Hugging Face, or, on a page served from this computer with
 * ?llm=local-export in its address, a fresh export copied into the built site (see the speed test's Local export).
 */
export function gameModelId(location: Pick<Location, "hostname" | "search"> = window.location): string {
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  const wanted = new URLSearchParams(location.search).get("llm");
  return local && wanted && findModel(wanted) ? wanted : GAME_MODEL.id;
}

/** Whether this browser can run the model: WebGPU with 16-bit float shaders, which the 4-bit file needs. */
export async function llmSupported(): Promise<boolean> {
  type Adapter = { features: { has(name: string): boolean } };
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<Adapter | null> } }).gpu;
  if (!gpu) return false;
  const adapter = await gpu.requestAdapter().catch(() => null);
  return Boolean(adapter?.features.has("shader-f16"));
}

let loading: Promise<LlmPlayer> | null = null;

/** Loads the model once per page; a failed load is forgotten, so trying again starts over. */
export function loadLlmPlayer(onProgress: (loaded: number, total: number) => void): Promise<LlmPlayer> {
  loading ??= new Promise<LlmPlayer>((resolve, reject) => {
    const worker = new Worker(new URL("./llmPlayer.worker.ts", import.meta.url), { type: "module" });
    const pending = new Map<number, { resolve(text: string): void; reject(error: Error): void }>();
    let next = 0;
    const fail = (error: Error) => {
      worker.terminate();
      for (const waiting of pending.values()) waiting.reject(error);
      pending.clear();
      loading = null;
      reject(error);
    };
    worker.onerror = (event) => { event.preventDefault(); fail(new Error(event.message || "the model worker did not start")); };
    worker.onmessage = (event: MessageEvent<LlmPlayerMessage>) => {
      const message = event.data;
      if (message.type === "progress") onProgress(message.loaded, message.total);
      else if (message.type === "loaded") {
        resolve({
          ask(messages, maxNewTokens = ANSWER_TOKENS) {
            const id = (next += 1);
            return new Promise<string>((done, failed) => {
              pending.set(id, { resolve: done, reject: failed });
              worker.postMessage({ type: "ask", id, messages: [...messages], maxNewTokens } satisfies LlmPlayerRequest);
            });
          },
          dispose() { worker.terminate(); loading = null; }
        });
      } else if (message.type === "answer") {
        pending.get(message.id)?.resolve(message.text);
        pending.delete(message.id);
      } else if (message.id !== undefined) {
        pending.get(message.id)?.reject(new Error(message.message));
        pending.delete(message.id);
      } else fail(new Error(message.message));
    };
    worker.postMessage({ type: "load", modelId: gameModelId() } satisfies LlmPlayerRequest);
  });
  return loading;
}
