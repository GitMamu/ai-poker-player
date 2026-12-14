// Language models the speed test can load (roadmap 5.2). Sizes are the 4-bit (q4f16) ONNX files on Hugging Face,
// read from each repository's file list on 2026-12-10.
export type SpeedTestModel = Readonly<{
  id: string;
  label: string;
  repo: string;
  dtype: "q4f16";
  /**
   * How the model is run: through Transformers.js's pipeline, or straight on ONNX Runtime with our own loop
   * (src/llm/onnxDecoder.ts) for graphs whose inputs Transformers.js does not send.
   */
  runtime: "transformers" | "onnxruntime";
  /** Where the files are when not on Hugging Face: a folder served with the page, for testing a fresh export. */
  localPath?: string;
  sizeGb: number;
  role: string;
}>;


/**
 * A fresh export from the training notebook, copied into the built site's `local-models/latest/` folder (never
 * committed, never deployed: see .gitignore). Listed only when the page is served from this computer.
 */
const LOCAL_EXPORT: SpeedTestModel = {
  id: "local-export",
  label: "Local export (a fine-tuned model in /local-models/latest/, our loop)",
  repo: "local-models/latest",
  dtype: "q4f16",
  runtime: "onnxruntime",
  localPath: "/",
  sizeGb: 1.4,
  role: "For testing a model fresh from the training notebook before it is uploaded"
};

const onThisComputer = ["localhost", "127.0.0.1", "[::1]"].includes(globalThis.location?.hostname ?? "");

/**
 * The fine-tuned poker model the game plays with (roadmap 5, steps 4 to 7): LFM3-1.7B, LoRA-tuned on league-v2's
 * moves with table talk, and on explanations, coach answers and chat (data version 2), exported by Liquid AI's
 * exporter. It passed the language-model gate (ml/runs/2026-12-14-llm-v2).
 */
export const GAME_MODEL: SpeedTestModel = {
  id: "ai-poker-player-lfm3-v2",
  label: "ai-poker-player-lfm3-v2 (fine-tuned for poker, talks and coaches, our loop)",
  repo: "HugMamu/ai-poker-player-lfm3-v2",
  dtype: "q4f16",
  runtime: "onnxruntime",
  sizeGb: 1.38,
  role: "The model the game plays with"
};

/** The first fine-tuned model: moves and reasons only (data version 1, ml/runs/2026-12-14-llm-v1). Kept to compare. */
const MODEL_V1: SpeedTestModel = {
  id: "ai-poker-player-lfm3-v1",
  label: "ai-poker-player-lfm3-v1 (fine-tuned for poker, moves only, our loop)",
  repo: "HugMamu/ai-poker-player-lfm3-v1",
  dtype: "q4f16",
  runtime: "onnxruntime",
  sizeGb: 1.38,
  role: "The first fine-tuned model, before table talk and coaching"
};

export const SPEED_TEST_MODELS: readonly SpeedTestModel[] = [
  {
    id: "lfm3-1.7b",
    label: "LFM3-1.7B (Liquid AI, community ONNX)",
    repo: "onnx-community/LFM3-1.7B-ONNX",
    dtype: "q4f16",
    runtime: "transformers",
    sizeGb: 1.09,
    role: "First choice"
  },
  {
    id: "lfm3-1.7b-liquid",
    label: "LFM3-1.7B (Liquid AI's own ONNX, our loop)",
    repo: "LiquidAI/LFM3-1.7B-ONNX",
    dtype: "q4f16",
    runtime: "onnxruntime",
    sizeGb: 1.38,
    role: "The untuned base model, in the format of our fine-tuned one (Liquid AI's exporter)"
  },
  GAME_MODEL,
  MODEL_V1,
  {
    id: "lfm2.5-1.2b",
    label: "LFM2.5-1.2B-Instruct (Liquid AI)",
    repo: "LiquidAI/LFM2.5-1.2B-Instruct-ONNX",
    dtype: "q4f16",
    runtime: "transformers",
    sizeGb: 0.76,
    role: "Backup if both are too slow"
  },
  {
    id: "smollm3-3b",
    label: "SmolLM3-3B (Hugging Face)",
    repo: "HuggingFaceTB/SmolLM3-3B-ONNX",
    dtype: "q4f16",
    runtime: "transformers",
    sizeGb: 2.12,
    role: "Backup if LFM3 will not load"
  },
  ...(onThisComputer ? [LOCAL_EXPORT] : [])
];

export function findModel(id: string): SpeedTestModel | undefined {
  return SPEED_TEST_MODELS.find((model) => model.id === id);
}
