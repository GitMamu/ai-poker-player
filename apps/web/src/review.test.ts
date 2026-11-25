import { describe, expect, it } from "vitest";
import {
  applyAction,
  createMultiwayGame,
  dealNextStreet,
  event,
  isBettingRoundComplete,
  legalActions,
  type Action,
  type GameEvent
} from "@ai-poker/poker-engine";
import { potOddsNeeded } from "./odds.js";
import { decisionAt, reviewHand } from "./review.js";

/** Plays a hand with a scripted chooser and records it the way the app does. */
function playHand(seed: number, seatCount: number, choose: (actions: readonly Action[], turn: number) => Action,
  bots: ReadonlySet<number> = new Set()): GameEvent[] {
  const events: GameEvent[] = [event("hand-started", { seed, seatCount })];
  let game = createMultiwayGame(seed, seatCount);
  let turn = 0;
  while (game.street !== "showdown") {
    const action = choose(legalActions(game), turn);
    const playerId = game.players[game.currentPlayer]!.id;
    const actor = bots.has(game.currentPlayer) ? { actor: "bot" } : {};
    game = applyAction(game, action);
    events.push(event("action", { playerId, ...actor, action }));
    turn += 1;
    if (game.street !== "showdown" && isBettingRoundComplete(game)) {
      const before = game.street;
      game = dealNextStreet(game);
      if (game.street !== before) events.push(event("street-dealt", { street: game.street }));
    }
  }
  return events;
}

const checkOrCall = (actions: readonly Action[]) =>
  actions.find((action) => action.type === "check") ?? actions.find((action) => action.type === "call") ?? actions[0]!;

describe("hand review", () => {
  it("lists one record per player action, in order, with the street each was taken on", () => {
    const events = playHand(42, 2, checkOrCall);
    const actions = events.filter((entry) => entry.type === "action");
    const records = reviewHand(events);

    expect(records).toHaveLength(actions.length);
    expect(records.map((record) => record.eventIndex)).toEqual(
      events.flatMap((entry, index) => (entry.type === "action" ? [index] : []))
    );
    expect(records[0]!.street).toBe("preflop");
    expect(records.at(-1)!.street).toBe("river");
    const order = ["preflop", "flop", "turn", "river"];
    const streets = records.map((record) => order.indexOf(record.street));
    expect(streets).toEqual([...streets].sort((a, b) => a - b));
  });

  it("records the pot, the cost of a call, and the pot odds a call needs", () => {
    const records = reviewHand(playHand(42, 2, checkOrCall));
    const first = records[0]!;

    // Heads-up, the button posts the small blind and acts first: it owes the other half of the big blind.
    expect(first.toCall).toBeGreaterThan(0);
    expect(first.action).toEqual({ type: "call", amount: first.toCall });
    expect(first.potOddsNeeded).toBeCloseTo(potOddsNeeded(first.pot, first.toCall), 12);
    expect(first.potOddsNeeded).toBeGreaterThan(0);
    expect(first.potOddsNeeded).toBeLessThan(1);
    // A free check needs no equity at all.
    const free = records.find((record) => record.action.type === "check")!;
    expect(free.toCall).toBe(0);
    expect(free.potOddsNeeded).toBe(0);
  });

  it("shows the acting player's own cards and only the board that was visible then", () => {
    const records = reviewHand(playHand(42, 2, checkOrCall));
    const boardSizes = { preflop: 0, flop: 3, turn: 4, river: 5 } as const;
    for (const record of records) {
      expect(record.holeCards).toHaveLength(2);
      expect(record.board).toHaveLength(boardSizes[record.street as keyof typeof boardSizes]);
    }
    const actedPreflop = records.filter((record) => record.street === "preflop").map((record) => record.playerIndex);
    expect(new Set(actedPreflop).size).toBe(2);
  });

  it("counts the opponents still in the hand and marks bot decisions", () => {
    const foldsFirst = (actions: readonly Action[], turn: number) =>
      turn === 0 ? actions.find((action) => action.type === "fold")! : checkOrCall(actions);
    const records = reviewHand(playHand(7, 4, foldsFirst, new Set([1])));

    expect(records[0]!.opponents).toBe(3);
    expect(records[0]!.action.type).toBe("fold");
    // Nobody who folded counts as an opponent later in the hand.
    expect(records[1]!.opponents).toBe(2);
    expect(records.some((record) => record.actor === "bot")).toBe(true);
    expect(records.some((record) => record.actor === "human")).toBe(true);
  });

  it("is deterministic: the same events give the same records", () => {
    const events = playHand(99, 3, checkOrCall);
    expect(reviewHand(events)).toEqual(reviewHand(events));
  });

  it("returns an empty list for a hand with no actions yet", () => {
    expect(reviewHand([event("hand-started", { seed: 1, seatCount: 2 })])).toEqual([]);
  });

  it("drops an action whose amount is not a legal amount, like the engine does", () => {
    const events = playHand(42, 2, checkOrCall);
    const tampered = events.map((entry, index) => index === 1
      ? event("action", { playerId: (entry.payload as { playerId: string }).playerId, action: { type: "call", amount: 999 } })
      : entry);
    expect(reviewHand(tampered)).toEqual([]);
  });

  it("drops an action recorded under a different schema version", () => {
    const events = playHand(42, 2, checkOrCall);
    const mixed = events.map((entry, index) => index === 2 ? { ...entry, eventSchemaVersion: 1 as const } : entry);
    expect(reviewHand(mixed)).toHaveLength(1);
  });

  it("finds the decision shown at a replay position, and none for other steps", () => {
    const events = playHand(42, 2, checkOrCall);
    const decisions = reviewHand(events);
    expect(decisionAt(decisions, 1)).toBeUndefined();
    expect(decisionAt(decisions, 2)).toBe(decisions[0]);
    const streetStep = events.findIndex((entry) => entry.type === "street-dealt") + 1;
    expect(decisionAt(decisions, streetStep)).toBeUndefined();
  });

  it("keeps the decisions before a damaged event instead of failing", () => {
    const events = playHand(42, 2, checkOrCall);
    const damaged = [...events.slice(0, 3), event("action", { playerId: "nobody", action: { type: "fold" } })];
    const records = reviewHand(damaged);
    expect(records).toHaveLength(2);
  });
});
