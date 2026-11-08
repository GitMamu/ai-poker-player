export type Suit = "clubs" | "diamonds" | "hearts" | "spades";
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;
export type Card = Readonly<{
    rank: Rank;
    suit: Suit;
}>;
export declare function createDeck(): Card[];
export declare function shuffleDeck(deck: readonly Card[], seed: number): Card[];
export type HandCategory = "high-card" | "pair" | "two-pair" | "three-of-a-kind" | "straight" | "flush" | "full-house" | "four-of-a-kind" | "straight-flush";
export type HandValue = Readonly<{
    category: HandCategory;
    score: number;
    tiebreakers: readonly number[];
}>;
export declare function compareHandValues(left: HandValue, right: HandValue): number;
export declare function evaluateHand(cards: readonly Card[]): HandValue;
export declare function cardLabel(card: Card): string;
