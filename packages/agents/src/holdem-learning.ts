import { mulberry32, type Action } from "@ai-poker/poker-engine";
import { checkOrCallAgent } from "./index.js";
import { evaluateMirroredMatchup, type MatchupEvaluation } from "./evaluate.js";
import { adaptObservationAgent, type HoldemObservation, type ObservationAgent } from "./observation.js";
import { simulateHand } from "./simulate.js";

type ActionType = Action["type"];
type QTable = Record<string, Partial<Record<ActionType, number>>>;

export type HoldemLearningResult = Readonly<{
  trainingSeed: number;
  trainingHands: number;
  evaluationSeed: number;
  evaluationDeals: number;
  opponent: "check-or-call";
  alpha: number;
  gamma: number;
  epsilon: number;
  trainingNetChips: number;
  statesLearned: number;
  qValues: Readonly<QTable>;
  evaluation: MatchupEvaluation;
  untrainedEvaluation: MatchupEvaluation;
}>;

// This deliberately coarse abstraction is a teaching example, not poker equity.
export function holdemObservationKey(observation: HoldemObservation): string {
  const [first, second] = observation.holeCards;
  if (!first || !second) throw new Error("Hold'em observation requires two hole cards");
  const high = Math.max(first.rank, second.rank);
  const hand = first.rank === second.rank ? "pair" : high >= 11 ? "high" : "low";
  const facingBet = observation.currentBet > observation.players[observation.playerIndex]!.streetCommitted;
  const actions = observation.legalActions.map(({ type }) => type).join(",");
  return `${observation.street}|${hand}|${first.suit === second.suit ? "suited" : "offsuit"}|${observation.playerIndex === observation.button ? "button" : "other"}|${facingBet ? "facing" : "free"}|${actions}`;
}

function greedyAction(actions: readonly Action[], values: Partial<Record<ActionType, number>>): Action {
  if (actions.length === 0) throw new Error("Cannot choose an action from an empty legal-action mask");
  const preferred = actions.find(({ type }) => type === "check" || type === "call") ?? actions[0]!;
  return actions.reduce((best, action) =>
    (values[action.type] ?? 0) > (values[best.type] ?? 0) ? action : best, preferred);
}

export function createHoldemQPolicy(qValues: Readonly<QTable>): ObservationAgent {
  return ({ observation, rngState }) => ({
    action: greedyAction(observation.legalActions, qValues[holdemObservationKey(observation)] ?? {}),
    rngState
  });
}

function validateRanges(trainingSeed: number, trainingHands: number, evaluationSeed: number, evaluationDeals: number): void {
  const period = 2 ** 32;
  for (const [seed, count, minimum] of [[trainingSeed, trainingHands, 1], [evaluationSeed, evaluationDeals, 2]]) {
    if (!Number.isSafeInteger(seed) || seed < 0 || !Number.isSafeInteger(count) || count < minimum ||
      seed >= period || count > period - seed) {
      throw new Error("Training and evaluation require non-wrapping 32-bit seed ranges and valid hand counts");
    }
  }
  if (trainingSeed < evaluationSeed + evaluationDeals && evaluationSeed < trainingSeed + trainingHands) {
    throw new Error("Training and evaluation seed ranges must not overlap");
  }
}

export function runHoldemLearningExperiment(options: Readonly<{
  trainingSeed: number;
  trainingHands: number;
  evaluationSeed: number;
  evaluationDeals: number;
}>): HoldemLearningResult {
  const { trainingSeed, trainingHands, evaluationSeed, evaluationDeals } = options;
  validateRanges(trainingSeed, trainingHands, evaluationSeed, evaluationDeals);
  const alpha = 0.1;
  const gamma = 1;
  const epsilon = 0.1;
  const qValues: QTable = {};
  let trainingNetChips = 0;
  for (let hand = 0; hand < trainingHands; hand += 1) {
    const transitions: { key: string; action: ActionType; legalActions: readonly Action[] }[] = [];
    const learner = adaptObservationAgent(({ observation, rngState }) => {
      const key = holdemObservationKey(observation);
      const random = mulberry32(rngState);
      const action = random() < epsilon
        ? observation.legalActions[Math.floor(random() * observation.legalActions.length)]!
        : greedyAction(observation.legalActions, qValues[key] ?? {});
      transitions.push({ key, action: action.type, legalActions: observation.legalActions });
      return { action, rngState: Math.floor(random() * 2 ** 32) };
    });
    const playerIndex = hand % 2;
    const result = simulateHand(
      playerIndex === 0 ? [learner, checkOrCallAgent] : [checkOrCallAgent, learner],
      trainingSeed + hand
    );
    const reward = result.finalStacks[playerIndex]! - 200;
    trainingNetChips += reward;
    for (let index = transitions.length - 1; index >= 0; index -= 1) {
      const transition = transitions[index]!;
      const next = transitions[index + 1];
      const target = next
        ? gamma * Math.max(...next.legalActions.map(({ type }) => qValues[next.key]?.[type] ?? 0))
        : reward;
      const row = qValues[transition.key] ??= {};
      const old = row[transition.action] ?? 0;
      row[transition.action] = old + alpha * (target - old);
    }
  }
  const evaluation = evaluateMirroredMatchup(
    adaptObservationAgent(createHoldemQPolicy(qValues)),
    checkOrCallAgent,
    evaluationSeed,
    evaluationDeals
  );
  const untrainedEvaluation = evaluateMirroredMatchup(
    adaptObservationAgent(createHoldemQPolicy({})),
    checkOrCallAgent,
    evaluationSeed,
    evaluationDeals
  );
  return {
    trainingSeed, trainingHands, evaluationSeed, evaluationDeals, opponent: "check-or-call",
    alpha, gamma, epsilon, trainingNetChips, statesLearned: Object.keys(qValues).length, qValues,
    evaluation, untrainedEvaluation
  };
}
