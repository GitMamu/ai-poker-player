import {
  aggressiveAgent,
  checkOrCallAgent,
  conservativeAgent,
  createHeuristicAgent,
  probabilityAwareAgent,
  randomAgent,
  searchAgent,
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

/** The seeded evolution run (Evolve tab settings) that produced the Champion's genome. */
export const CHAMPION_RUN = {
  generations: 8, eliteCount: 3, childrenPerParent: 3, dealsPerMatchup: 200, mutationRate: 0.15, seed: 21
} as const;

/**
 * The built-in Champion: the best bot of the evolution run CHAMPION_RUN, a heuristic genome like
 * any other evolved bot. It beats every other heuristic built-in bot on mirrored deals it was not bred on
 * (the Thinker, which searches, beats it);
 * difficulty.test.ts checks that, so a rules change cannot silently make it weaker.
 * Regenerate or audit the genome with `npm run champion:verify` (about 20 seconds). If the
 * evolution code or the rules change, the command shows the new genome to paste here.
 */
export const CHAMPION_GENOME: HeuristicGenome = {
  callThreshold: 0.3932352851144969,
  raiseThreshold: 0.6330742488894611,
  bluffFrequency: 0
};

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
  },
  {
    id: "champion",
    label: "Champion",
    description: "The strongest bot that only rates its own two cards: bred over many generations and then checked on deals it had never seen.",
    agent: createHeuristicAgent(CHAMPION_GENOME)
  },
  {
    id: "search",
    label: "Thinker",
    description: "The strongest bot here. Before every move it simulates how the hand could end with its cards and the board, and compares its chance to win with the price of a call.",
    agent: searchAgent
  }
];

export function describeGenome(genome: HeuristicGenome): string {
  return `calls from ${genome.callThreshold.toFixed(2)} · raises from ${genome.raiseThreshold.toFixed(2)} · bluffs ${(genome.bluffFrequency * 100).toFixed(0)}%`;
}

export const ADAPTIVE_ID = "adaptive";

/**
 * The Adaptive bot for a given genome. It is not in BUILT_IN_BOTS because its genome comes from
 * your saved hands (see profile.ts), so the page builds it and passes it along with BotRef.genome.
 */
export function adaptiveBot(genome: HeuristicGenome): BotInfo {
  return {
    id: ADAPTIVE_ID,
    label: "Adaptive",
    description: "Learns how you play. After 10 finished hands it adjusts how often it bluffs.",
    agent: createHeuristicAgent(genome),
    genome
  };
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
  if (ref.id === ADAPTIVE_ID) {
    if (!ref.genome) throw new Error("The Adaptive bot needs the genome it learned from your hands (BotRef.genome)");
    return adaptiveBot(ref.genome);
  }
  if (ref.genome) return evolvedBot(ref.id, ref.genome);
  const found = BUILT_IN_BOTS.find((bot) => bot.id === ref.id);
  if (!found) throw new Error(`Unknown bot: ${ref.id}`);
  return found;
}
