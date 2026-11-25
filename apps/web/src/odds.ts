import {
  createDeck,
  compareHandValues,
  evaluateHand,
  hashSeed,
  mulberry32,
  type Card,
  type HandCategory,
  type HandValue
} from "@ai-poker/poker-engine";

/**
 * Seeded Monte Carlo odds for the table and the Joker helper.
 * Pure data in, data out: the same input and seed always give the same numbers.
 * Runs inside odds.worker.ts so the page stays responsive.
 */

export const HAND_CATEGORIES: readonly HandCategory[] = [
  "high-card", "pair", "two-pair", "three-of-a-kind", "straight",
  "flush", "full-house", "four-of-a-kind", "straight-flush"
];

export const DEFAULT_ITERATIONS = 3_000;

const key = (card: Card) => `${card.rank}${card.suit}`;

function remainingDeck(known: readonly Card[]): Card[] {
  const used = new Set(known.map(key));
  return createDeck().filter((card) => !used.has(key(card)));
}

/** Draws `count` cards without replacement from `pool[0..limit)` by partial Fisher-Yates (mutates pool order). */
function draw(pool: Card[], count: number, random: () => number): Card[] {
  const drawn: Card[] = [];
  for (let index = 0; index < count; index += 1) {
    const pick = index + Math.floor(random() * (pool.length - index));
    [pool[index], pool[pick]] = [pool[pick]!, pool[index]!];
    drawn.push(pool[index]!);
  }
  return drawn;
}

function validate(cards: readonly Card[]) {
  if (new Set(cards.map(key)).size !== cards.length) throw new Error("Duplicate card in odds input");
}

/** Category of the best hand the cards make right now; works for 2 to 7 cards. */
export function currentCategory(cards: readonly Card[]): HandCategory {
  if (cards.length >= 5) return evaluateHand(cards).category;
  const counts = new Map<number, number>();
  for (const card of cards) counts.set(card.rank, (counts.get(card.rank) ?? 0) + 1);
  const sizes = [...counts.values()].sort((a, b) => b - a);
  if (sizes[0] === 4) return "four-of-a-kind";
  if (sizes[0] === 3) return "three-of-a-kind";
  if (sizes[0] === 2 && sizes[1] === 2) return "two-pair";
  if (sizes[0] === 2) return "pair";
  return "high-card";
}

export type SeatOddsInput = Readonly<{
  players: readonly Readonly<{ holeCards: readonly Card[]; folded: boolean }>[];
  board: readonly Card[];
  seed: number;
  iterations?: number;
}>;

/**
 * Each seat's share of the pot if the hand were run out to the river now, using every
 * seat's real hole cards. Ties split the share. Folded seats get 0.
 */
export function seatWinChances({ players, board, seed, iterations = DEFAULT_ITERATIONS }: SeatOddsInput): number[] {
  const live = players.map((player, index) => (player.folded ? -1 : index)).filter((index) => index >= 0);
  const shares = players.map(() => 0);
  if (live.length === 0) return shares;
  if (live.length === 1) { shares[live[0]!] = 1; return shares; }
  const known = [...board, ...live.flatMap((index) => players[index]!.holeCards)];
  validate(known);
  const pool = remainingDeck(known);
  const missing = 5 - board.length;
  const runs = missing === 0 ? 1 : iterations;
  const random = mulberry32(hashSeed(seed, `odds/seats/${board.length}`));
  for (let run = 0; run < runs; run += 1) {
    const fullBoard = [...board, ...draw(pool, missing, random)];
    let best: HandValue | null = null;
    let winners: number[] = [];
    for (const index of live) {
      const value = evaluateHand([...players[index]!.holeCards, ...fullBoard]);
      const order = best === null ? 1 : compareHandValues(value, best);
      if (order > 0) { best = value; winners = [index]; }
      else if (order === 0) winners.push(index);
    }
    for (const index of winners) shares[index]! += 1 / winners.length;
  }
  return shares.map((share) => share / runs);
}

export type HelperInput = Readonly<{
  hole: readonly Card[];
  board: readonly Card[];
  /** Opponents still in the hand; their cards are unknown to the helper. */
  opponents: number;
  seed: number;
  iterations?: number;
}>;

export type HelperResult = Readonly<{
  current: HandCategory;
  /** Chance that your best hand at the river is exactly this category. Sums to 1. */
  byRiver: Readonly<Record<HandCategory, number>>;
  win: number;
  tie: number;
  iterations: number;
}>;

/**
 * Odds for one player who sees only their own cards: what the hand may become by the
 * river, and how often it beats `opponents` random hands. Never looks at real opponent cards.
 */
export function helperOdds({ hole, board, opponents, seed, iterations = DEFAULT_ITERATIONS }: HelperInput): HelperResult {
  const known = [...hole, ...board];
  validate(known);
  if (hole.length !== 2) throw new Error("The helper needs exactly two hole cards");
  const pool = remainingDeck(known);
  const missing = 5 - board.length;
  const counts = Object.fromEntries(HAND_CATEGORIES.map((category) => [category, 0])) as Record<HandCategory, number>;
  const random = mulberry32(hashSeed(seed, `odds/helper/${board.length}/${opponents}`));
  let win = 0;
  let tie = 0;
  for (let run = 0; run < iterations; run += 1) {
    const drawn = draw(pool, missing + opponents * 2, random);
    const fullBoard = [...board, ...drawn.slice(0, missing)];
    const mine = evaluateHand([...hole, ...fullBoard]);
    counts[mine.category] += 1;
    let beaten = false;
    let tied = 0;
    for (let opponent = 0; opponent < opponents && !beaten; opponent += 1) {
      const start = missing + opponent * 2;
      const theirs = evaluateHand([drawn[start]!, drawn[start + 1]!, ...fullBoard]);
      const order = compareHandValues(mine, theirs);
      if (order < 0) beaten = true;
      else if (order === 0) tied += 1;
    }
    if (beaten) continue;
    if (tied === 0) win += 1;
    else tie += 1 / (tied + 1);
  }
  const byRiver = Object.fromEntries(HAND_CATEGORIES.map((category) => [category, counts[category] / iterations])) as Record<HandCategory, number>;
  return { current: currentCategory(known), byRiver, win: win / iterations, tie: tie / iterations, iterations };
}

/** Win chance (wins plus split shares) for each helper input, in order: one job for every decision of a hand. */
export function batchEquities(inputs: readonly HelperInput[]): number[] {
  return inputs.map((input) => {
    const result = helperOdds(input);
    return result.win + result.tie;
  });
}

/** Share of the final pot you must win for a call to break even: toCall / (pot + toCall). */
export function potOddsNeeded(pot: number, toCall: number): number {
  if (toCall <= 0) return 0;
  return toCall / (pot + toCall);
}
