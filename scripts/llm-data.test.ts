import { describe, expect, it } from "vitest";
import { buildExamples, LLM_DATA_SEED } from "./llm-data.js";
import { currentChampion, loadHall, memberAgent } from "./promotion.js";

describe("llm-data", () => {
  const { train, heldOut } = buildExamples(memberAgent(currentChampion(loadHall())), 10, LLM_DATA_SEED);

  it("holds every fifth hand out", () => {
    expect(train.length).toBeGreaterThan(0);
    expect(heldOut.length).toBeGreaterThan(0);
  });

  it("answers only with a move the prompt lists as legal", () => {
    for (const example of [...train, ...heldOut]) {
      const prompt = example.messages[1]!.content;
      const legal = prompt.match(/Legal moves: (.*)\./)![1]!.toLowerCase().split(", ");
      const move = example.messages[2]!.content.split("\n")[0]!.toLowerCase();
      expect(legal).toContain(move);
    }
  });
});
