import { describe, expect, it } from "vitest";
import { evaluateHand, type Card } from "./cards.js";

const c = (rank: Card["rank"], suit: Card["suit"]): Card => ({ rank, suit });

describe("hand evaluation", () => {
  it("recognizes a wheel straight", () => {
    const value = evaluateHand([c(14, "spades"), c(2, "clubs"), c(3, "diamonds"), c(4, "hearts"), c(5, "spades")]);
    expect(value.category).toBe("straight");
    expect(value.tiebreakers).toEqual([5]);
  });

  it("chooses the best five cards from seven", () => {
    const value = evaluateHand([
      c(14, "spades"), c(14, "clubs"), c(10, "hearts"), c(10, "clubs"),
      c(10, "diamonds"), c(2, "spades"), c(3, "spades")
    ]);
    expect(value.category).toBe("full-house");
    expect(value.tiebreakers).toEqual([10, 14]);
  });
});
