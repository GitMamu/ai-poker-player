import { defaultHeuristicGenome, evaluateMirroredMatchup, validateHeuristicGenome, type MatchupEvaluation } from "@ai-poker/agents";
import { runEvolution, type EvolutionResult, type EvolutionStep, type EvolvedGenome } from "@ai-poker/evolution";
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
import { CHART_SPOTS, strategyChart, type ChartSpot, type StrategyChart } from "./chart.js";
import { critiqueBot, type CritiqueReport } from "./critique.js";
import { measureExploitability, type ExploitReport } from "./exploit.js";
import { measureLeader, type GenerationPoint } from "./evolveTrend.js";

/**
 * Pure, deterministic experiment runners used by the browser lab tabs.
 * Every request carries an explicit seed; the same request always returns the same result.
 * These functions run inside a Web Worker so long runs never freeze the page.
 */

export const LAB_LIMITS = {
  matchupDeals: { min: 10, max: 20_000 },
  gauntletDeals: { min: 10, max: 2_000 },
  arenaBots: { min: 2, max: 12 },
  arenaDeals: { min: 10, max: 1_000 },
  kuhnIterations: { min: 10, max: 50_000 },
  kuhnEvaluationHands: { min: 100, max: 100_000 },
  evolveGenerations: { min: 1, max: 8 },
  evolveEliteCount: { min: 1, max: 3 },
  evolveChildrenPerParent: { min: 1, max: 3 },
  evolveDealsPerMatchup: { min: 10, max: 500 },
  evolveMutationRate: { min: 0.01, max: 0.3 },
  chartSamples: { min: 1, max: 50 },
  exploitDeals: { min: 20, max: 2_000 },
  critiqueDeals: { min: 10, max: 1_000 }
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
/** Every bot against every other, on the same deals: who is best? */
export type ArenaRequest = Readonly<{ kind: "arena"; bots: readonly BotRef[]; deals: number; seed: number }>;
/** What one bot does before the flop with each kind of starting hand (see chart.ts). */
export type ChartRequest = Readonly<{ kind: "chart"; bot: BotRef; spot: ChartSpot; samples: number; seed: number }>;
/** How easily one bot can be beaten by a panel of exploiters (see exploit.ts). */
export type ExploitRequest = Readonly<{ kind: "exploit"; bot: BotRef; deals: number; seed: number }>;
/** One bot's own decisions, judged with the coach's rules (see critique.ts). */
export type CritiqueRequest = Readonly<{ kind: "critique"; bot: BotRef; opponent: BotRef; deals: number; seed: number }>;
export type LabRequest = MatchupRequest | GauntletRequest | ArenaRequest | KuhnRequest | EvolveRequest | ChartRequest | ExploitRequest | CritiqueRequest;

/**
 * The most games one arena may play: pairs of bots times deals per pair. The arena runs in a background
 * worker, so this is about how long you wait, not about freezing the page. It plays about 10,000 games a
 * second on a laptop, so 30,000 is a few seconds there and longer on a slow phone.
 */
export const ARENA_MAX_WORK = 30_000;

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

export type ArenaMatch = Readonly<{ botA: string; botB: string; evaluation: MatchupEvaluation }>;

export type ArenaStanding = Readonly<{
  botId: string;
  /** Net chips per deal, averaged over the bot's matchups. The scores of all bots add up to zero. */
  score: number;
  /** In how many matchups this bot was better, worse, or not clearly either (by the 95% range). */
  beats: number;
  loses: number;
  even: number;
}>;

export type ArenaLabResult = Readonly<{
  kind: "arena";
  request: ArenaRequest;
  /** Best first. */
  standings: readonly ArenaStanding[];
  /** One entry per pair, in the order the bots were given. `evaluation` is from the first bot's side. */
  matches: readonly ArenaMatch[];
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
  /** The best bot of each generation, measured against the same fixed opponents (see evolveTrend.ts). */
  trend: readonly GenerationPoint[];
}>;

/** Sent while a run is going, once for each generation that finishes, before the final result. */
export type LabProgress = Readonly<{ kind: "evolve"; total: number; step: EvolutionStep; point: GenerationPoint }>;

export type ChartLabResult = Readonly<{ kind: "chart"; request: ChartRequest; chart: StrategyChart }>;

export type ExploitLabResult = Readonly<{ kind: "exploit"; request: ExploitRequest; report: ExploitReport }>;

export type CritiqueLabResult = Readonly<{ kind: "critique"; request: CritiqueRequest; report: CritiqueReport }>;

export type LabResult = MatchupLabResult | GauntletLabResult | ArenaLabResult | KuhnLabResult | EvolveLabResult | ChartLabResult | ExploitLabResult | CritiqueLabResult;
export type LabResponse =
  | Readonly<{ ok: true; result: LabResult }>
  | Readonly<{ ok: true; progress: LabProgress }>
  | Readonly<{ ok: false; error: string }>;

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

export function runArenaLab(request: ArenaRequest): ArenaLabResult {
  const { min, max } = LAB_LIMITS.arenaBots;
  if (request.bots.length < min || request.bots.length > max) throw new Error(`Pick from ${min} to ${max} bots`);
  requireInteger("deals", request.deals, LAB_LIMITS.arenaDeals);
  requireSeed(request.seed);
  const ids = request.bots.map((bot) => bot.id);
  if (new Set(ids).size !== ids.length) throw new Error("Each bot can sit at the arena only once");
  const pairs = (request.bots.length * (request.bots.length - 1)) / 2;
  if (pairs * request.deals > ARENA_MAX_WORK) {
    throw new Error(`The arena would play ${(pairs * request.deals).toLocaleString()} games; the limit is ${ARENA_MAX_WORK.toLocaleString()}. Pick fewer bots or fewer rounds.`);
  }
  // Building a bot from a genome checks the genome, so a bad one is refused here, with the same message as in the gauntlet.
  const bots = request.bots.map(resolveBot);
  const matches: ArenaMatch[] = [];
  for (let first = 0; first < bots.length; first += 1) {
    for (let second = first + 1; second < bots.length; second += 1) {
      matches.push({
        botA: bots[first]!.id,
        botB: bots[second]!.id,
        evaluation: evaluateMirroredMatchup(bots[first]!.agent, bots[second]!.agent, request.seed, request.deals)
      });
    }
  }
  const standings = bots.map((bot) => {
    let total = 0;
    let beats = 0;
    let loses = 0;
    let even = 0;
    for (const match of matches) {
      if (match.botA !== bot.id && match.botB !== bot.id) continue;
      const [low, high] = match.evaluation.confidence95AgentANetChipsPerDeal;
      const mine = match.botA === bot.id;
      total += mine ? match.evaluation.meanAgentANetChipsPerDeal : -match.evaluation.meanAgentANetChipsPerDeal;
      // From the second bot's side the range is mirrored: better means the first bot's range is wholly below zero.
      if (low > 0) { if (mine) beats += 1; else loses += 1; }
      else if (high < 0) { if (mine) loses += 1; else beats += 1; }
      else even += 1;
    }
    return { botId: bot.id, score: total / (bots.length - 1), beats, loses, even };
  }).sort((a, b) => b.score - a.score || a.botId.localeCompare(b.botId));
  return { kind: "arena", request, standings, matches };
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

export function runEvolveLab(request: EvolveRequest, onProgress?: (progress: LabProgress) => void): EvolveLabResult {
  requireInteger("generations", request.generations, LAB_LIMITS.evolveGenerations);
  requireInteger("survivors per generation", request.eliteCount, LAB_LIMITS.evolveEliteCount);
  requireInteger("children per survivor", request.childrenPerParent, LAB_LIMITS.evolveChildrenPerParent);
  requireInteger("deals per matchup", request.dealsPerMatchup, LAB_LIMITS.evolveDealsPerMatchup);
  const { min, max } = LAB_LIMITS.evolveMutationRate;
  if (!Number.isFinite(request.mutationRate) || request.mutationRate < min || request.mutationRate > max) {
    throw new Error(`mutation rate must be from ${min} to ${max}`);
  }
  requireSeed(request.seed);
  const trend: GenerationPoint[] = [];
  const evolution = runEvolution(EVOLUTION_SEED_POPULATION, {
    generations: request.generations,
    eliteCount: request.eliteCount,
    childrenPerParent: request.childrenPerParent,
    dealsPerMatchup: request.dealsPerMatchup,
    mutationRate: request.mutationRate,
    seed: request.seed,
    // Only watches: measuring the best bot of each generation never changes who is bred or picked.
    onStep: (step) => {
      const point = measureLeader(step, request.seed);
      trend.push(point);
      onProgress?.({ kind: "evolve", total: request.generations, step, point });
    }
  });
  return { kind: "evolve", request, evolution, champion: pickChampion(evolution), trend };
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

export function runChartLab(request: ChartRequest): ChartLabResult {
  requireInteger("samples", request.samples, LAB_LIMITS.chartSamples);
  requireSeed(request.seed);
  if (!CHART_SPOTS.includes(request.spot)) throw new Error("Unknown chart spot");
  const bot = resolveBot(request.bot);
  return { kind: "chart", request, chart: strategyChart(bot.agent, request.spot, request.seed, request.samples) };
}

export function runExploitLab(request: ExploitRequest): ExploitLabResult {
  requireInteger("deals", request.deals, LAB_LIMITS.exploitDeals);
  requireSeed(request.seed);
  const bot = resolveBot(request.bot);
  return { kind: "exploit", request, report: measureExploitability(bot.agent, bot.id, request.deals, request.seed) };
}

export function runCritiqueLab(request: CritiqueRequest): CritiqueLabResult {
  requireInteger("deals", request.deals, LAB_LIMITS.critiqueDeals);
  requireSeed(request.seed);
  const bot = resolveBot(request.bot);
  const opponent = resolveBot(request.opponent);
  return { kind: "critique", request, report: critiqueBot(bot.agent, bot.id, opponent.agent, opponent.id, request.deals, request.seed) };
}

/** Every bot id a request names, read defensively: the worker checks this before the request itself is checked. */
export function requestBotIds(request: unknown): string[] {
  if (!request || typeof request !== "object") return [];
  const value = request as Record<string, unknown>;
  const refs = [value.botA, value.botB, value.bot, value.opponent, ...(Array.isArray(value.bots) ? value.bots : [])];
  return refs.flatMap((ref) => (ref && typeof ref === "object" && typeof (ref as { id?: unknown }).id === "string" ? [(ref as { id: string }).id] : []));
}

export function runLab(request: LabRequest, onProgress?: (progress: LabProgress) => void): LabResult {
  switch (request.kind) {
    case "matchup": return runMatchupLab(request);
    case "gauntlet": return runGauntletLab(request);
    case "arena": return runArenaLab(request);
    case "kuhn": return runKuhnLab(request);
    case "evolve": return runEvolveLab(request, onProgress);
    case "chart": return runChartLab(request);
    case "exploit": return runExploitLab(request);
    case "critique": return runCritiqueLab(request);
  }
}
