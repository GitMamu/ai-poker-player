import { hashSeed, mulberry32 } from "@ai-poker/poker-engine";

export type KuhnCard = 0 | 1 | 2;
export type KuhnAction = "check" | "bet" | "call" | "fold";

export type KuhnState = Readonly<{
  cards: readonly [KuhnCard, KuhnCard];
  history: string;
  currentPlayer: 0 | 1;
}>;

export type KuhnStrategy = Readonly<{
  check: number;
  bet: number;
  call: number;
  fold: number;
}>;

export type KuhnPolicy = (state: KuhnState, random: () => number) => KuhnAction;

type RegretTable = Map<string, [number, number]>;
type StrategyTable = Map<string, [number, number]>;

const ACTIONS: Readonly<Record<string, readonly KuhnAction[]>> = {
  "": ["check", "bet"],
  c: ["check", "bet"],
  b: ["call", "fold"],
  cb: ["call", "fold"]
};

function availableActions(history: string): readonly KuhnAction[] {
  const actions = ACTIONS[history];
  if (!actions) throw new Error(`Terminal Kuhn history: ${history}`);
  return actions;
}

export function legalKuhnActions(state: KuhnState): readonly KuhnAction[] {
  return availableActions(state.history);
}

export function applyKuhnAction(state: KuhnState, action: KuhnAction): KuhnState {
  if (!availableActions(state.history).includes(action)) throw new Error(`Illegal Kuhn action: ${action}`);
  const nextHistory = state.history + ({ check: "c", bet: "b", call: "c", fold: "f" }[action]);
  return { cards: state.cards, history: nextHistory, currentPlayer: state.currentPlayer === 0 ? 1 : 0 };
}

export function isTerminalKuhnHistory(history: string): boolean {
  return history === "cc" || history === "bc" || history === "bf" || history === "cbc" || history === "cbf";
}

export function kuhnUtility(state: KuhnState): number {
  if (!isTerminalKuhnHistory(state.history)) throw new Error("Utility requested for non-terminal state");
  const [first, second] = state.cards;
  if (state.history === "bf") return 1;
  if (state.history === "cbf") return -1;
  const pot = state.history === "cc" ? 1 : 2;
  return first > second ? pot : -pot;
}

function chooseAction(actions: readonly KuhnAction[], probabilities: readonly number[], random: () => number): KuhnAction {
  const draw = random();
  let cumulative = 0;
  for (let index = 0; index < actions.length; index += 1) {
    cumulative += probabilities[index] ?? 0;
    if (draw < cumulative || index === actions.length - 1) return actions[index]!;
  }
  return actions[actions.length - 1]!;
}

export function createKuhnStrategyPolicy(strategy: Readonly<Record<string, KuhnStrategy>>): KuhnPolicy {
  return (state, random) => {
    const actions = legalKuhnActions(state);
    const node = strategy[`${state.cards[state.currentPlayer]}:${state.history}`];
    if (!node) return actions[0]!;
    return chooseAction(actions, actions.map((action) => node[action]), random);
  };
}

export const cautiousKuhnPolicy: KuhnPolicy = (state) => {
  const actions = legalKuhnActions(state);
  if (state.history === "b" || state.history === "cb") return actions.includes("fold") ? "fold" : actions[0]!;
  return actions.includes("check") ? "check" : actions[0]!;
};

export const alwaysBetKuhnPolicy: KuhnPolicy = (state) => {
  const actions = legalKuhnActions(state);
  return actions.includes("bet") ? "bet" : actions.includes("call") ? "call" : actions[0]!;
};

function regretMatching(regrets: [number, number]): [number, number] {
  const positive = regrets.map((value) => Math.max(0, value)) as [number, number];
  const total = positive[0] + positive[1];
  return total === 0 ? [0.5, 0.5] : [positive[0] / total, positive[1] / total];
}

function getTableEntry(table: RegretTable | StrategyTable, key: string): [number, number] {
  const existing = table.get(key);
  if (existing) return existing;
  const created: [number, number] = [0, 0];
  table.set(key, created);
  return created;
}

