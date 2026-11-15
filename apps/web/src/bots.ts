import {
  aggressiveAgent,
  checkOrCallAgent,
  conservativeAgent,
  createHeuristicAgent,
  probabilityAwareAgent,
  randomAgent,
  type Agent,
  type HeuristicGenome
} from "@ai-poker/agents";

/** A serializable reference to a bot, safe to send to a Web Worker. */
export type BotRef = Readonly<{ id: string; genome?: HeuristicGenome }>;

/** English names for workers and tests; the page shows translated names from i18n.tsx. */
export type BotInfo = Readonly<{
  id: string;
  label: string;
  description: string;
  agent: Agent;
  /** Set for evolved bots, so the page can describe them in any language. */
  genome?: HeuristicGenome;
}>;

export const BUILT_IN_BOTS: readonly BotInfo[] = [
  {
    id: "check-call",
    label: "Caller",
    description: "Never folds and never raises. Checks when it can, otherwise calls.",
    agent: checkOrCallAgent
  },
  {
    id: "random",
    label: "Random",
    description: "Picks any legal move completely at random.",
    agent: randomAgent
  },
  {
    id: "conservative",
    label: "Careful",
    description: "Folds weak cards when someone bets. Otherwise checks or calls.",
    agent: conservativeAgent
  },
  {
    id: "aggressive",
    label: "Aggressive",
    description: "Raises as soon as its cards are at least medium strength.",
    agent: aggressiveAgent
  },
  {
    id: "probability",
    label: "Calculator",
    description: "Raises with strong cards, calls with medium ones, folds weak ones and bluffs 12% of the time.",
    agent: probabilityAwareAgent
  }
];

export function describeGenome(genome: HeuristicGenome): string {
  return `calls from ${genome.callThreshold.toFixed(2)} · raises from ${genome.raiseThreshold.toFixed(2)} · bluffs ${(genome.bluffFrequency * 100).toFixed(0)}%`;
}

export function evolvedBot(id: string, genome: HeuristicGenome): BotInfo {
  return {
    id,
    label: `Evolved ${id}`,
    description: `Evolved bot: ${describeGenome(genome)}.`,
    agent: createHeuristicAgent(genome),
    genome
  };
}

export function resolveBot(ref: BotRef): BotInfo {
  if (ref.genome) return evolvedBot(ref.id, ref.genome);
  const found = BUILT_IN_BOTS.find((bot) => bot.id === ref.id);
  if (!found) throw new Error(`Unknown bot: ${ref.id}`);
  return found;
}
