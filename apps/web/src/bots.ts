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
    label: "Mitgeher",
    description: "Gibt nie auf und erhöht nie. Wartet ab, wenn es geht, sonst geht er mit.",
    agent: checkOrCallAgent
  },
  {
    id: "random",
    label: "Zufall",
    description: "Wählt jeden erlaubten Zug rein zufällig.",
    agent: randomAgent
  },
  {
    id: "conservative",
    label: "Vorsichtig",
    description: "Gibt schwache Karten auf, wenn jemand setzt. Sonst wartet er ab oder geht mit.",
    agent: conservativeAgent
  },
  {
    id: "aggressive",
    label: "Angriffig",
    description: "Erhöht, sobald seine Karten mindestens mittelgut sind.",
    agent: aggressiveAgent
  },
  {
    id: "probability",
    label: "Rechner",
    description: "Erhöht mit starken Karten, geht mit mittleren mit, gibt schwache auf und blufft in 12 % der Fälle.",
    agent: probabilityAwareAgent
  }
];

export function describeGenome(genome: HeuristicGenome): string {
  return `geht mit ab ${genome.callThreshold.toFixed(2)} · erhöht ab ${genome.raiseThreshold.toFixed(2)} · blufft ${(genome.bluffFrequency * 100).toFixed(0)} %`;
}

export function evolvedBot(id: string, genome: HeuristicGenome): BotInfo {
  return {
    id,
    label: `Gezüchtet ${id}`,
    description: `Gezüchteter Bot: ${describeGenome(genome)}.`,
    agent: createHeuristicAgent(genome)
  };
}

export function resolveBot(ref: BotRef): BotInfo {
  if (ref.genome) return evolvedBot(ref.id, ref.genome);
  const found = BUILT_IN_BOTS.find((bot) => bot.id === ref.id);
  if (!found) throw new Error(`Unknown bot: ${ref.id}`);
  return found;
}
