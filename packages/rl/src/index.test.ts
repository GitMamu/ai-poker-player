import { describe, expect, it } from "vitest";
import {
  applyKuhnAction,
  cautiousKuhnPolicy,
  createKuhnStrategyPolicy,
  dealKuhnCards,
  evaluateKuhnExploitability,
  evaluateKuhnPolicy,
  isTerminalKuhnHistory,
  kuhnUtility,
  legalKuhnActions,
  trainKuhnCfr,
  createKuhnQPolicy,
  trainKuhnQLearning,
  type KuhnState
} from "./index.js";

describe("Kuhn CFR", () => {
  it("enforces the small game's legal action tree", () => {
    const state: KuhnState = { cards: [2, 0], history: "", currentPlayer: 0 };
    expect(legalKuhnActions(state)).toEqual(["check", "bet"]);
    expect(applyKuhnAction(state, "check").history).toBe("c");
    expect(applyKuhnAction(state, "bet").history).toBe("b");
    expect(isTerminalKuhnHistory("cc")).toBe(true);
  });

  it("uses zero-sum terminal utilities", () => {
    expect(kuhnUtility({ cards: [2, 0], history: "cc", currentPlayer: 0 })).toBe(1);
    expect(kuhnUtility({ cards: [0, 2], history: "cc", currentPlayer: 0 })).toBe(-1);
    expect(kuhnUtility({ cards: [2, 0], history: "bf", currentPlayer: 0 })).toBe(1);
    expect(kuhnUtility({ cards: [2, 0], history: "cbf", currentPlayer: 0 })).toBe(-1);
  });

  it("samples all six ordered private-card deals without replacement", () => {
    const randomDraws: readonly (readonly [number, number])[] = [
      [0.1, 0.1],
      [0.1, 0.9],
      [0.5, 0.1],
      [0.5, 0.9],
      [0.9, 0.1],
      [0.9, 0.9]
    ];
    const deals = randomDraws.map(([first, second]) => {
      const draws = [first, second];
      return dealKuhnCards(() => draws.shift()!);
    });

    expect(deals).toEqual([[0, 1], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1]]);
  });

  it("trains deterministically from an explicit seed", () => {
    const first = trainKuhnCfr(10_000, 42);
    const second = trainKuhnCfr(10_000, 42);
    expect(first).toEqual(second);
    expect(first.averageUtility).toBeCloseTo(-1 / 18, 2);
    for (const strategy of Object.values(first.strategy)) {
      const total = strategy.check + strategy.bet + strategy.call + strategy.fold;
      expect(total).toBeCloseTo(1);
    }
    expect(JSON.parse(JSON.stringify(first))).toEqual(first);
  });

  it("reports exact low exploitability for converged Kuhn CFR", () => {
    const trained = trainKuhnCfr(10_000, 42);
    const report = evaluateKuhnExploitability(trained.strategy);
    expect(report.value).toBeCloseTo(-1 / 18, 2);
    expect(report.exploitability).toBeLessThan(0.05);
    expect(report.bestResponseValuePlayer0).toBeGreaterThanOrEqual(report.value);
    expect(report.bestResponseValuePlayer1).toBeGreaterThanOrEqual(-report.value);
  });

  it("evaluates a learned policy against a fixed policy deterministically", () => {
    const trained = trainKuhnCfr(10_000, 42);
    const learned = createKuhnStrategyPolicy(trained.strategy);
    const first = evaluateKuhnPolicy(learned, cautiousKuhnPolicy, 100, 42);
    const second = evaluateKuhnPolicy(learned, cautiousKuhnPolicy, 100, 42);
    expect(first).toEqual(second);
    expect(first.wins + first.losses + first.ties).toBe(100);
    expect(JSON.parse(JSON.stringify(first))).toEqual(first);
  });

  it("evaluates all ordered deals reproducibly", () => {
    const observedDeals = new Map<string, number>();
    const observeDeal = (state: KuhnState) => {
      if (state.history === "" && state.currentPlayer === 0) {
        const key = state.cards.join(",");
        observedDeals.set(key, (observedDeals.get(key) ?? 0) + 1);
      }
      return "check" as const;
    };

    const first = evaluateKuhnPolicy(observeDeal, cautiousKuhnPolicy, 600, 42);
    const counts = [...observedDeals.values()];
    expect(observedDeals.size).toBe(6);
    expect(counts.every((count) => count >= 60 && count <= 140)).toBe(true);
    expect(first).toEqual(evaluateKuhnPolicy(observeDeal, cautiousKuhnPolicy, 600, 42));
  });

  it("trains a deterministic tabular Q-learning contrast", () => {
    const first = trainKuhnQLearning(200, 42);
    const second = trainKuhnQLearning(200, 42);
    expect(first).toEqual(second);
    expect(Object.keys(first.qValues).length).toBeGreaterThan(0);
    const evaluation = evaluateKuhnPolicy(createKuhnQPolicy(first.qValues), cautiousKuhnPolicy, 100, 42);
    expect(evaluation.wins + evaluation.losses + evaluation.ties).toBe(100);
    expect(JSON.parse(JSON.stringify(first))).toEqual(first);
  });

  it("rejects non-finite Q-learning parameters rather than creating invalid rewards", () => {
    for (const key of ["alpha", "gamma", "epsilon"] as const) {
      for (const value of [NaN, Infinity, -Infinity]) {
        expect(() => trainKuhnQLearning(2, 42, { [key]: value }))
          .toThrow("alpha, gamma, and epsilon are out of range");
      }
    }
    expect(() => trainKuhnQLearning(2, 42, { alpha: 0 })).toThrow("out of range");
    const result = trainKuhnQLearning(2, 42, { alpha: 1, gamma: 0, epsilon: 0 });
    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
  });
});
