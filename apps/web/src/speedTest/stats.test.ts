import { describe, expect, it } from "vitest";
import { GAME_MODEL, SPEED_TEST_MODELS, findModel } from "./models";
import { median, summarise, TARGET_MS, type MoveTiming } from "./stats";

const move = (totalMs: number, tokens = 20, legal = true): MoveTiming =>
  ({ firstTokenMs: totalMs / 4, totalMs, tokens, answer: "call", legal });

describe("speed test stats", () => {
  it("takes the median", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(() => median([])).toThrow();
    expect(() => summarise([])).toThrow();
  });

  it("passes only when the median move is under the target", () => {
    expect(summarise([move(1000), move(2000), move(9000)]).passes).toBe(true);
    expect(summarise([move(1000), move(TARGET_MS), move(9000)]).passes).toBe(false);
  });

  it("times generation after the first token", () => {
    // Each move: first token at 250 ms, then tokens - 1 more in the remaining 750 ms.
    const summary = summarise([move(1000, 16), move(1000, 31, false)]);
    expect(summary.tokensPerSecond).toBe(30);
    expect(summary.legalAnswers).toBe(1);
    expect(summary.slowestMs).toBe(1000);
  });

  it("leaves answers with no tokens out of the first-word time", () => {
    const empty: MoveTiming = { firstTokenMs: null, totalMs: 200, tokens: 0, answer: "", legal: false };
    expect(summarise([move(1000), empty]).medianFirstTokenMs).toBe(250);
    expect(summarise([empty]).medianFirstTokenMs).toBeNull();
  });
});

describe("speed test models", () => {
  it("has LFM3-1.7B first and unique ids", () => {
    expect(SPEED_TEST_MODELS[0].repo).toBe("onnx-community/LFM3-1.7B-ONNX");
    expect(new Set(SPEED_TEST_MODELS.map((model) => model.id)).size).toBe(SPEED_TEST_MODELS.length);
    expect(findModel("smollm3-3b")?.repo).toBe("HuggingFaceTB/SmolLM3-3B-ONNX");
    expect(findModel("nope")).toBeUndefined();
    expect(findModel("ai-poker-player-lfm3-v1")?.repo).toBe("HugMamu/ai-poker-player-lfm3-v1");
    expect(GAME_MODEL.repo).toBe("HugMamu/ai-poker-player-lfm3-v2");
  });
});
