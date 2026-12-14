/// <reference lib="webworker" />
import { resolveBot } from "../bots";
import { gateAgainst, llmGateChecks, type GateCheck, type GateOpponentReport } from "../llm/gate";
import { onnxRuntimeAnswerer } from "../llm/onnxModel";
import { loadNetworkBot } from "../networkBot";
import { findModel } from "../speedTest/models";

// Runs the language-model gate (src/llm/gate.ts) in a worker: loads the model on WebGPU, then plays every deal
// from both seats against each opponent, with the shipped neural net (league-v2) as the teacher to compare with.
export type GateRequest = Readonly<{ type: "run"; modelId: string; deals: number; seed: number; opponents: readonly string[] }>;
export type GateMessage =
  | Readonly<{ type: "progress"; loaded: number; total: number }>
  | Readonly<{ type: "loaded"; loadMs: number }>
  | Readonly<{ type: "hand"; opponent: string; done: number; total: number; msPerDecision: number }>
  | Readonly<{ type: "opponent"; report: GateOpponentReport }>
  | Readonly<{ type: "done"; checks: GateCheck[]; passed: boolean; minutes: number }>
  | Readonly<{ type: "error"; message: string }>;

const post = (message: GateMessage) => self.postMessage(message);
/** The move is on the first line, so a few tokens are enough; the reason is not needed to play. */
const MOVE_TOKENS = 6;

async function run({ modelId, deals, seed, opponents }: GateRequest) {
  const model = findModel(modelId);
  if (!model || model.runtime !== "onnxruntime") throw new Error(`${modelId} is not a model the gate can run`);
  const start = performance.now();
  // The teacher first: if it fails to load, no model is holding GPU memory yet.
  const teacher = (await loadNetworkBot()).agent;
  const answerer = await onnxRuntimeAnswerer(model, (loaded, total) => post({ type: "progress", loaded, total }));
  post({ type: "loaded", loadMs: performance.now() - start });
  const reports: GateOpponentReport[] = [];
  let asked = 0;
  let askMs = 0;
  const ask = async (messages: readonly { role: string; content: string }[]) => {
    const begin = performance.now();
    const answer = await answerer.answer([...messages], MOVE_TOKENS, () => undefined);
    askMs += performance.now() - begin;
    asked += 1;
    return answer;
  };
  try {
    for (const [index, id] of opponents.entries()) {
      // Each opponent gets its own deals, so no hand is played twice.
      const report = await gateAgainst(ask, teacher, { id, agent: resolveBot({ id }).agent }, seed + index * deals, deals, (done) =>
        post({ type: "hand", opponent: id, done, total: deals * 2, msPerDecision: asked ? askMs / asked : 0 }));
      reports.push(report);
      post({ type: "opponent", report });
    }
  } finally {
    await answerer.dispose().catch(() => undefined);
  }
  const checks = llmGateChecks(reports);
  post({ type: "done", checks, passed: checks.every((check) => check.passed), minutes: (performance.now() - start) / 60_000 });
}

self.onmessage = (event: MessageEvent<GateRequest>) => {
  if (event.data?.type !== "run") return;
  run(event.data).catch((error: unknown) => post({ type: "error", message: String(error instanceof Error ? error.message : error) }));
};
