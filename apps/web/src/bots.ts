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

export type BotInfo = Readonly<{
  id: string;
  label: string;
  description: string;
  agent: Agent;
}>;

export const BUILT_IN_BOTS: readonly BotInfo[] = [
  {
    id: "check-call",
    label: "Check / Call",
    description: "Never folds or raises. Checks when it can, otherwise calls.",
    agent: checkOrCallAgent
  },
  {
    id: "random",
    label: "Random",
    description: "Picks any legal action with equal probability.",
    agent: randomAgent
  },
  {
    id: "conservative",
    label: "Conservative",
    description: "Folds weak hands when facing a bet; otherwise checks or calls.",
    agent: conservativeAgent
  },
  {
    id: "aggressive",
    label: "Aggressive",
    description: "Raises whenever its hand is at least medium strength.",
    agent: aggressiveAgent
  },
  {
    id: "probability",
    label: "Probability-aware",
    description: "Raises strong hands, calls medium ones, folds weak ones, and bluffs 12% of the time.",
    agent: probabilityAwareAgent
  }
];

export function describeGenome(genome: HeuristicGenome): string {
  return `call ≥ ${genome.callThreshold.toFixed(2)} · raise ≥ ${genome.raiseThreshold.toFixed(2)} · bluff ${(genome.bluffFrequency * 100).toFixed(0)}%`;
}

export function evolvedBot(id: string, genome: HeuristicGenome): BotInfo {
  return {
    id,
    label: `Evolved ${id}`,
    description: `Evolved heuristic bot: ${describeGenome(genome)}.`,
    agent: createHeuristicAgent(genome)
  };
}

export function resolveBot(ref: BotRef): BotInfo {
  if (ref.genome) return evolvedBot(ref.id, ref.genome);
  const found = BUILT_IN_BOTS.find((bot) => bot.id === ref.id);
  if (!found) throw new Error(`Unknown bot: ${ref.id}`);
  return found;
}
