/// <reference lib="webworker" />
import { findModel } from "../speedTest/models";
import { onnxRuntimeAnswerer, type Answerer, type Message } from "./onnxModel";

// Holds the game's language model in a worker, so loading it and answering never freeze the table.
export type LlmPlayerRequest =
  | Readonly<{ type: "load"; modelId: string }>
  | Readonly<{ type: "ask"; id: number; messages: readonly Message[]; maxNewTokens: number }>;
export type LlmPlayerMessage =
  | Readonly<{ type: "progress"; loaded: number; total: number }>
  | Readonly<{ type: "loaded" }>
  | Readonly<{ type: "answer"; id: number; text: string }>
  | Readonly<{ type: "error"; id?: number; message: string }>;

const post = (message: LlmPlayerMessage) => self.postMessage(message);
const messageOf = (error: unknown) => String(error instanceof Error ? error.message : error);
let answerer: Answerer | null = null;
// Questions are answered one at a time, in the order they came.
let queue: Promise<unknown> = Promise.resolve();

self.onmessage = (event: MessageEvent<LlmPlayerRequest>) => {
  const request = event.data;
  if (request?.type === "load") {
    const model = findModel(request.modelId);
    if (!model || model.runtime !== "onnxruntime") {
      post({ type: "error", message: `${request.modelId} is not a model the game can run` });
      return;
    }
    onnxRuntimeAnswerer(model, (loaded, total) => post({ type: "progress", loaded, total })).then(
      (loadedAnswerer) => { answerer = loadedAnswerer; post({ type: "loaded" }); },
      (error: unknown) => post({ type: "error", message: messageOf(error) })
    );
  } else if (request?.type === "ask") {
    queue = queue.then(async () => {
      if (!answerer) throw new Error("the model is not loaded");
      post({ type: "answer", id: request.id, text: await answerer.answer([...request.messages], request.maxNewTokens, () => undefined) });
    }).catch((error: unknown) => post({ type: "error", id: request.id, message: messageOf(error) }));
  }
};
