import { legalActions, mulberry32, type Action, type GameState } from "@ai-poker/poker-engine";

export type AgentInput = Readonly<{
  state: GameState;
  playerIndex: number;
  rngState: number;
}>;

export type AgentOutput = Readonly<{
  action: Action;
  rngState: number;
}>;

export type Agent = (input: AgentInput) => AgentOutput;

function chooseAction(actions: readonly Action[], index: number, rngState: number): AgentOutput {
  const action = actions[index];
  if (!action) throw new Error("Agent selected an unavailable action");
  const random = mulberry32(rngState);
  random();
  return { action, rngState: Math.floor(random() * 0x1_0000_0000) >>> 0 };
}

function handStrength(state: GameState, playerIndex: number): number {
  const cards = state.players[playerIndex].holeCards;
  const [first, second] = cards;
  if (!first || !second) return 0;
  const pairBonus = first.rank === second.rank ? 0.35 : 0;
  const highCardBonus = (first.rank + second.rank - 4) / 24;
  const suitedBonus = first.suit === second.suit ? 0.08 : 0;
  return Math.min(1, pairBonus + highCardBonus + suitedBonus);
}

export type HeuristicGenome = Readonly<{
  callThreshold: number;
  raiseThreshold: number;
  bluffFrequency: number;
}>;

export const defaultHeuristicGenome: HeuristicGenome = {
  callThreshold: 0.35,
  raiseThreshold: 0.62,
  bluffFrequency: 0.12
};

export function validateHeuristicGenome(genome: HeuristicGenome): void {
  if (!Number.isFinite(genome.callThreshold) || !Number.isFinite(genome.raiseThreshold) ||
      !Number.isFinite(genome.bluffFrequency) ||
      genome.callThreshold < 0 || genome.callThreshold > 1 ||
      genome.raiseThreshold < 0 || genome.raiseThreshold > 1 ||
      genome.bluffFrequency < 0 || genome.bluffFrequency > 1 ||
      genome.callThreshold > genome.raiseThreshold) {
    throw new Error("Heuristic genome values are invalid");
  }
}

export function createHeuristicAgent(genome: HeuristicGenome): Agent {
  validateHeuristicGenome(genome);
  return ({ state, playerIndex, rngState }) => {
    const actions = legalActions(state, playerIndex);
    const strength = handStrength(state, playerIndex);
    const random = mulberry32(rngState);
    const bluff = random() < genome.bluffFrequency;
    const player = state.players[playerIndex];
    const facingBet = state.currentBet > player.streetCommitted;
    const preferred = strength >= genome.raiseThreshold || bluff
      ? actions.find((action) => action.type === "raise") ??
        actions.find((action) => action.type === "call") ??
        actions.find((action) => action.type === "check")
      : strength >= genome.callThreshold
        ? actions.find((action) => action.type === "call") ??
          actions.find((action) => action.type === "check") ??
          actions.find((action) => action.type === "fold")
        : facingBet
          ? actions.find((action) => action.type === "fold")
          : actions.find((action) => action.type === "check");
    return chooseAction(actions, Math.max(0, actions.indexOf(preferred ?? actions[0]!)), rngState);
  };
}

export const checkOrCallAgent: Agent = ({ state, playerIndex, rngState }) => {
  const actions = legalActions(state, playerIndex);
  const preferred = actions.find((action) => action.type === "check") ??
    actions.find((action) => action.type === "call") ??
    actions[0];
  return chooseAction(actions, Math.max(0, actions.indexOf(preferred)), rngState);
};

export const randomAgent: Agent = ({ state, playerIndex, rngState }) => {
  const actions = legalActions(state, playerIndex);
  const random = mulberry32(rngState);
  const index = Math.floor(random() * actions.length);
  return chooseAction(actions, index, rngState);
};

export const conservativeAgent: Agent = ({ state, playerIndex, rngState }) => {
  const actions = legalActions(state, playerIndex);
  const strength = handStrength(state, playerIndex);
  const player = state.players[playerIndex];
  const facingBet = state.currentBet > player.streetCommitted;
  const preferred = facingBet && strength < 0.45
    ? actions.find((action) => action.type === "fold")
    : actions.find((action) => action.type === "check") ??
      actions.find((action) => action.type === "call") ??
      actions[0];
  return chooseAction(actions, Math.max(0, actions.indexOf(preferred ?? actions[0]!)), rngState);
};

export const aggressiveAgent: Agent = ({ state, playerIndex, rngState }) => {
  const actions = legalActions(state, playerIndex);
  const strength = handStrength(state, playerIndex);
  const preferred = strength >= 0.35
    ? actions.find((action) => action.type === "raise") ??
      actions.find((action) => action.type === "call") ??
      actions.find((action) => action.type === "check")
    : actions.find((action) => action.type === "check") ??
      actions.find((action) => action.type === "call") ??
      actions.find((action) => action.type === "fold");
  return chooseAction(actions, Math.max(0, actions.indexOf(preferred ?? actions[0]!)), rngState);
};

export const probabilityAwareAgent: Agent = ({ state, playerIndex, rngState }) => {
  const actions = legalActions(state, playerIndex);
  const strength = handStrength(state, playerIndex);
  const random = mulberry32(rngState);
  const bluff = random() < 0.12;
  const preferred = strength >= 0.62 || bluff
    ? actions.find((action) => action.type === "raise") ??
      actions.find((action) => action.type === "call") ??
      actions.find((action) => action.type === "check")
    : strength >= 0.35
      ? actions.find((action) => action.type === "call") ??
        actions.find((action) => action.type === "check") ??
        actions.find((action) => action.type === "fold")
      : actions.find((action) => action.type === "fold") ??
        actions.find((action) => action.type === "check");
  return chooseAction(actions, Math.max(0, actions.indexOf(preferred ?? actions[0]!)), rngState);
};

export type DecisionTelemetry = Readonly<{
  decisions: number;
  folds: number;
  checks: number;
  calls: number;
  raises: number;
}>;

export function emptyTelemetry(): DecisionTelemetry {
  return { decisions: 0, folds: 0, checks: 0, calls: 0, raises: 0 };
}

export function recordDecision(telemetry: DecisionTelemetry, action: Action): DecisionTelemetry {
  return {
    decisions: telemetry.decisions + 1,
    folds: telemetry.folds + (action.type === "fold" ? 1 : 0),
    checks: telemetry.checks + (action.type === "check" ? 1 : 0),
    calls: telemetry.calls + (action.type === "call" ? 1 : 0),
    raises: telemetry.raises + (action.type === "raise" ? 1 : 0)
  };
}

export { evaluateDecisions, evaluateMirroredMatchup } from "./evaluate.js";
export type { AgentEvaluation, MatchupEvaluation } from "./evaluate.js";
export { benchmarkHeadsUp } from "./benchmark.js";
export type { SimulationBenchmark } from "./benchmark.js";
export { adaptObservationAgent, observeHoldem } from "./observation.js";
export type { HoldemObservation, ObservationAgent } from "./observation.js";
export { createHoldemQPolicy, holdemObservationKey, runHoldemLearningExperiment } from "./holdem-learning.js";
export type { HoldemLearningResult } from "./holdem-learning.js";
