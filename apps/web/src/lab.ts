import { defaultHeuristicGenome, evaluateMirroredMatchup, validateHeuristicGenome, type MatchupEvaluation } from "@ai-poker/agents";
import { runEvolution, type EvolutionResult, type EvolvedGenome } from "@ai-poker/evolution";
import { hashSeed } from "@ai-poker/poker-engine";
import {
  cautiousKuhnPolicy,
  createKuhnQPolicy,
  createKuhnStrategyPolicy,
  evaluateKuhnExploitability,
  evaluateKuhnPolicy,
  trainKuhnCfr,
  trainKuhnQLearning,
  type KuhnEvaluationResult,
  type KuhnExploitabilityReport,
  type KuhnStrategy
} from "@ai-poker/rl";
import { BUILT_IN_BOTS, resolveBot, type BotRef } from "./bots.js";

/**
 * Pure, deterministic experiment runners used by the browser lab tabs.
 * Every request carries an explicit seed; the same request always returns the same result.
 * These functions run inside a Web Worker so long runs never freeze the page.
 */

export const LAB_LIMITS = {
  matchupDeals: { min: 10, max: 20_000 },
  gauntletDeals: { min: 10, max: 2_000 },
  kuhnIterations: { min: 10, max: 50_000 },
  kuhnEvaluationHands: { min: 100, max: 100_000 },
  evolveGenerations: { min: 1, max: 8 },
  evolveEliteCount: { min: 1, max: 3 },
  evolveChildrenPerParent: { min: 1, max: 3 },
  evolveDealsPerMatchup: { min: 10, max: 500 },
  evolveMutationRate: { min: 0.01, max: 0.3 }
} as const;

export type MatchupRequest = Readonly<{ kind: "matchup"; botA: BotRef; botB: BotRef; deals: number; seed: number }>;
/** One bot against every built-in bot, on mirrored deals: how good is it? */
export type GauntletRequest = Readonly<{ kind: "gauntlet"; bot: BotRef; deals: number; seed: number }>;
export type KuhnRequest = Readonly<{ kind: "kuhn"; iterations: number; evaluationHands: number; seed: number }>;
export type EvolveRequest = Readonly<{
  kind: "evolve";
  generations: number;
  eliteCount: number;
  childrenPerParent: number;
  dealsPerMatchup: number;
  mutationRate: number;
  seed: number;
}>;
export type LabRequest = MatchupRequest | GauntletRequest | KuhnRequest | EvolveRequest;

export type MatchupLabResult = Readonly<{
  kind: "matchup";
  request: MatchupRequest;
  labelA: string;
  labelB: string;
  evaluation: MatchupEvaluation;
}>;

export type GauntletRow = Readonly<{ opponentId: string; evaluation: MatchupEvaluation }>;

export type GauntletLabResult = Readonly<{
  kind: "gauntlet";
  request: GauntletRequest;
  /** One row per built-in bot, in the order of BUILT_IN_BOTS. `evaluation` is from the tested bot's side. */
  rows: readonly GauntletRow[];
}>;

export type KuhnCheckpoint = Readonly<{ iterations: number; exploitability: number }>;

export type KuhnLabResult = Readonly<{
  kind: "kuhn";
  request: KuhnRequest;
  evaluationSeed: number;
  checkpoints: readonly KuhnCheckpoint[];
  cfrStrategy: Readonly<Record<string, KuhnStrategy>>;
  cfrExploitability: KuhnExploitabilityReport;
  vsCautious: Readonly<{
    cfr: KuhnEvaluationResult;
    qLearning: KuhnEvaluationResult;
    untrained: KuhnEvaluationResult;
  }>;
}>;

export type EvolveLabResult = Readonly<{
  kind: "evolve";
  request: EvolveRequest;
  evolution: EvolutionResult;
  champion: EvolvedGenome;
}>;

export type LabResult = MatchupLabResult | GauntletLabResult | KuhnLabResult | EvolveLabResult;
export type LabResponse = Readonly<{ ok: true; result: LabResult }> | Readonly<{ ok: false; error: string }>;

/** Known value of Kuhn poker for the first player under equilibrium play. */
export const KUHN_GAME_VALUE = -1 / 18;

export const EVOLUTION_SEED_POPULATION: readonly EvolvedGenome[] = [
  { id: "seed-balanced", generation: 0, parentId: null, genome: defaultHeuristicGenome },
  { id: "seed-bluffer", generation: 0, parentId: null, genome: { ...defaultHeuristicGenome, bluffFrequency: 0.25 } },
  { id: "seed-tight", generation: 0, parentId: null, genome: { ...defaultHeuristicGenome, callThreshold: 0.5, raiseThreshold: 0.72 } }
];

const KUHN_CHECKPOINTS = [10, 30, 100, 300, 1_000, 3_000, 10_000, 30_000];

function requireInteger(name: string, value: number, limits: Readonly<{ min: number; max: number }>): void {
  if (!Number.isInteger(value) || value < limits.min || value > limits.max) {
    throw new Error(`${name} must be a whole number from ${limits.min.toLocaleString()} to ${limits.max.toLocaleString()}`);
  }
}

