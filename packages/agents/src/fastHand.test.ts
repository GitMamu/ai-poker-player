import { describe, expect, it } from "vitest";
import { compareHandValues, createDeck, evaluateHand, mulberry32, type Card } from "@ai-poker/poker-engine";
import { fastHandScore } from "./fastHand.js";

function deal(random: () => number, count: number): Card[] {
  const deck = createDeck();
  for (let index = 0; index < count; index += 1) {
    const pick = index + Math.floor(random() * (deck.length - index));
    [deck[index], deck[pick]] = [deck[pick]!, deck[index]!];
  }
  return deck.slice(0, count);
}

const sign = (value: number) => Math.sign(value);

describe("fast hand score", () => {
  it("orders random 7-card hands exactly like the engine", () => {
    const random = mulberry32(20261203);
    for (let round = 0; round < 20_000; round += 1) {
      const shared = deal(random, 9); // two hole cards each plus a common board
      const board = shared.slice(4);
      const left = [...shared.slice(0, 2), ...board];
      const right = [...shared.slice(2, 4), ...board];
      expect(sign(fastHandScore(left) - fastHandScore(right)), `${JSON.stringify(left)} vs ${JSON.stringify(right)}`)
        .toBe(sign(compareHandValues(evaluateHand(left), evaluateHand(right))));
    }
  });

  it("orders random 5- and 6-card hands like the engine too", () => {
    const random = mulberry32(7);
    for (const size of [5, 6]) {
      for (let round = 0; round < 5_000; round += 1) {
        const left = deal(random, size);
        const right = deal(random, size);
        expect(sign(fastHandScore(left) - fastHandScore(right))).toBe(sign(compareHandValues(evaluateHand(left), evaluateHand(right))));
      }
    }
  });

  it("gets the edge cases right: the wheel, a straight flush, two trips, three pairs", () => {
    const card = (rank: number, suit: Card["suit"]) => ({ rank, suit }) as Card;
    const wheel = [card(14, "spades"), card(2, "hearts"), card(3, "clubs"), card(4, "diamonds"), card(5, "spades"), card(9, "hearts"), card(13, "clubs")];
    const sixHigh = [card(6, "spades"), card(2, "hearts"), card(3, "clubs"), card(4, "diamonds"), card(5, "spades"), card(9, "hearts"), card(13, "clubs")];
    const cases: Card[][] = [
      wheel, sixHigh,
      [card(9, "hearts"), card(10, "hearts"), card(11, "hearts"), card(12, "hearts"), card(13, "hearts"), card(14, "spades"), card(2, "clubs")],
      [card(9, "hearts"), card(9, "spades"), card(9, "clubs"), card(4, "hearts"), card(4, "spades"), card(4, "clubs"), card(2, "clubs")],
      [card(9, "hearts"), card(9, "spades"), card(4, "clubs"), card(4, "hearts"), card(2, "spades"), card(2, "clubs"), card(13, "clubs")]
    ];
    for (const left of cases) for (const right of cases) {
      expect(sign(fastHandScore(left) - fastHandScore(right))).toBe(sign(compareHandValues(evaluateHand(left), evaluateHand(right))));
    }
  });
});
