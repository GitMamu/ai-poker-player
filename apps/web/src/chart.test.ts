import { describe, expect, it } from "vitest";
import { checkOrCallAgent, searchAgent } from "@ai-poker/agents";
import { resolveBot } from "./bots.js";
import { chartHand, strategyChart } from "./chart.js";
import { runChartLab } from "./lab.js";

const cell = (chart: ReturnType<typeof strategyChart>, hand: string) => chart.cells.find((entry) => entry.hand === hand)!;

describe("strategy chart", () => {
  it("has the 169 kinds of starting hand, each once, covering all 1,326 combinations", () => {
    const chart = strategyChart(checkOrCallAgent, "open", 7, 1);
    expect(chart.cells).toHaveLength(169);
    expect(new Set(chart.cells.map((entry) => entry.hand)).size).toBe(169);
    expect(chart.cells.reduce((sum, entry) => sum + entry.combos, 0)).toBe(1326);
    expect(chartHand(0, 0).hand).toBe("AA");
    expect(chartHand(0, 1).hand).toBe("AKs");
    expect(chartHand(1, 0).hand).toBe("AKo");
    expect(chartHand(12, 11).hand).toBe("32o");
    expect(chartHand(5, 12).hand).toBe("92s");
  });

  it("gives every cell move shares that add up to one, and totals that do too", () => {
    const chart = strategyChart(searchAgent, "facing-raise", 7, 3);
    for (const entry of chart.cells) expect(entry.raise + entry.call + entry.check + entry.fold).toBeCloseTo(1, 12);
    const { raise, call, check, fold } = chart.totals;
    expect(raise + call + check + fold).toBeCloseTo(1, 12);
  });

  it("is the same every time for the same bot, spot, seed and tries", () => {
    expect(strategyChart(searchAgent, "open", 11, 2)).toEqual(strategyChart(searchAgent, "open", 11, 2));
  });

  it("shows the Caller calling every hand, since it never raises or folds", () => {
    const chart = strategyChart(checkOrCallAgent, "open", 7, 2);
    expect(chart.cells.every((entry) => entry.call === 1)).toBe(true);
  });

  it("shows the Thinker raising aces, and folding only weak hands, and rarely: calling a raise is cheap in this limit game", () => {
    const opening = strategyChart(searchAgent, "open", 7, 4);
    expect(cell(opening, "AA").raise).toBe(1);
    const facing = strategyChart(searchAgent, "facing-raise", 7, 4);
    expect(cell(facing, "AA").raise).toBe(1);
    // A call needs about a third of the pot, and even 72o wins about 35% against a random hand.
    expect(cell(facing, "72o").call).toBe(1);
    const folded = facing.cells.filter((entry) => entry.fold > 0);
    expect(folded.length).toBeGreaterThan(0);
    for (const entry of folded) expect(entry.hand[0] !== entry.hand[1] && !entry.hand.includes("A"), entry.hand).toBe(true);
    expect(facing.totals.fold).toBeLessThan(0.05);
  });

  it("matches the Calculator's own rule: it raises every hand its score puts at the raise line", () => {
    // Pairs of tens or better score at least 0.62 on the Calculator's hand score, so it always raises them.
    const chart = strategyChart(resolveBot({ id: "probability" }).agent, "open", 7, 5);
    for (const hand of ["AA", "KK", "QQ", "JJ", "TT"]) expect(cell(chart, hand).raise).toBe(1);
  });

  it("runs in the lab only with sensible settings", () => {
    const request = { kind: "chart", bot: { id: "search" }, spot: "open", samples: 1, seed: 3 } as const;
    expect(runChartLab(request).chart.cells).toHaveLength(169);
    expect(() => runChartLab({ ...request, samples: 0 })).toThrow("samples");
    expect(() => runChartLab({ ...request, samples: 51 })).toThrow("samples");
    expect(() => runChartLab({ ...request, seed: -1 })).toThrow("seed");
    expect(() => runChartLab({ ...request, spot: "river" as never })).toThrow("spot");
  });
});
