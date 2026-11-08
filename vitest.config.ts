import { defineConfig } from "vitest/config";

const engineSource = new URL("./packages/poker-engine/src/index.ts", import.meta.url).pathname;

export default defineConfig({
  resolve: {
    alias: {
      "@ai-poker/poker-engine": engineSource,
      "@ai-poker/agents/baseline": new URL("./packages/agents/src/baseline.ts", import.meta.url).pathname,
      "@ai-poker/agents/evaluate": new URL("./packages/agents/src/evaluate.ts", import.meta.url).pathname
      ,"@ai-poker/agents": new URL("./packages/agents/src/index.ts", import.meta.url).pathname
      ,"@ai-poker/rl": new URL("./packages/rl/src/index.ts", import.meta.url).pathname
      ,"@ai-poker/explanations": new URL("./packages/explanations/src/index.ts", import.meta.url).pathname
    }
  },
  test: {
    include: ["packages/**/*.test.ts", "apps/web/**/*.test.{ts,tsx}"],
    passWithNoTests: false
  }
});
