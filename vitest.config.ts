import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const sourcePath = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@ai-poker/poker-engine": sourcePath("./packages/poker-engine/src/index.ts"),
      "@ai-poker/agents/baseline": sourcePath("./packages/agents/src/baseline.ts"),
      "@ai-poker/agents/evaluate": sourcePath("./packages/agents/src/evaluate.ts"),
      "@ai-poker/agents": sourcePath("./packages/agents/src/index.ts"),
      "@ai-poker/rl": sourcePath("./packages/rl/src/index.ts"),
      "@ai-poker/evolution": sourcePath("./packages/evolution/src/index.ts"),
      "@ai-poker/explanations": sourcePath("./packages/explanations/src/index.ts")
    }
  },
  test: {
    include: ["packages/**/*.test.ts", "apps/web/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"],
    passWithNoTests: false
  }
});