function requireSeed(seed: number): void {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffff_ffff) {
    throw new Error("seed must be a whole number from 0 to 4,294,967,295");
  }
}

export function runMatchupLab(request: MatchupRequest): MatchupLabResult {
  requireInteger("deals", request.deals, LAB_LIMITS.matchupDeals);
  requireSeed(request.seed);
  const botA = resolveBot(request.botA);
  const botB = resolveBot(request.botB);
  return {
    kind: "matchup",
    request,
    labelA: botA.label,
    labelB: botB.label,
    evaluation: evaluateMirroredMatchup(botA.agent, botB.agent, request.seed, request.deals)
  };
}

export function runGauntletLab(request: GauntletRequest): GauntletLabResult {
  requireInteger("deals", request.deals, LAB_LIMITS.gauntletDeals);
  requireSeed(request.seed);
  // The test is for a bot defined by a genome (one you built), not for a built-in bot, which a name alone would select.
  if (!request.bot.genome) throw new Error("The test needs the genome of the bot to test");
  validateHeuristicGenome(request.bot.genome);
  const bot = resolveBot(request.bot);
  const rows = BUILT_IN_BOTS
    .map((opponent) => ({ opponentId: opponent.id, evaluation: evaluateMirroredMatchup(bot.agent, opponent.agent, request.seed, request.deals) }));
  return { kind: "gauntlet", request, rows };
}

export function runKuhnLab(request: KuhnRequest): KuhnLabResult {
  requireInteger("iterations", request.iterations, LAB_LIMITS.kuhnIterations);
  requireInteger("evaluation hands", request.evaluationHands, LAB_LIMITS.kuhnEvaluationHands);
  requireSeed(request.seed);
  // Training and evaluation use separate seeds, matching `npm run rl:compare`.
  const evaluationSeed = hashSeed(request.seed, "kuhn-evaluation");
  const sizes = [...KUHN_CHECKPOINTS.filter((size) => size < request.iterations), request.iterations];
  const checkpoints = sizes.map((iterations) => ({
    iterations,
    exploitability: evaluateKuhnExploitability(trainKuhnCfr(iterations, request.seed).strategy).exploitability
  }));
  const cfr = trainKuhnCfr(request.iterations, request.seed);
  const qLearning = trainKuhnQLearning(request.iterations, request.seed);
  const hands = request.evaluationHands;
  return {
    kind: "kuhn",
    request,
    evaluationSeed,
    checkpoints,
    cfrStrategy: cfr.strategy,
    cfrExploitability: evaluateKuhnExploitability(cfr.strategy),
    vsCautious: {
      cfr: evaluateKuhnPolicy(createKuhnStrategyPolicy(cfr.strategy), cautiousKuhnPolicy, hands, evaluationSeed),
      qLearning: evaluateKuhnPolicy(createKuhnQPolicy(qLearning.qValues), cautiousKuhnPolicy, hands, evaluationSeed),
      untrained: evaluateKuhnPolicy(createKuhnQPolicy({}), cautiousKuhnPolicy, hands, evaluationSeed)
    }
  };
}

export function runEvolveLab(request: EvolveRequest): EvolveLabResult {
  requireInteger("generations", request.generations, LAB_LIMITS.evolveGenerations);
  requireInteger("survivors per generation", request.eliteCount, LAB_LIMITS.evolveEliteCount);
  requireInteger("children per survivor", request.childrenPerParent, LAB_LIMITS.evolveChildrenPerParent);
  requireInteger("deals per matchup", request.dealsPerMatchup, LAB_LIMITS.evolveDealsPerMatchup);
  const { min, max } = LAB_LIMITS.evolveMutationRate;
  if (!Number.isFinite(request.mutationRate) || request.mutationRate < min || request.mutationRate > max) {
    throw new Error(`mutation rate must be from ${min} to ${max}`);
  }
  requireSeed(request.seed);
  const evolution = runEvolution(EVOLUTION_SEED_POPULATION, {
    generations: request.generations,
    eliteCount: request.eliteCount,
    childrenPerParent: request.childrenPerParent,
    dealsPerMatchup: request.dealsPerMatchup,
    mutationRate: request.mutationRate,
    seed: request.seed
  });
  return { kind: "evolve", request, evolution, champion: pickChampion(evolution) };
}

/** The champion is the final-population bot with the most net chips on the held-out deals. */
export function pickChampion(evolution: EvolutionResult): EvolvedGenome {
  const last = evolution.steps.at(-1);
  if (!last) throw new Error("Evolution produced no generations");
  const byId = new Map(evolution.finalPopulation.map((genome) => [genome.id, genome]));
  const best = [...last.heldOutTournament.standings]
    .sort((a, b) => b.netChips - a.netChips || a.name.localeCompare(b.name))
    .map((standing) => byId.get(standing.name))
    .find((genome): genome is EvolvedGenome => genome !== undefined);
  if (!best) throw new Error("Evolution produced no champion");
  return best;
}

export function runLab(request: LabRequest): LabResult {
  switch (request.kind) {
    case "matchup": return runMatchupLab(request);
    case "gauntlet": return runGauntletLab(request);
    case "kuhn": return runKuhnLab(request);
    case "evolve": return runEvolveLab(request);
  }
}
