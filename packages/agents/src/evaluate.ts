import { createHeadsUpGame, legalActions } from "@ai-poker/poker-engine";
import {
  emptyTelemetry,
  recordDecision,
  type Agent,
  type DecisionTelemetry
} from "./index.js";
import { simulateHand } from "./simulate.js";

export type AgentEvaluation = Readonly<{
  seed: number;
  telemetry: DecisionTelemetry;
}>;

export type MatchupEvaluation = Readonly<{
  seed: number;
  deals: number;
  mirroredHands: number;
  agentAWins: number;
  agentBWins: number;
  ties: number;
  agentANetChips: number;
  agentBNetChips: number;
  averagePot: number;
  agentATelemetry: DecisionTelemetry;
  agentBTelemetry: DecisionTelemetry;
  meanAgentANetChipsPerDeal: number;
  standardDeviationAgentANetChipsPerDeal: number;
  confidence95AgentANetChipsPerDeal: readonly [number, number];
}>;

function sampleStandardDeviation(values: readonly number[], mean: number): number {
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

function validateSeedRange(startSeed: number, count: number): void {
  if (!Number.isSafeInteger(startSeed) || startSeed > Number.MAX_SAFE_INTEGER - (count - 1)) {
    throw new Error("seed range must use safe integers");
  }
  if (count > 2 ** 32) throw new Error("seed range cannot exceed the 32-bit seed period");
}

export function evaluateDecisions(agent: Agent, startSeed: number, hands: number): AgentEvaluation {
  if (!Number.isInteger(hands) || hands < 1) throw new Error("hands must be a positive integer");
  validateSeedRange(startSeed, hands);
  let telemetry = emptyTelemetry();
  for (let offset = 0; offset < hands; offset += 1) {
    const state = createHeadsUpGame(startSeed + offset);
    const playerIndex = state.currentPlayer;
    const output = agent({ state, playerIndex, rngState: startSeed + offset });
    if (!legalActions(state, playerIndex).some((action) => JSON.stringify(action) === JSON.stringify(output.action))) {
      throw new Error("Agent returned an illegal action");
    }
    telemetry = recordDecision(telemetry, output.action);
  }
  return { seed: startSeed, telemetry };
}

export function evaluateMirroredMatchup(agentA: Agent, agentB: Agent, startSeed: number, deals: number): MatchupEvaluation {
  if (!Number.isInteger(deals) || deals < 2) throw new Error("deals must be an integer of at least 2");
  validateSeedRange(startSeed, deals);
  let agentAWins = 0;
  let agentBWins = 0;
  let ties = 0;
  let agentANetChips = 0;
  let agentBNetChips = 0;
  let totalPot = 0;
  let agentATelemetry = emptyTelemetry();
  let agentBTelemetry = emptyTelemetry();
  const netChipSamples: number[] = [];

  for (let offset = 0; offset < deals; offset += 1) {
    const seed = startSeed + offset;
    const first = simulateHand([agentA, agentB], seed);
    const second = simulateHand([agentB, agentA], seed);
    const dealANetChips = (first.finalStacks[0] - 200) + (second.finalStacks[1] - 200);
    const dealBNetChips = (first.finalStacks[1] - 200) + (second.finalStacks[0] - 200);
    agentATelemetry = addTelemetry(agentATelemetry, first.telemetry[0]!);
    agentATelemetry = addTelemetry(agentATelemetry, second.telemetry[1]!);
    agentBTelemetry = addTelemetry(agentBTelemetry, first.telemetry[1]!);
    agentBTelemetry = addTelemetry(agentBTelemetry, second.telemetry[0]!);
    agentANetChips += dealANetChips;
    agentBNetChips += dealBNetChips;
    netChipSamples.push(dealANetChips);
    totalPot += first.finalState.pot + second.finalState.pot;

    if (dealANetChips > dealBNetChips) agentAWins += 1;
    else if (dealBNetChips > dealANetChips) agentBWins += 1;
    else ties += 1;
  }

  const meanAgentANetChipsPerDeal = agentANetChips / deals;
  const standardDeviationAgentANetChipsPerDeal = sampleStandardDeviation(netChipSamples, meanAgentANetChipsPerDeal);
  const margin = 1.96 * standardDeviationAgentANetChipsPerDeal / Math.sqrt(deals);
  return {
    seed: startSeed,
    deals,
    mirroredHands: deals * 2,
    agentAWins,
    agentBWins,
    ties,
    agentANetChips,
    agentBNetChips,
    averagePot: totalPot / (deals * 2),
    agentATelemetry,
    agentBTelemetry,
    meanAgentANetChipsPerDeal,
    standardDeviationAgentANetChipsPerDeal,
    confidence95AgentANetChipsPerDeal: [meanAgentANetChipsPerDeal - margin, meanAgentANetChipsPerDeal + margin]
  };
}

function addTelemetry(left: DecisionTelemetry, right: DecisionTelemetry): DecisionTelemetry {
  return {
    decisions: left.decisions + right.decisions,
    folds: left.folds + right.folds,
    checks: left.checks + right.checks,
    calls: left.calls + right.calls,
    raises: left.raises + right.raises
  };
}
