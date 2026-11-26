import { createHeuristicAgent, evaluateMirroredMatchup, validateHeuristicGenome, type Agent, type HeuristicGenome, type MatchupEvaluation } from "@ai-poker/agents";
import { mulberry32 } from "@ai-poker/poker-engine";

const HELD_OUT_SEED_OFFSET = 1_000_000;
const SEED_PERIOD = 2 ** 32;

export type TournamentParticipant = Readonly<{
  name: string;
  agent: Agent;
}>;

export type TournamentMatch = Readonly<{
  agentA: string;
  agentB: string;
  evaluation: MatchupEvaluation;
}>;

export type TournamentStanding = Readonly<{
  name: string;
  netChips: number;
  wins: number;
  losses: number;
  ties: number;
  standardErrorNetChips: number;
  confidence95Lower: number;
  confidence95Upper: number;
}>;

export type TournamentResult = Readonly<{
  seed: number;
  dealsPerMatchup: number;
  matches: readonly TournamentMatch[];
  standings: readonly TournamentStanding[];
}>;

export type EvolvedGenome = Readonly<{
  id: string;
  generation: number;
  parentId: string | null;
  genome: HeuristicGenome;
}>;

export type GenerationResult = Readonly<{
  generation: number;
  seed: number;
  parents: readonly EvolvedGenome[];
  children: readonly EvolvedGenome[];
}>;

export type EvolutionStep = Readonly<{
  generation: number;
  population: readonly EvolvedGenome[];
  tournament: TournamentResult;
  heldOutTournament: TournamentResult;
  selectedParents: readonly EvolvedGenome[];
  nextGeneration: GenerationResult;
}>;

export type EvolutionResult = Readonly<{
  seed: number;
  steps: readonly EvolutionStep[];
  finalPopulation: readonly EvolvedGenome[];
}>;

