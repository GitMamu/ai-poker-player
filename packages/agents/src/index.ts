import { legalActions, mulberry32, type Action, type GameState } from "@ai-poker/poker-engine";
import { chooseAction } from "./choose.js";

export type AgentInput = Readonly<{
  state: GameState;
  playerIndex: number;
  rngState: number;
}>;

/**
 * Which branch of its rules a bot took. The names describe what the bot's own numbers said, in order of
 * priority: a strong hand always raises, even when the bluff draw also came up.
 */
export type BotRule =
  | "check-call"      // Caller: always checks, or calls when it cannot check
  | "random"          // Random: any legal move
  | "strong"          // hand strength reached the raise threshold
  | "bluff"           // weaker than that, but the bluff draw came up
  | "medium"          // reached the call threshold
  | "weak"            // below every threshold
  | "weak-facing-bet" // Careful: weak cards and a bet to answer
  | "default"         // Careful: nothing to run from, so it checks or calls
  | "equity-raise"    // Thinker: its simulated chance to win reached its raise line
  | "equity-call"     // Thinker: facing a bet, its chance beat what the pot odds asked for
  | "equity-fold"     // Thinker: facing a bet, its chance fell short of what a call needed
  | "equity-bluff"    // Thinker: nothing to call, weaker than its raise line, but the bluff draw came up
  | "equity-check"    // Thinker: nothing to call and not strong enough to bet
  | "network";        // Neural net: played the legal move its trained policy rated highest

/**
 * Why a bot chose its move, recorded at the moment it decided. Plain JSON-safe numbers and words, and
 * only figures the bot really used: an explanation may quote these and nothing else. A bot that does
 * not look at its cards leaves `strength` out.
 */
export type BotReason = Readonly<{
  rule: BotRule;
  /** The move the rule asked for first. It differs from the chosen action when that move was not legal. */
  wanted: Action["type"];
  /** How the bot scored its two hole cards, from 0 to 1. This is its own rough measure, not the chance to win. */
  strength?: number;
  /** A bet was waiting to be answered: calling would have cost chips. */
  facingBet: boolean;
  callThreshold?: number;
  raiseThreshold?: number;
  bluffFrequency?: number;
  /** The random draw from 0 to 1 that decided the bluff: a bluff happens when it is below `bluffFrequency`. */
  bluffRoll?: number;
  /** How many legal moves the Random bot picked from. */
  options?: number;
  /**
   * Thinker (strategy search): its share of the pot over `iterations` simulated run-outs of its own cards
   * and the board against `opponents` random hands, from 0 to 1. Unlike `strength`, it sees the board.
   */
  equity?: number;
  /** The share of the pot a call had to win to break even: to call / (pot + to call). */
  potOdds?: number;
  iterations?: number;
  opponents?: number;
  /**
   * Neural net: how its trained policy split its preference over the legal moves, from 0 to 1 (a softmax of its
   * scores over the moves it was allowed). It plays the highest. A move that was not allowed is left out.
   */
  foldShare?: number;
  callShare?: number;
  raiseShare?: number;
}>;

export type AgentOutput = Readonly<{
  action: Action;
  rngState: number;
  /** Why this move. Optional: learned and test agents may leave it out. */
  reason?: BotReason;
}>;

export type Agent = (input: AgentInput) => AgentOutput;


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
    const bluffRoll = random();
    const bluff = bluffRoll < genome.bluffFrequency;
    const player = state.players[playerIndex];
    const facingBet = state.currentBet > player.streetCommitted;
    const rule: BotRule = strength >= genome.raiseThreshold ? "strong" : bluff ? "bluff"
      : strength >= genome.callThreshold ? "medium" : "weak";
    const reason: BotReason = {
      rule,
      wanted: rule === "strong" || rule === "bluff" ? "raise" : rule === "medium" ? "call" : facingBet ? "fold" : "check",
      strength, facingBet,
      callThreshold: genome.callThreshold, raiseThreshold: genome.raiseThreshold,
      bluffFrequency: genome.bluffFrequency, bluffRoll
    };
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
    return chooseAction(actions, Math.max(0, actions.indexOf(preferred ?? actions[0]!)), rngState, reason);
  };
}

export const checkOrCallAgent: Agent = ({ state, playerIndex, rngState }) => {
  const actions = legalActions(state, playerIndex);
  const preferred = actions.find((action) => action.type === "check") ??
    actions.find((action) => action.type === "call") ??
    actions[0];
  const facingBet = state.currentBet > state.players[playerIndex].streetCommitted;
  return chooseAction(actions, Math.max(0, actions.indexOf(preferred)), rngState,
    { rule: "check-call", wanted: "check", facingBet });
};

