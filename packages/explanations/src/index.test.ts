import { describe, expect, it } from "vitest";
import { explainDecision, templateExplanationAdapter, type ExplanationInput } from "./index.js";

const input: ExplanationInput = {
  playerId: "seat-1",
  street: "flop",
  pot: 12,
  toCall: 2,
  decision: { action: "call", probability: 0.75 }
};

describe("explanation adapter", () => {
  it("creates deterministic text from structured input", () => {
    expect(explainDecision(input)).toBe(
      "seat-1 chose call on the flop street with a 12-chip pot with 2 chips to call. The selected action had an estimated 75% probability."
    );
    expect(explainDecision(input)).toBe(explainDecision(input));
  });

  it("supports a provider-neutral adapter without changing the input", () => {
    const snapshot = JSON.stringify(input);
    const result = explainDecision(input, (value) => `action=${value.decision.action}`);
    expect(result).toBe("action=call");
    expect(JSON.stringify(input)).toBe(snapshot);
  });

  it("rejects invalid decision probabilities", () => {
    expect(() => explainDecision({
      ...input,
      decision: { ...input.decision, probability: 1.1 }
    })).toThrow("between zero and one");
  });

  it("exposes the default adapter for later provider replacement", () => {
    expect(templateExplanationAdapter(input)).toContain("seat-1 chose call");
  });
});