function cfr(
  state: KuhnState,
  reach0: number,
  reach1: number,
  regrets: RegretTable,
  strategySum: StrategyTable
): number {
  if (isTerminalKuhnHistory(state.history)) return kuhnUtility(state);
  const actions = availableActions(state.history);
  const key = `${state.cards[state.currentPlayer]}:${state.history}`;
  const regretEntry = getTableEntry(regrets, key);
  const strategy = regretMatching(regretEntry);
  const reach = state.currentPlayer === 0 ? reach0 : reach1;
  const strategyEntry = getTableEntry(strategySum, key);
  strategyEntry[0] += reach * strategy[0];
  strategyEntry[1] += reach * strategy[1];
  const values = actions.map((action, index) => cfr(
    applyKuhnAction(state, action),
    state.currentPlayer === 0 ? reach0 * strategy[index] : reach0,
    state.currentPlayer === 1 ? reach1 * strategy[index] : reach1,
    regrets,
    strategySum
  ));
  const nodeValue = strategy[0] * values[0] + strategy[1] * values[1];
  for (let index = 0; index < 2; index += 1) {
    const regret = state.currentPlayer === 0
      ? values[index] - nodeValue
      : nodeValue - values[index];
    regretEntry[index] += regret * (state.currentPlayer === 0 ? reach1 : reach0);
  }
  return nodeValue;
}

export type KuhnTrainingResult = Readonly<{
  seed: number;
  iterations: number;
  strategy: Readonly<Record<string, KuhnStrategy>>;
  averageUtility: number;
}>;

export type KuhnEvaluationResult = Readonly<{
  seed: number;
  hands: number;
  utility: number;
  wins: number;
  losses: number;
  ties: number;
}>;

export type KuhnQLearningOptions = Readonly<{
  alpha?: number;
  gamma?: number;
  epsilon?: number;
}>;

export type KuhnQLearningResult = Readonly<{
  seed: number;
  episodes: number;
  alpha: number;
  gamma: number;
  epsilon: number;
  qValues: Readonly<Record<string, Readonly<Record<KuhnAction, number>>>>;
}>;

function dealKuhn(random: () => number): [KuhnCard, KuhnCard] {
  const available: KuhnCard[] = [0, 1, 2];
  const first = available.splice(Math.floor(random() * available.length), 1)[0]!;
  return [first, available[0]!];
}

function qKey(state: KuhnState): string {
  return `${state.cards[state.currentPlayer]}:${state.history}`;
}

function qEntry(table: Map<string, Record<KuhnAction, number>>, state: KuhnState): Record<KuhnAction, number> {
  const key = qKey(state);
  const existing = table.get(key);
  if (existing) return existing;
  const created = { check: 0, bet: 0, call: 0, fold: 0 };
  table.set(key, created);
  return created;
}

function bestQValue(state: KuhnState, table: Map<string, Record<KuhnAction, number>>): number {
  const values = qEntry(table, state);
  return Math.max(...legalKuhnActions(state).map((action) => values[action]));
}

export function createKuhnQPolicy(
  qValues: Readonly<Record<string, Readonly<Record<KuhnAction, number>>>>
): KuhnPolicy {
  return (state, random) => {
    const actions = legalKuhnActions(state);
    const values = qValues[qKey(state)];
    if (!values) return actions[0]!;
    const best = Math.max(...actions.map((action) => values[action]));
    const choices = actions.filter((action) => values[action] === best);
    return choices[Math.floor(random() * choices.length)]!;
  };
}

