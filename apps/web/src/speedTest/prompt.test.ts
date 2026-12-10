import { describe, expect, it } from "vitest";
import { cardLabel, legalActions } from "@ai-poker/poker-engine";
import { describeSeat, parseMove, playTo, speedTestPosition } from "./prompt";

describe("speed test position", () => {
  it("is a flop decision facing a bet", () => {
    const position = speedTestPosition();
    expect(position.state.street).toBe("flop");
    expect(position.state.board).toHaveLength(3);
    expect(legalActions(position.state, position.seat).map((action) => action.type)).toEqual(["fold", "call", "raise"]);
    expect(position.history).toHaveLength(3);
  });

  it("never shows the other player's cards", () => {
    const position = speedTestPosition();
    const text = describeSeat(position);
    const mine = position.state.players[position.seat].holeCards.map(cardLabel);
    const theirs = position.state.players[1 - position.seat].holeCards.map(cardLabel);
    for (const card of mine) expect(text).toContain(card);
    for (const card of theirs) expect(text).not.toMatch(new RegExp(`\\b${card}\\b`));
  });

  it("lists the legal moves and the cost to call", () => {
    const text = describeSeat(speedTestPosition());
    expect(text).toContain("Legal moves: fold, call 2, raise 4.");
    expect(text).toContain("Cost to call: 2.");
    expect(text).toContain("flop: player 2 bet 2.");
  });

  it("refuses moves that are not legal", () => {
    expect(() => playTo(1, ["check"])).toThrow("check is not legal here");
  });
});

describe("parseMove", () => {
  const legal = legalActions(speedTestPosition().state);

  it("reads the first move word", () => {
    expect(parseMove("Call\nI have a draw.", legal)).toEqual({ type: "call", amount: 2 });
    expect(parseMove("I will raise here, then call if needed.", legal)?.type).toBe("raise");
    expect(parseMove("I won't fold, I call.", legal)?.type).toBe("fold");
  });

  it("accepts common word forms and reads only the first line", () => {
    expect(parseMove("Raising: strong draw.", legal)?.type).toBe("raise");
    expect(parseMove("Calls", legal)?.type).toBe("call");
    expect(parseMove("I'll fold.", legal)?.type).toBe("fold");
    expect(parseMove("I think so.\nCall.", legal)).toBeNull();
  });

  it("treats bet as raise", () => {
    expect(parseMove("Bet.", legal)?.type).toBe("raise");
  });

  it("returns null for an unreadable or illegal answer", () => {
    expect(parseMove("Hmm, tough spot.", legal)).toBeNull();
    expect(parseMove("Check.", legal)).toBeNull();
    expect(parseMove("Recalling the odds…", legal)).toBeNull();
  });
});
