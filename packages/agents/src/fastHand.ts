import type { Card } from "@ai-poker/poker-engine";

/**
 * A fast score for the best five-card hand in five to seven cards, for bots that simulate thousands
 * of run-outs (the strategy-search agent). A higher score is a better hand and equal scores tie,
 * in exactly the same order as the engine's evaluateHand + compareHandValues; fastHand.test.ts
 * checks that on random hands. The engine stays the authority: this is only used inside a bot's
 * own estimate, never to settle a pot.
 */

const BASE = 16;
const categoryScore = (category: number, kickers: readonly number[]) => {
  let score = category;
  for (let index = 0; index < 5; index += 1) score = score * BASE + (kickers[index] ?? 0);
  return score;
};

/** Highest card of a five-in-a-row run in a bitmask of ranks (bit r for rank r, ace also as 1), or 0. */
function straightHigh(mask: number): number {
  const withWheel = mask & (1 << 14) ? mask | (1 << 1) : mask;
  for (let high = 14; high >= 5; high -= 1) {
    const run = 0b11111 << (high - 4);
    if ((withWheel & run) === run) return high;
  }
  return 0;
}

/** Ranks present in a bitmask, highest first, at most `limit` of them. */
function topRanks(mask: number, limit: number): number[] {
  const ranks: number[] = [];
  for (let rank = 14; rank >= 2 && ranks.length < limit; rank -= 1) if (mask & (1 << rank)) ranks.push(rank);
  return ranks;
}

export function fastHandScore(cards: readonly Card[]): number {
  const counts = new Array<number>(15).fill(0);
  const suitMasks = new Map<string, number>();
  const suitCounts = new Map<string, number>();
  let mask = 0;
  for (const card of cards) {
    counts[card.rank]! += 1;
    mask |= 1 << card.rank;
    suitMasks.set(card.suit, (suitMasks.get(card.suit) ?? 0) | (1 << card.rank));
    suitCounts.set(card.suit, (suitCounts.get(card.suit) ?? 0) + 1);
  }
  let flushMask = 0;
  for (const [suit, count] of suitCounts) if (count >= 5) flushMask = suitMasks.get(suit)!;
  if (flushMask) {
    const high = straightHigh(flushMask);
    if (high) return categoryScore(8, [high]);
  }
  const quads: number[] = [];
  const trips: number[] = [];
  const pairs: number[] = [];
  for (let rank = 14; rank >= 2; rank -= 1) {
    if (counts[rank] === 4) quads.push(rank);
    else if (counts[rank] === 3) trips.push(rank);
    else if (counts[rank] === 2) pairs.push(rank);
  }
  const without = (...used: number[]) => used.reduce((rest, rank) => rest & ~(1 << rank), mask);
  if (quads.length) return categoryScore(7, [quads[0]!, topRanks(without(quads[0]!), 1)[0]!]);
  if (trips.length && (trips.length > 1 || pairs.length)) {
    const pair = Math.max(trips[1] ?? 0, pairs[0] ?? 0);
    return categoryScore(6, [trips[0]!, pair]);
  }
  if (flushMask) return categoryScore(5, topRanks(flushMask, 5));
  const high = straightHigh(mask);
  if (high) return categoryScore(4, [high]);
  if (trips.length) return categoryScore(3, [trips[0]!, ...topRanks(without(trips[0]!), 2)]);
  if (pairs.length >= 2) return categoryScore(2, [pairs[0]!, pairs[1]!, topRanks(without(pairs[0]!, pairs[1]!), 1)[0]!]);
  if (pairs.length) return categoryScore(1, [pairs[0]!, ...topRanks(without(pairs[0]!), 3)]);
  return categoryScore(0, topRanks(mask, 5));
}