export function trainKuhnQLearning(
  episodes: number,
  seed: number,
  options: KuhnQLearningOptions = {}
): KuhnQLearningResult {
  if (!Number.isInteger(episodes) || episodes < 1) throw new Error("episodes must be a positive integer");
  const alpha = options.alpha ?? 0.1;
  const gamma = options.gamma ?? 1;
  const epsilon = options.epsilon ?? 0.1;
  if (!Number.isFinite(alpha) || !Number.isFinite(gamma) || !Number.isFinite(epsilon) ||
      alpha <= 0 || alpha > 1 || gamma < 0 || gamma > 1 || epsilon < 0 || epsilon > 1) {
    throw new Error("alpha, gamma, and epsilon are out of range");
  }
  const table = new Map<string, Record<KuhnAction, number>>();
  for (let episode = 0; episode < episodes; episode += 1) {
    const random = mulberry32(hashSeed(seed, `kuhn-q:${episode}`));
    let state: KuhnState = { cards: dealKuhn(random), history: "", currentPlayer: 0 };
    while (true) {
      const values = qEntry(table, state);
      const actions = legalKuhnActions(state);
      const action = random() < epsilon
        ? actions[Math.floor(random() * actions.length)]!
        : actions.reduce((best, candidate) => values[candidate] > values[best] ? candidate : best, actions[0]!);
      const next = applyKuhnAction(state, action);
      if (isTerminalKuhnHistory(next.history)) {
        const reward = kuhnUtility(next);
        values[action] += alpha * (reward - values[action]);
        break;
      }
      const opponentAction = cautiousKuhnPolicy(next, random);
      const afterOpponent = applyKuhnAction(next, opponentAction);
      if (isTerminalKuhnHistory(afterOpponent.history)) {
        const reward = kuhnUtility(afterOpponent);
        values[action] += alpha * (reward - values[action]);
        break;
      }
      values[action] += alpha * (gamma * bestQValue(afterOpponent, table) - values[action]);
      state = afterOpponent;
    }
  }
  const qValues: Record<string, Readonly<Record<KuhnAction, number>>> = {};
  for (const [key, values] of table) qValues[key] = { ...values };
  return { seed, episodes, alpha, gamma, epsilon, qValues };
}

export type KuhnExploitabilityReport = Readonly<{
  value: number;
  bestResponseValuePlayer0: number;
  bestResponseValuePlayer1: number;
  exploitability: number;
}>;

const KUHN_DEALS: readonly [KuhnCard, KuhnCard][] = [
  [0, 1], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1]
];

function strategyProbability(
  strategy: Readonly<Record<string, KuhnStrategy>>,
  state: KuhnState,
  action: KuhnAction
): number {
  const node = strategy[`${state.cards[state.currentPlayer]}:${state.history}`];
  if (!node) return 1 / legalKuhnActions(state).length;
  return node[action];
}

function exactProfileValue(
  first: (state: KuhnState, action: KuhnAction) => number,
  second: (state: KuhnState, action: KuhnAction) => number
): number {
  let total = 0;
  for (const cards of KUHN_DEALS) {
    const visit = (state: KuhnState): number => {
      if (isTerminalKuhnHistory(state.history)) return kuhnUtility(state);
      const probabilities = state.currentPlayer === 0 ? first : second;
      return legalKuhnActions(state).reduce(
        (value, action) => value + probabilities(state, action) * visit(applyKuhnAction(state, action)),
        0
      );
    };
    total += visit({ cards, history: "", currentPlayer: 0 });
  }
  return total / KUHN_DEALS.length;
}

function bestResponseValue(
  opponent: Readonly<Record<string, KuhnStrategy>>,
  player: 0 | 1
): number {
  const histories = player === 0 ? ["", "cb"] : ["c", "b"];
  const infosets = histories.flatMap((history) => [0, 1, 2].map((card) => `${card}:${history}`));
  const choices = infosets.map((key) => {
    const history = key.split(":")[1]!;
    return availableActions(history).map((action) => [key, action] as const);
  });
  let best = player === 0 ? -Infinity : Infinity;
  for (let mask = 0; mask < 2 ** infosets.length; mask += 1) {
    const response = new Map<string, KuhnAction>();
    infosets.forEach((key, index) => response.set(key, choices[index]![((mask >> index) & 1)]![1]));
    const responseProbability = (state: KuhnState, action: KuhnAction) =>
      response.get(`${state.cards[state.currentPlayer]}:${state.history}`) === action ? 1 : 0;
    const opponentProbability = (state: KuhnState, action: KuhnAction) =>
      strategyProbability(opponent, state, action);
    const value = player === 0
      ? exactProfileValue(responseProbability, opponentProbability)
      : exactProfileValue(opponentProbability, responseProbability);
    if (player === 0) best = Math.max(best, value);
    else best = Math.min(best, value);
  }
  return player === 0 ? best : -best;
}

