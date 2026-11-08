import { mulberry32 } from "./seed.js";

export type Suit = "clubs" | "diamonds" | "hearts" | "spades";
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;
export type Card = Readonly<{ rank: Rank; suit: Suit }>;

const suits: Suit[] = ["clubs", "diamonds", "hearts", "spades"];
const ranks: Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

export function createDeck(): Card[] {
  return suits.flatMap((suit) => ranks.map((rank) => ({ rank, suit })));
}

export function shuffleDeck(deck: readonly Card[], seed: number): Card[] {
  const shuffled = [...deck];
  const random = mulberry32(seed);
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

export type HandCategory =
  | "high-card"
  | "pair"
  | "two-pair"
  | "three-of-a-kind"
  | "straight"
  | "flush"
  | "full-house"
  | "four-of-a-kind"
  | "straight-flush";

export type HandValue = Readonly<{
  category: HandCategory;
  score: number;
  tiebreakers: readonly number[];
}>;

function combinations(cards: readonly Card[], choose: number): Card[][] {
  if (choose === 0) return [[]];
  if (cards.length < choose) return [];
  const [first, ...rest] = cards;
  return [
    ...combinations(rest, choose - 1).map((combo) => [first, ...combo]),
    ...combinations(rest, choose)
  ];
}

function evaluateFive(cards: readonly Card[]): HandValue {
  const counts = new Map<number, number>();
  for (const card of cards) counts.set(card.rank, (counts.get(card.rank) ?? 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const orderedRanks = [...cards].map((card) => card.rank).sort((a, b) => b - a);
  const uniqueRanks = [...new Set(orderedRanks)];
  const straightHigh =
    uniqueRanks.length === 5 && uniqueRanks[0] - uniqueRanks[4] === 4
      ? uniqueRanks[0]
      : uniqueRanks.join(",") === "14,5,4,3,2"
        ? 5
        : undefined;
  const flush = cards.every((card) => card.suit === cards[0].suit);

  if (flush && straightHigh !== undefined) return { category: "straight-flush", score: 8, tiebreakers: [straightHigh] };
  if (groups[0][1] === 4) return { category: "four-of-a-kind", score: 7, tiebreakers: [groups[0][0], groups[1][0]] };
  if (groups[0][1] === 3 && groups[1][1] === 2) return { category: "full-house", score: 6, tiebreakers: [groups[0][0], groups[1][0]] };
  if (flush) return { category: "flush", score: 5, tiebreakers: orderedRanks };
  if (straightHigh !== undefined) return { category: "straight", score: 4, tiebreakers: [straightHigh] };
  if (groups[0][1] === 3) return { category: "three-of-a-kind", score: 3, tiebreakers: [groups[0][0], ...groups.slice(1).map(([rank]) => rank).sort((a, b) => b - a)] };
  if (groups[0][1] === 2 && groups[1][1] === 2) return { category: "two-pair", score: 2, tiebreakers: [Math.max(groups[0][0], groups[1][0]), Math.min(groups[0][0], groups[1][0]), groups[2][0]] };
  if (groups[0][1] === 2) return { category: "pair", score: 1, tiebreakers: [groups[0][0], ...groups.slice(1).map(([rank]) => rank).sort((a, b) => b - a)] };
  return { category: "high-card", score: 0, tiebreakers: orderedRanks };
}

export function compareHandValues(left: HandValue, right: HandValue): number {
  if (left.score !== right.score) return left.score - right.score;
  for (let index = 0; index < Math.max(left.tiebreakers.length, right.tiebreakers.length); index += 1) {
    const difference = (left.tiebreakers[index] ?? 0) - (right.tiebreakers[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

export function evaluateHand(cards: readonly Card[]): HandValue {
  if (cards.length < 5 || cards.length > 7) throw new Error("A poker hand needs between five and seven cards");
  return combinations(cards, 5)
    .map(evaluateFive)
    .reduce((best, current) => (compareHandValues(current, best) > 0 ? current : best));
}

export function cardLabel(card: Card): string {
  const rank = card.rank <= 10 ? String(card.rank) : ({ 11: "J", 12: "Q", 13: "K", 14: "A" } as const)[card.rank as 11 | 12 | 13 | 14];
  return `${rank}${card.suit[0].toUpperCase()}`;
}
