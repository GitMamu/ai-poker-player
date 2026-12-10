// Language models the speed test can load (roadmap 5.2). Sizes are the 4-bit (q4f16) ONNX files on Hugging Face,
// read from each repository's file list on 2026-12-10.
export type SpeedTestModel = Readonly<{
  id: string;
  label: string;
  repo: string;
  dtype: "q4f16";
  sizeGb: number;
  role: string;
}>;

export const SPEED_TEST_MODELS: readonly SpeedTestModel[] = [
  {
    id: "lfm3-1.7b",
    label: "LFM3-1.7B (Liquid AI, community ONNX)",
    repo: "onnx-community/LFM3-1.7B-ONNX",
    dtype: "q4f16",
    sizeGb: 1.09,
    role: "First choice"
  },
  {
    id: "lfm3-1.7b-liquid",
    label: "LFM3-1.7B (Liquid AI's own ONNX)",
    repo: "LiquidAI/LFM3-1.7B-ONNX",
    dtype: "q4f16",
    sizeGb: 1.38,
    role: "Liquid AI's docs say Transformers.js cannot load it; tested to check"
  },
  {
    id: "lfm2.5-1.2b",
    label: "LFM2.5-1.2B-Instruct (Liquid AI)",
    repo: "LiquidAI/LFM2.5-1.2B-Instruct-ONNX",
    dtype: "q4f16",
    sizeGb: 0.76,
    role: "Backup if both are too slow"
  },
  {
    id: "smollm3-3b",
    label: "SmolLM3-3B (Hugging Face)",
    repo: "HuggingFaceTB/SmolLM3-3B-ONNX",
    dtype: "q4f16",
    sizeGb: 2.12,
    role: "Backup if LFM3 will not load"
  }
];

export function findModel(id: string): SpeedTestModel | undefined {
  return SPEED_TEST_MODELS.find((model) => model.id === id);
}