export function evaluateKuhnExploitability(
  strategy: Readonly<Record<string, KuhnStrategy>>
): KuhnExploitabilityReport {
  const value = exactProfileValue(
    (state, action) => strategyProbability(strategy, state, action),
    (state, action) => strategyProbability(strategy, state, action)
  );
  const bestResponseValuePlayer0 = bestResponseValue(strategy, 0);
  const bestResponseValuePlayer1 = bestResponseValue(strategy, 1);
  return {
    value,
    bestResponseValuePlayer0,
    bestResponseValuePlayer1,
    exploitability: (bestResponseValuePlayer0 - value) + (bestResponseValuePlayer1 + value)
  };
}

export function evaluateKuhnPolicy(
  firstPlayer: KuhnPolicy,
  secondPlayer: KuhnPolicy,
  hands: number,
  seed: number
): KuhnEvaluationResult {
  if (!Number.isInteger(hands) || hands < 1) throw new Error("hands must be a positive integer");
  let utilityTotal = 0;
  let wins = 0;
  let losses = 0;
  let ties = 0;
  for (let hand = 0; hand < hands; hand += 1) {
    const random = mulberry32(hashSeed(seed, `kuhn-eval:${hand}`));
    const cards: [KuhnCard, KuhnCard] = [0, 1];
    const available: KuhnCard[] = [0, 1, 2];
    cards[0] = available.splice(Math.floor(random() * available.length), 1)[0]!;
    cards[1] = available[0]!;
    let state: KuhnState = { cards, history: "", currentPlayer: 0 };
    while (!isTerminalKuhnHistory(state.history)) {
      const policy = state.currentPlayer === 0 ? firstPlayer : secondPlayer;
      state = applyKuhnAction(state, policy(state, random));
    }
    const utility = kuhnUtility(state);
    utilityTotal += utility;
    if (utility > 0) wins += 1;
    else if (utility < 0) losses += 1;
    else ties += 1;
  }
  return { seed, hands, utility: utilityTotal / hands, wins, losses, ties };
}

export function trainKuhnCfr(iterations: number, seed: number): KuhnTrainingResult {
  if (!Number.isInteger(iterations) || iterations < 1) throw new Error("iterations must be a positive integer");
  const regrets: RegretTable = new Map();
  const strategySum: StrategyTable = new Map();
  let utilityTotal = 0;
  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const random = mulberry32(hashSeed(seed, `kuhn:${iteration}`));
    const deals: Array<[KuhnCard, KuhnCard]> = [[0, 1], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1]];
    for (let index = deals.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(random() * (index + 1));
      [deals[index], deals[swap]] = [deals[swap], deals[index]];
    }
    for (const cards of deals) {
      utilityTotal += cfr({ cards, history: "", currentPlayer: 0 }, 1, 1, regrets, strategySum);
    }
  }
  const strategy: Record<string, KuhnStrategy> = {};
  for (const [key, values] of strategySum) {
    const total = values[0] + values[1];
    const probabilities = total === 0 ? [0.5, 0.5] : [values[0] / total, values[1] / total];
    const history = key.split(":")[1]!;
    strategy[key] = history.length === 0 || history.endsWith("c")
      ? { check: probabilities[0], bet: probabilities[1], call: 0, fold: 0 }
      : { check: 0, bet: 0, call: probabilities[0], fold: probabilities[1] };
  }
  return { seed, iterations, strategy, averageUtility: utilityTotal / (iterations * 6) };
}
