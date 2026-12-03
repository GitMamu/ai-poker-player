import type { Agent } from "@ai-poker/agents";
import { createHeadsUpGame, hashSeed, legalActions, applyAction, type Action, type Card, type GameState } from "@ai-poker/poker-engine";

/**
 * Strategy charts (roadmap 2.6): what a bot does before the flop with each of the 169 kinds of starting
 * hand, in two heads-up spots. Pure and seeded: the same bot, spot, seed and sample count always give the
 * same chart. Each hand is played `samples` times with different random draws, so a bot that bluffs or
 * simulates shows a mix instead of one move.
 *
 * Only the acting bot's own cards are set; the opponent gets two other cards it never looks at. The
 * positions are real heads-up deals from the engine, so the pot, blinds and legal moves are the real ones.
 */

/** Ranks from ace down, as the chart's rows and columns. */
export const CHART_RANKS = [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2] as const;
const RANK_LETTER: Readonly<Record<number, string>> = { 14: "A", 13: "K", 12: "Q", 11: "J", 10: "T" };
export const rankLetter = (rank: number) => RANK_LETTER[rank] ?? String(rank);

/**
 * "open": first to act before the flop, as the small blind owing the rest of the big blind.
 * "facing-raise": the big blind, after the small blind raised.
 */
export type ChartSpot = "open" | "facing-raise";
export const CHART_SPOTS: readonly ChartSpot[] = ["open", "facing-raise"];

export type ChartCell = Readonly<{
  /** For example "AA", "AKs" (suited) or "AKo" (offsuit). */
  hand: string;
  /** Row and column in the 13 x 13 grid: pairs on the diagonal, suited above it, offsuit below. */
  row: number;
  column: number;
  /** How many of the 1,326 two-card combinations this kind of hand is: 6 for a pair, 4 suited, 12 offsuit. */
  combos: number;
  /** Share of the samples that ended in each move, 0 to 1. */
  raise: number;
  call: number;
  check: number;
  fold: number;
}>;

export type StrategyChart = Readonly<{
  spot: ChartSpot;
  samples: number;
  seed: number;
  cells: readonly ChartCell[];
  /** Shares of all 1,326 starting combinations, weighted by how common each kind of hand is. */
  totals: Readonly<{ raise: number; call: number; check: number; fold: number }>;
}>;

/** The cell of a grid square: the higher rank first; suited above the diagonal, offsuit below it. */
export function chartHand(row: number, column: number): { hand: string; high: number; low: number; suited: boolean; combos: number } {
  const a = CHART_RANKS[row]!;
  const b = CHART_RANKS[column]!;
  if (row === column) return { hand: `${rankLetter(a)}${rankLetter(a)}`, high: a, low: a, suited: false, combos: 6 };
  const suited = row < column;
  const high = Math.max(a, b);
  const low = Math.min(a, b);
  return { hand: `${rankLetter(high)}${rankLetter(low)}${suited ? "s" : "o"}`, high, low, suited, combos: suited ? 4 : 12 };
}

/** The real position for a spot: a heads-up deal, after the small blind's raise for "facing-raise". */
function spotState(spot: ChartSpot, seed: number): GameState {
  let state = createHeadsUpGame(seed);
  if (spot === "facing-raise") {
    const raise = legalActions(state, state.currentPlayer).find((action) => action.type === "raise");
    if (!raise) throw new Error("The small blind cannot raise in this deal");
    state = applyAction(state, raise);
  }
  return state;
}

function withHand(state: GameState, high: number, low: number, suited: boolean): GameState {
  const me = state.currentPlayer;
  const mine: Card[] = [{ rank: high, suit: "hearts" } as Card, { rank: low, suit: suited ? "hearts" : "spades" } as Card];
  // The opponent's cards are never looked at; they only have to be real and different from ours, which are
  // hearts and spades, so clubs and diamonds can never clash.
  const theirs: Card[] = [{ rank: 2, suit: "clubs" } as Card, { rank: 4, suit: "diamonds" } as Card];
  return { ...state, players: state.players.map((player, index) => ({ ...player, holeCards: index === me ? mine : theirs })) };
}

export function strategyChart(agent: Agent, spot: ChartSpot, seed: number, samples: number): StrategyChart {
  if (!Number.isInteger(samples) || samples < 1 || samples > 100) throw new Error("Samples must be a whole number from 1 to 100");
  const base = spotState(spot, seed);
  const cells: ChartCell[] = [];
  const totals = { raise: 0, call: 0, check: 0, fold: 0 };
  for (let row = 0; row < CHART_RANKS.length; row += 1) {
    for (let column = 0; column < CHART_RANKS.length; column += 1) {
      const { hand, high, low, suited, combos } = chartHand(row, column);
      const state = withHand(base, high, low, suited);
      const counts: Record<Action["type"], number> = { raise: 0, call: 0, check: 0, fold: 0 };
      for (let sample = 0; sample < samples; sample += 1) {
        const { action } = agent({ state, playerIndex: state.currentPlayer, rngState: hashSeed(seed, `chart/${spot}/${hand}/${sample}`) });
        counts[action.type] += 1;
      }
      const cell = { hand, row, column, combos, raise: counts.raise / samples, call: counts.call / samples, check: counts.check / samples, fold: counts.fold / samples };
      cells.push(cell);
      for (const key of ["raise", "call", "check", "fold"] as const) totals[key] += cell[key] * combos / 1326;
    }
  }
  return { spot, samples, seed, cells, totals };
}
