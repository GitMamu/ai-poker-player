import { describe, expect, it, vi } from "vitest";

vi.mock("@ai-poker/poker-engine", async (importOriginal) => {
  const engine = await importOriginal<typeof import("@ai-poker/poker-engine")>();
  return {
    ...engine,
    legalActions: () => [{ type: "check" as const }],
    applyAction: (state: import("@ai-poker/poker-engine").GameState) => state
  };
});

import type { Agent } from "./index.js";
import { simulateHand } from "./simulate.js";

describe("simulation safety limit", () => {
  it("reports a stalled hand rather than producing an unfinished result", () => {
    const agent: Agent = ({ rngState }) => ({ action: { type: "check" }, rngState });
    expect(() => simulateHand([agent, agent], 42)).toThrow("action limit for seed 42");
  });
});