export const randomAgent: Agent = ({ state, playerIndex, rngState }) => {
  const actions = legalActions(state, playerIndex);
  const random = mulberry32(rngState);
  const index = Math.floor(random() * actions.length);
  const facingBet = state.currentBet > state.players[playerIndex].streetCommitted;
  return chooseAction(actions, index, rngState,
    { rule: "random", wanted: actions[index]?.type ?? "check", facingBet, options: actions.length });
};

export const conservativeAgent: Agent = ({ state, playerIndex, rngState }) => {
  const actions = legalActions(state, playerIndex);
  const strength = handStrength(state, playerIndex);
  const player = state.players[playerIndex];
  const facingBet = state.currentBet > player.streetCommitted;
  const fold = facingBet && strength < 0.45;
  const preferred = fold
    ? actions.find((action) => action.type === "fold")
    : actions.find((action) => action.type === "check") ??
      actions.find((action) => action.type === "call") ??
      actions[0];
  return chooseAction(actions, Math.max(0, actions.indexOf(preferred ?? actions[0]!)), rngState, {
    rule: fold ? "weak-facing-bet" : "default", wanted: fold ? "fold" : facingBet ? "call" : "check",
    strength, facingBet, callThreshold: 0.45
  });
};

export const aggressiveAgent: Agent = ({ state, playerIndex, rngState }) => {
  const actions = legalActions(state, playerIndex);
  const strength = handStrength(state, playerIndex);
  const facingBet = state.currentBet > state.players[playerIndex].streetCommitted;
  const raises = strength >= 0.35;
  const preferred = raises
    ? actions.find((action) => action.type === "raise") ??
      actions.find((action) => action.type === "call") ??
      actions.find((action) => action.type === "check")
    : actions.find((action) => action.type === "check") ??
      actions.find((action) => action.type === "call") ??
      actions.find((action) => action.type === "fold");
  return chooseAction(actions, Math.max(0, actions.indexOf(preferred ?? actions[0]!)), rngState, {
    rule: raises ? "strong" : "weak", wanted: raises ? "raise" : facingBet ? "call" : "check",
    strength, facingBet, raiseThreshold: 0.35
  });
};

export const probabilityAwareAgent: Agent = ({ state, playerIndex, rngState }) => {
  const actions = legalActions(state, playerIndex);
  const strength = handStrength(state, playerIndex);
  const random = mulberry32(rngState);
  const bluffRoll = random();
  const bluff = bluffRoll < 0.12;
  const facingBet = state.currentBet > state.players[playerIndex].streetCommitted;
  const rule: BotRule = strength >= 0.62 ? "strong" : bluff ? "bluff" : strength >= 0.35 ? "medium" : "weak";
  const reason: BotReason = {
    rule, wanted: rule === "strong" || rule === "bluff" ? "raise" : rule === "medium" ? "call" : "fold",
    strength, facingBet, callThreshold: 0.35, raiseThreshold: 0.62, bluffFrequency: 0.12, bluffRoll
  };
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
  return chooseAction(actions, Math.max(0, actions.indexOf(preferred ?? actions[0]!)), rngState, reason);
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
export { createSearchAgent, defaultSearchSettings, searchAgent, simulateEquity } from "./search.js";
export type { SearchSettings } from "./search.js";
export { fastHandScore } from "./fastHand.js";
export type { AgentEvaluation, MatchupEvaluation } from "./evaluate.js";
export { benchmarkHeadsUp } from "./benchmark.js";
export { compareOnTable, evaluateTable, simulateTableHand } from "./table.js";
export type { TableComparison, TableEvaluation, TableHand } from "./table.js";
export type { SimulationBenchmark } from "./benchmark.js";
export { adaptObservationAgent, observeHoldem } from "./observation.js";
export type { HoldemObservation, ObservationAgent } from "./observation.js";
export { createHoldemQPolicy, holdemObservationKey, runHoldemLearningExperiment } from "./holdem-learning.js";
export type { HoldemLearningResult } from "./holdem-learning.js";
export {
  ACTION_SPACE,
  actionForIndex,
  cardIndex,
  encodeObservation,
  hasDecision,
  legalActionMask,
  MAX_SEATS,
  OBSERVATION_LAYOUT,
  OBSERVATION_SIZE,
  OBSERVATION_VERSION,
  SEAT_FEATURES
} from "./observationSpec.js";
export type { ActionIndex } from "./observationSpec.js";
export { createNetworkAgent, loadNetwork, networkScores } from "./network.js";
export type { Network, NetworkFile } from "./network.js";
