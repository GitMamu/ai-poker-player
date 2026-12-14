import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  plugins: [react()],
  // Every worker is started with { type: "module" }, and the lab worker downloads the neural net's weights as a
  // separate file only when a run needs them, which needs ES-module worker output (the default, IIFE, cannot split).
  worker: { format: "es" },
  // Three pages: the game, and two language-model tools, the speed test (roadmap 5.2) and the gate (roadmap 5, step 5),
  // which load Transformers.js and ONNX Runtime only there.
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        speedTest: fileURLToPath(new URL("./speed-test.html", import.meta.url)),
        llmGate: fileURLToPath(new URL("./llm-gate.html", import.meta.url))
      }
    }
  },
  resolve: {
    alias: [
      {
        find: "@ai-poker/agents/baseline",
        replacement: fileURLToPath(new URL("../../packages/agents/src/baseline.ts", import.meta.url))
      },
      {
        find: "@ai-poker/agents",
        replacement: fileURLToPath(new URL("../../packages/agents/src/index.ts", import.meta.url))
      },
      {
        find: "@ai-poker/rl",
        replacement: fileURLToPath(new URL("../../packages/rl/src/index.ts", import.meta.url))
      },
      {
        find: "@ai-poker/evolution",
        replacement: fileURLToPath(new URL("../../packages/evolution/src/index.ts", import.meta.url))
      },
      {
        find: "@ai-poker/poker-engine",
        replacement: fileURLToPath(new URL("../../packages/poker-engine/dist/index.js", import.meta.url))
      },
      {
        find: "@ai-poker/explanations",
        replacement: fileURLToPath(new URL("../../packages/explanations/src/index.ts", import.meta.url))
      }
    ]
  }
});
