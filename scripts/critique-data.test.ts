import { describe, expect, it } from "vitest";
import { CRITIQUE_CHECK_SEED, CRITIQUE_DATA_SEED, CRITIQUE_OPPONENTS, critiqueModel } from "./critique-data.js";
import { currentChampion, GATE_SEED_BASE, loadHall } from "./promotion.js";

describe("critique training data (roadmap 4.5)", () => {
  it("reviews the champion against each opponent and sums the counts", () => {
    const champion = currentChampion(loadHall()).name;
    const { records, summary } = critiqueModel(`ml/models/${champion}.json`, champion, 10, CRITIQUE_DATA_SEED);
    expect(Object.keys(summary.perOpponent)).toEqual([...CRITIQUE_OPPONENTS]);
    const opponents = Object.values(summary.perOpponent);
    expect(opponents.reduce((sum, x) => sum + x.decisions, 0)).toBe(summary.decisions);
    expect(opponents.reduce((sum, x) => sum + x.mistakes, 0)).toBe(summary.mistakes);
    expect(records).toHaveLength(summary.mistakes);
    expect(records.every((record) => record.observation && record.bot === champion)).toBe(true);
  });

  it("uses deals apart from the gate's", () => {
    expect(CRITIQUE_DATA_SEED).toBeGreaterThan(GATE_SEED_BASE + 10_000_000);
    // The check deals stay apart from the training deals for any sensible deal count.
    expect(CRITIQUE_CHECK_SEED - CRITIQUE_DATA_SEED).toBeGreaterThan(2 * 100_000);
  });
});
