import { evaluateMirroredMatchup, type HeuristicGenome } from "@ai-poker/agents";
import type { EvolutionStep } from "@ai-poker/evolution";
import { evolvedBot, resolveBot } from "./bots.js";

/**
 * How each generation of a breeding run is measured, so you can see whether the breeding works.
 *
 * Inside a run the bots only play each other, and who they play changes every generation, so their results
 * cannot be compared from one generation to the next. So the best bot of each generation also plays the same
 * five built-in bots on the same fresh deals. Those deals were never used to breed or to pick anyone.
 */
export const YARDSTICK_BOT_IDS = ["random", "check-call", "conservative", "aggressive", "probability"] as const;
/** Deals played against each of the yardstick bots, so 1,000 in all per generation. */
export const YARDSTICK_DEALS = 200;
/** The yardstick deals start this far from the run's seed, clear of the deals used to breed and to pick. */
export const YARDSTICK_SEED_OFFSET = 2_000_000;

export type GenerationPoint = Readonly<{
  generation: number;
  /** The best bot of the generation: the first of the survivors, which are sorted best first. */
  leaderId: string;
  genome: HeuristicGenome;
  deals: number;
  dealsWon: number;
  dealsLost: number;
  dealsTied: number;
  /** Net chips per deal, over both seatings of a deal, against the yardstick bots. */
  chipsPerDeal: number;
  /** Half the width of the 95% range around `chipsPerDeal`: how far luck alone could move it. */
  chipsPerDealRange: number;
}>;

/** The share of the deals that were not level which the best bot won, or null if every deal was level. */
export function winRate(point: GenerationPoint): number | null {
  const decided = point.dealsWon + point.dealsLost;
  return decided === 0 ? null : point.dealsWon / decided;
}

/** The best bot of a finished generation, played against the yardstick bots. The same deals for every generation. */
export function measureLeader(step: EvolutionStep, seed: number): GenerationPoint {
  const leader = step.selectedParents[0];
  if (!leader) throw new Error("A generation has no survivors to measure");
  const agent = evolvedBot(leader.id, leader.genome).agent;
  let dealsWon = 0;
  let dealsLost = 0;
  let dealsTied = 0;
  let netChips = 0;
  let variance = 0;
  YARDSTICK_BOT_IDS.forEach((botId, index) => {
    const result = evaluateMirroredMatchup(agent, resolveBot({ id: botId }).agent, seed + YARDSTICK_SEED_OFFSET + index * YARDSTICK_DEALS, YARDSTICK_DEALS);
    dealsWon += result.agentAWins;
    dealsLost += result.agentBWins;
    dealsTied += result.ties;
    netChips += result.agentANetChips;
    // The deals against different bots are separate samples, so the variances of their means add.
    variance += result.standardDeviationAgentANetChipsPerDeal ** 2 / YARDSTICK_DEALS;
  });
  const deals = YARDSTICK_BOT_IDS.length * YARDSTICK_DEALS;
  // The overall mean is the mean of the five equal-sized means, so its variance is the sum divided by five squared.
  const chipsPerDealRange = 1.96 * Math.sqrt(variance) / YARDSTICK_BOT_IDS.length;
  return { generation: step.generation, leaderId: leader.id, genome: leader.genome, deals, dealsWon, dealsLost, dealsTied, chipsPerDeal: netChips / deals, chipsPerDealRange };
}

/** A setting in hundredths, rounded once: what the page shows, and what a change is measured in. */
export function hundredths(value: number): number {
  return Math.round(value * 100);
}

export type StrategyChange = Readonly<{ callThreshold: number; raiseThreshold: number; bluffFrequency: number }>;

/**
 * How the best bot's strategy moved since the previous generation's best bot, in hundredths (for the bluff
 * rate, percentage points), each rounded the way the page shows it. A value of 0 means no visible change.
 */
export function strategyChange(previous: HeuristicGenome, next: HeuristicGenome): StrategyChange {
  return {
    callThreshold: hundredths(next.callThreshold) - hundredths(previous.callThreshold),
    raiseThreshold: hundredths(next.raiseThreshold) - hundredths(previous.raiseThreshold),
    bluffFrequency: hundredths(next.bluffFrequency) - hundredths(previous.bluffFrequency)
  };
}
