import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  plugins: [react()],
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
