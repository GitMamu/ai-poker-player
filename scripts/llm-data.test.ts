import { describe, expect, it } from "vitest";
import { resolveBot } from "../apps/web/src/bots.js";
import { buildExamples, equityReason, LLM_DATA_OPPONENTS, LLM_DATA_SEED } from "./llm-data.js";
import { currentChampion, loadHall, memberAgent } from "./promotion.js";

describe("llm-data", () => {
  const opponents = LLM_DATA_OPPONENTS.map((id) => (id === "self" ? ("self" as const) : resolveBot({ id }).agent));
  const built = buildExamples(memberAgent(currentChampion(loadHall())), opponents, 24, LLM_DATA_SEED);
  const all = [...built.train, ...built.heldOut];

  it("holds every fifth hand out and counts every example's reason once", () => {
    expect(built.train.length).toBeGreaterThan(0);
    expect(built.heldOut.length).toBeGreaterThan(0);
    expect(built.reasons.equity + built.reasons.fallback).toBe(all.length);
    expect(built.reasons.equity).toBeGreaterThan(0);
  });

  it("answers only with a move the prompt lists as legal", () => {
    for (const example of all) {
      const legal = example.messages[1]!.content.match(/Legal moves: (.*)\./)![1]!.toLowerCase().split(", ");
      expect(legal).toContain(example.messages[2]!.content.split("\n")[0]!.toLowerCase());
    }
  });

  it("calls an opening bet a bet, and a bet into a bet a raise", () => {
    const answers = all.map((example) => example.messages[2]!.content.split(" ")[0]);
    expect(answers).toContain("Bet");
    expect(answers).toContain("Raise");
  });

  it("gives an equity reason only when its numbers agree with the move", () => {
    // A call needs 2 / (6 + 2) = 25%.
    expect(equityReason({ type: "call", amount: 2 }, "pair", 0.6, 6, 2)).toContain("more than the 25% a call needs");
    expect(equityReason({ type: "call", amount: 2 }, "high-card", 0.2, 6, 2)).toBeNull();
    expect(equityReason({ type: "fold" }, "high-card", 0.2, 6, 2)).toContain("less than the 25% a call needs");
    expect(equityReason({ type: "fold" }, "pair", 0.6, 6, 2)).toBeNull();
    expect(equityReason({ type: "raise", amount: 4 }, "pair", 0.7, 6, 2)).toContain("strong enough");
    expect(equityReason({ type: "raise", amount: 4 }, "high-card", 0.3, 6, 2)).toBeNull();
    expect(equityReason({ type: "check" }, "high-card", 0.3, 6, 0)).toContain("free card");
    expect(equityReason({ type: "check" }, "two-pair", 0.8, 6, 0)).toBeNull();
  });
});