function bounded(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function mutateGenome(parent: HeuristicGenome, seed: number, mutationRate = 0.05): HeuristicGenome {
  validateHeuristicGenome(parent);
  if (!Number.isFinite(mutationRate) || mutationRate < 0 || mutationRate > 1) {
    throw new Error("mutationRate must be finite and between zero and one");
  }
  const random = mulberry32(seed);
  const mutate = (value: number) => bounded(value + (random() * 2 - 1) * mutationRate);
  const callThreshold = mutate(parent.callThreshold);
  const raiseThreshold = Math.max(callThreshold, mutate(parent.raiseThreshold));
  return {
    callThreshold,
    raiseThreshold,
    bluffFrequency: mutate(parent.bluffFrequency)
  };
}

export function createNextGeneration(
  parents: readonly EvolvedGenome[],
  generation: number,
  seed: number,
  childrenPerParent: number,
  mutationRate = 0.05
): GenerationResult {
  if (parents.length < 1) throw new Error("At least one parent is required");
  if (!Number.isInteger(childrenPerParent) || childrenPerParent < 1) {
    throw new Error("childrenPerParent must be a positive integer");
  }
  const children: EvolvedGenome[] = [];
  for (const parent of parents) {
    for (let index = 0; index < childrenPerParent; index += 1) {
      children.push({
        id: `${parent.id}-g${generation}-${index}`,
        generation,
        parentId: parent.id,
        genome: mutateGenome(parent.genome, seed + children.length, mutationRate)
      });
    }
  }
  return { generation, seed, parents, children };
}

export function participantsFromGenomes(genomes: readonly EvolvedGenome[]): readonly TournamentParticipant[] {
  return genomes.map((individual) => ({
    name: individual.id,
    agent: createHeuristicAgent(individual.genome)
  }));
}

export function selectTopKParents(
  genomes: readonly EvolvedGenome[],
  tournament: TournamentResult,
  k: number
): readonly EvolvedGenome[] {
  if (!Number.isInteger(k) || k < 1 || k > genomes.length) throw new Error("k must be between one and the population size");
  const byId = new Map(genomes.map((genome) => [genome.id, genome]));
  return [...tournament.standings]
    .sort((a, b) => b.confidence95Lower - a.confidence95Lower || b.netChips - a.netChips || a.name.localeCompare(b.name))
    .slice(0, k)
    .map((standing) => byId.get(standing.name))
    .filter((genome): genome is EvolvedGenome => genome !== undefined);
}

export function runEvolution(
  initialPopulation: readonly EvolvedGenome[],
  options: Readonly<{
    generations: number;
    eliteCount: number;
    childrenPerParent: number;
    dealsPerMatchup: number;
    seed: number;
    mutationRate?: number;
    heldOutDealsPerMatchup?: number;
    /**
     * Called with each generation as soon as it is finished, in order, so a caller can show progress.
     * It only watches: it cannot change the run, and the result is the same with or without it.
     */
    onStep?: (step: EvolutionStep) => void;
  }>
): EvolutionResult {
  if (initialPopulation.length < 2) throw new Error("Evolution needs at least two individuals");
  if (!Number.isInteger(options.generations) || options.generations < 1) {
    throw new Error("generations must be a positive integer");
  }
  if (!Number.isInteger(options.eliteCount) || options.eliteCount < 1 || options.eliteCount > initialPopulation.length) {
    throw new Error("eliteCount must be between one and the initial population size");
  }
  if (!Number.isInteger(options.childrenPerParent) || options.childrenPerParent < 1) {
    throw new Error("childrenPerParent must be a positive integer");
  }
  if (!Number.isSafeInteger(options.seed)) throw new Error("seed must be a safe integer");
  if (!Number.isInteger(options.dealsPerMatchup) || options.dealsPerMatchup < 2) {
    throw new Error("dealsPerMatchup must be an integer of at least 2");
  }
  const heldOutDealsPerMatchup = options.heldOutDealsPerMatchup ?? options.dealsPerMatchup;
  if (!Number.isInteger(heldOutDealsPerMatchup) || heldOutDealsPerMatchup < 2) {
    throw new Error("heldOutDealsPerMatchup must be an integer of at least 2");
  }
  const nextPopulationSize = options.eliteCount * (options.childrenPerParent + 1);
  const largestTrainingPopulation = options.generations > 1
    ? Math.max(initialPopulation.length, nextPopulationSize)
    : initialPopulation.length;
  const matchCount = (populationSize: number) => populationSize * (populationSize - 1) / 2;
  const trainingSpan = options.generations - 1 + matchCount(largestTrainingPopulation) * options.dealsPerMatchup;
  const heldOutSpan = options.generations - 1 + matchCount(nextPopulationSize) * heldOutDealsPerMatchup;
  if (!Number.isSafeInteger(trainingSpan) || !Number.isSafeInteger(heldOutSpan) ||
    trainingSpan > HELD_OUT_SEED_OFFSET || heldOutSpan > SEED_PERIOD - HELD_OUT_SEED_OFFSET ||
    options.seed > Number.MAX_SAFE_INTEGER - (HELD_OUT_SEED_OFFSET + heldOutSpan - 1)) {
    throw new Error("Evolution seed ranges must keep training and held-out deals distinct within the 32-bit seed period");
  }
  const steps: EvolutionStep[] = [];
  let population = initialPopulation;
  for (let generation = 0; generation < options.generations; generation += 1) {
    const evaluatedPopulation = population;
    const tournamentSeed = options.seed + generation;
    const tournament = runRoundRobin(
      participantsFromGenomes(population),
      tournamentSeed,
      options.dealsPerMatchup
    );
    const selectedParents = selectTopKParents(population, tournament, options.eliteCount);
    const nextGeneration = createNextGeneration(
      selectedParents,
      generation + 1,
      options.seed + generation + 1,
      options.childrenPerParent,
      options.mutationRate
    );
    population = [...selectedParents, ...nextGeneration.children];
    const heldOutTournament = runRoundRobin(
      participantsFromGenomes(population),
      options.seed + HELD_OUT_SEED_OFFSET + generation,
      heldOutDealsPerMatchup
    );
    const step: EvolutionStep = { generation, population: evaluatedPopulation, tournament, heldOutTournament, selectedParents, nextGeneration };
    steps.push(step);
    options.onStep?.(step);
  }
  return { seed: options.seed, steps, finalPopulation: population };
}

export function runRoundRobin(
  participants: readonly TournamentParticipant[],
  seed: number,
  dealsPerMatchup: number
): TournamentResult {
  if (participants.length < 2) throw new Error("A tournament needs at least two participants");
  if (new Set(participants.map(({ name }) => name)).size !== participants.length) {
    throw new Error("Tournament participant names must be unique");
  }
  if (!Number.isSafeInteger(dealsPerMatchup) || dealsPerMatchup < 2) {
    throw new Error("dealsPerMatchup must be an integer of at least 2");
  }
  const dealCount = participants.length * (participants.length - 1) / 2 * dealsPerMatchup;
  if (!Number.isSafeInteger(seed) || !Number.isSafeInteger(dealCount) ||
    dealCount > SEED_PERIOD || seed > Number.MAX_SAFE_INTEGER - (dealCount - 1)) {
    throw new Error("Tournament seed range must use distinct 32-bit deals and safe integers");
  }
  const matches: TournamentMatch[] = [];
  const totals = new Map<string, TournamentStanding>();
  const netChipVariances = new Map<string, number>();
  for (const participant of participants) {
    totals.set(participant.name, {
      name: participant.name,
      netChips: 0,
      wins: 0,
      losses: 0,
      ties: 0,
      standardErrorNetChips: 0,
      confidence95Lower: 0,
      confidence95Upper: 0
    });
    netChipVariances.set(participant.name, 0);
  }

  for (let left = 0; left < participants.length; left += 1) {
    for (let right = left + 1; right < participants.length; right += 1) {
      const participantA = participants[left];
      const participantB = participants[right];
      const evaluation = evaluateMirroredMatchup(participantA.agent, participantB.agent, seed + matches.length * dealsPerMatchup, dealsPerMatchup);
      matches.push({ agentA: participantA.name, agentB: participantB.name, evaluation });
      const standingA = totals.get(participantA.name)!;
      const standingB = totals.get(participantB.name)!;
      totals.set(participantA.name, {
        ...standingA,
        netChips: standingA.netChips + evaluation.agentANetChips,
        wins: standingA.wins + evaluation.agentAWins,
        losses: standingA.losses + evaluation.agentBWins,
        ties: standingA.ties + evaluation.ties,
      });
      netChipVariances.set(
        participantA.name,
        netChipVariances.get(participantA.name)! +
          evaluation.standardDeviationAgentANetChipsPerDeal ** 2 * dealsPerMatchup
      );
      totals.set(participantB.name, {
        ...standingB,
        netChips: standingB.netChips + evaluation.agentBNetChips,
        wins: standingB.wins + evaluation.agentBWins,
        losses: standingB.losses + evaluation.agentAWins,
        ties: standingB.ties + evaluation.ties
      });
      netChipVariances.set(
        participantB.name,
        netChipVariances.get(participantB.name)! +
          evaluation.standardDeviationAgentANetChipsPerDeal ** 2 * dealsPerMatchup
      );
    }
  }

  return {
    seed,
    dealsPerMatchup,
    matches,
    standings: [...totals.values()]
      .map((standing) => {
        const standardErrorNetChips = Math.sqrt(netChipVariances.get(standing.name)!);
        return {
          ...standing,
          standardErrorNetChips,
          confidence95Lower: standing.netChips - 1.96 * standardErrorNetChips,
          confidence95Upper: standing.netChips + 1.96 * standardErrorNetChips
        };
      })
      .sort((a, b) => b.netChips - a.netChips)
  };
}
