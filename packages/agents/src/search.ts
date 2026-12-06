import { createDeck, legalActions, mulberry32, type Action, type Card } from "@ai-poker/poker-engine";
import { chooseAction } from "./choose.js";
import { fastHandScore } from "./fastHand.js";
import type { Agent, BotReason, BotRule } from "./index.js";

/**
 * The strategy-search agent, "Thinker" (roadmap 2.1). Before every move it simulates seeded random
 * run-outs (Monte Carlo) of its own two cards and the board against random hands for each opponent
 * still in, which gives its share of the pot. It then compares that share with the pot odds.
 * The other bots score only their two hole cards; this one sees the board.
 *
 * It never looks at another player's hidden cards: opponents are random hands from the cards it
 * cannot see. Everything is seeded from its RNG state, so the same position gives the same move.
 */
export type SearchSettings = Readonly<{
  /** Simulated run-outs per decision. */
  iterations: number;
  /** Raise when its share is at least this many times a fair share (1 / players in the hand). */
  raiseEdge: number;
  /** Extra share a call must win beyond the pot odds, because later betting can cost more. */
  callMargin: number;
  /** How often it bets with a weaker hand when nobody has bet, in hands dealt heads-up only (none at bigger tables). */
  bluffFrequency: number;
}>;

/**
 * Tuned on 2026-12-03 (roadmap Phase 2 follow-up). A grid of 24 settings was scored against every built-in
 * bot on seeds 11,000,000 on (600 deals each); the pick was then checked on fresh seeds 12,000,000 on
 * (2,000 deals, paired against the first Thinker, which raised from 1.3 and bluffed 5%): better against every
 * built-in bot, +0.48 chips per deal on average (95% range 0.38 to 0.58), and +0.14 head-to-head against
 * the first Thinker (0.001 to 0.29). Raising thinner wins more from every kind of opponent here, and
 * bluffing did not pay against the built-in bots.
 */
export const defaultSearchSettings: SearchSettings = {
  iterations: 200,
  raiseEdge: 1.1,
  callMargin: 0.05,
  bluffFrequency: 0
};

const cardKey = (card: Card) => card.rank * 4 + ["clubs", "diamonds", "hearts", "spades"].indexOf(card.suit);

/**
 * Share of the pot that `hole` wins on average over `iterations` random run-outs against `opponents`
 * random hands, splitting ties. Deterministic for a given `random`.
 */
export function simulateEquity(hole: readonly Card[], board: readonly Card[], opponents: number, iterations: number, random: () => number): number {
  const known = new Set([...hole, ...board].map(cardKey));
  const pool = createDeck().filter((card) => !known.has(cardKey(card)));
  const missing = 5 - board.length;
  const need = missing + opponents * 2;
  if (need > pool.length) throw new Error("Not enough cards left to simulate");
  let total = 0;
  for (let run = 0; run < iterations; run += 1) {
    for (let index = 0; index < need; index += 1) {
      const pick = index + Math.floor(random() * (pool.length - index));
      [pool[index], pool[pick]] = [pool[pick]!, pool[index]!];
    }
    const fullBoard = [...board, ...pool.slice(0, missing)];
    const mine = fastHandScore([...hole, ...fullBoard]);
    let best = true;
    let tied = 0;
    for (let opponent = 0; opponent < opponents; opponent += 1) {
      const start = missing + opponent * 2;
      const theirs = fastHandScore([pool[start]!, pool[start + 1]!, ...fullBoard]);
      if (theirs > mine) { best = false; break; }
      if (theirs === mine) tied += 1;
    }
    if (best) total += 1 / (tied + 1);
  }
  return total / iterations;
}

function validateSettings(settings: SearchSettings): void {
  const { iterations, raiseEdge, callMargin, bluffFrequency } = settings;
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > 100_000 ||
      !Number.isFinite(raiseEdge) || raiseEdge <= 0 || !Number.isFinite(callMargin) || callMargin < 0 || callMargin > 1 ||
      !Number.isFinite(bluffFrequency) || bluffFrequency < 0 || bluffFrequency > 1) {
    throw new Error("Search settings are invalid");
  }
}

const first = (actions: readonly Action[], ...types: Action["type"][]) => {
  for (const type of types) {
    const found = actions.find((action) => action.type === type);
    if (found) return found;
  }
  return actions[0]!;
};

export function createSearchAgent(settings: SearchSettings = defaultSearchSettings): Agent {
  validateSettings(settings);
  return ({ state, playerIndex, rngState }) => {
    const actions = legalActions(state, playerIndex);
    const player = state.players[playerIndex]!;
    const opponents = state.players.filter((other, index) => index !== playerIndex && !other.folded).length;
    const random = mulberry32(rngState);
    const bluffRoll = random();
    const equity = opponents === 0 ? 1 : simulateEquity(player.holeCards, state.board, opponents, settings.iterations, random);
    const toCall = actions.find((action) => action.type === "call")?.amount ?? 0;
    const facingBet = state.currentBet > player.streetCommitted;
    const potOdds = toCall > 0 ? toCall / (state.pot + toCall) : 0;
    const raiseThreshold = Math.min(1, settings.raiseEdge / (opponents + 1));
    const callThreshold = Math.min(1, potOdds + settings.callMargin);
    // Bluffs only in hands dealt heads-up. At 3 and 6 seats the Reader's bluffs lost chips, even once the
    // others had folded: whoever is still in a multiway pot has a hand (roadmap 2.8, see
    // docs/project-reference.md#bigger-tables).
    const bluffFrequency = state.players.length === 2 ? settings.bluffFrequency : 0;
    const rule: BotRule = equity >= raiseThreshold ? "equity-raise"
      : facingBet ? (equity >= callThreshold ? "equity-call" : "equity-fold")
      : bluffRoll < bluffFrequency ? "equity-bluff" : "equity-check";
    const wanted: Action["type"] = rule === "equity-raise" || rule === "equity-bluff" ? "raise"
      : rule === "equity-call" ? "call" : rule === "equity-fold" ? "fold" : "check";
    const preferred = wanted === "raise" ? first(actions, "raise", "call", "check")
      : wanted === "call" ? first(actions, "call", "check")
      : wanted === "fold" ? first(actions, "fold", "check")
      : first(actions, "check", "call");
    const reason: BotReason = {
      rule, wanted, facingBet, equity, raiseThreshold, iterations: settings.iterations, opponents,
      ...(facingBet ? { potOdds, callThreshold } : {}),
      ...(facingBet ? {} : { bluffFrequency, bluffRoll })
    };
    return chooseAction(actions, Math.max(0, actions.indexOf(preferred)), rngState, reason);
  };
}

export const searchAgent: Agent = createSearchAgent();
