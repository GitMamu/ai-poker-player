import { describe, expect, it } from "vitest";
import { createHeadsUpGame, legalActions, mulberry32, type Action } from "@ai-poker/poker-engine";
import { createHoldemQPolicy, holdemObservationKey, runHoldemLearningExperiment } from "./holdem-learning.js";
import { checkOrCallAgent } from "./index.js";
import { adaptObservationAgent, observeHoldem } from "./observation.js";
import { simulateHand } from "./simulate.js";

describe("educational Hold'em Q-learning", () => {
  it("uses only legal actions even when a forbidden action has the highest value", () => {
    const state = createHeadsUpGame(42);
    const observation = observeHoldem(state, state.currentPlayer);
    const policy = createHoldemQPolicy({ [holdemObservationKey(observation)]: { check: 1000, call: 1 } });
    expect(legalActions(state)).toContainEqual(policy({ observation, rngState: 42 }).action);
    expect(policy({ observation, rngState: 42 }).action.type).toBe("call");
  });

  it("trains and evaluates reproducibly on disjoint mirrored deals", () => {
    const options = { trainingSeed: 42, trainingHands: 50, evaluationSeed: 1000, evaluationDeals: 20 };
    const first = runHoldemLearningExperiment(options);
    expect(runHoldemLearningExperiment(options)).toEqual(first);
    expect(first.statesLearned).toBeGreaterThan(0);
    expect(Object.keys(first.qValues).some((key) => key.includes("|button|"))).toBe(true);
    expect(Object.keys(first.qValues).some((key) => key.includes("|other|"))).toBe(true);
    expect(first.evaluation.deals).toBe(20);
    expect(first.evaluation.mirroredHands).toBe(40);
    expect(first.evaluation.agentANetChips + first.evaluation.agentBNetChips).toBe(0);
    expect(first.untrainedEvaluation.seed).toBe(first.evaluation.seed);
    expect(first.untrainedEvaluation.deals).toBe(first.evaluation.deals);
    expect(first.untrainedEvaluation.agentANetChips).toBe(0);
    expect(first.untrainedEvaluation.agentATelemetry.raises).toBe(0);
    expect(JSON.parse(JSON.stringify(first))).toEqual(first);
  });

  it("uses final stack minus starting stack as the only terminal reward", () => {
    let last: { key: string; action: Action["type"] } | undefined;
    const emptyPolicy = createHoldemQPolicy({});
    const learner = adaptObservationAgent(({ observation, rngState }) => {
      const random = mulberry32(rngState);
      const action = random() < 0.1
        ? observation.legalActions[Math.floor(random() * observation.legalActions.length)]!
        : emptyPolicy({ observation, rngState }).action;
      last = { key: holdemObservationKey(observation), action: action.type };
      return { action, rngState: Math.floor(random() * 2 ** 32) };
    });
    const hand = simulateHand([learner, checkOrCallAgent], 42);
    const reward = hand.finalStacks[0]! - 200;
    const result = runHoldemLearningExperiment({
      trainingSeed: 42, trainingHands: 1, evaluationSeed: 100, evaluationDeals: 2
    });
    expect(result.trainingNetChips).toBe(reward);
    expect(last).toBeDefined();
    expect(result.qValues[last!.key]![last!.action]).toBeCloseTo(0.1 * reward);
  });

  it("rejects overlapping or wrapping training and evaluation seeds", () => {
    const options = { trainingSeed: 42, trainingHands: 10, evaluationSeed: 52, evaluationDeals: 2 };
    expect(() => runHoldemLearningExperiment({ ...options, evaluationSeed: 51 })).toThrow("must not overlap");
    expect(() => runHoldemLearningExperiment({ ...options, trainingSeed: 2 ** 32 - 1, trainingHands: 2 }))
      .toThrow("non-wrapping");
    expect(() => runHoldemLearningExperiment({ ...options, evaluationDeals: 1 })).toThrow("hand counts");
  });
});
