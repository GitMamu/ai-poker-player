import { describe, expect, it } from "vitest";
import {
  applyAction,
  createMultiwayGame,
  dealNextStreet,
  event,
  isBettingRoundComplete,
  legalActions,
  type GameEvent
} from "@ai-poker/poker-engine";
import { replayEvents } from "./replay.js";

describe("browser replay reconstruction", () => {
  it("reconstructs a completed hand and applies its settlement exactly once", () => {
    const seed = 42;
    const seatCount = 2;
    const events: GameEvent[] = [event("hand-started", { seed, seatCount })];
    let game = createMultiwayGame(seed, seatCount);

    while (game.street !== "showdown") {
      const actions = legalActions(game);
      const action = actions.find((candidate) => candidate.type === "check")
        ?? actions.find((candidate) => candidate.type === "call")
        ?? actions[0]!;
      const playerId = game.players[game.currentPlayer]!.id;
      game = applyAction(game, action);
      events.push(event("action", { playerId, action }));
      if (game.street !== "showdown" && isBettingRoundComplete(game)) {
        game = dealNextStreet(game);
      }
    }

    const result = replayEvents(events);

    expect(result.game.street).toBe("showdown");
    expect(result.settlement).not.toBeNull();
    expect(result.settlement!.payouts.reduce((sum, amount) => sum + amount, 0))
      .toBe(result.game.pot);
    expect(result.game.players.map((player) => player.stack))
      .toEqual(game.players.map((player, index) => player.stack + (result.settlement!.payouts[index] ?? 0)));
  });

  it("rejects actions attributed to the wrong player", () => {
    const game = createMultiwayGame(42, 2);
    const action = legalActions(game)[0]!;
    expect(() => replayEvents([
      event("hand-started", { seed: 42, seatCount: 2 }),
      event("action", { playerId: "not-current", action })
    ])).toThrow("does not match the current player");
  });

  it("rejects malformed or unsupported replay events", () => {
    expect(() => replayEvents([
      event("action", { playerId: "button", action: { type: "fold" } }),
      event("hand-started", { seed: 42, seatCount: 2 })
    ])).toThrow("begin with a hand-started");
    expect(() => replayEvents([
      event("hand-started", { seed: 42, seatCount: 2 }),
      event("action", { playerId: "button" })
    ])).toThrow("invalid action event");
    expect(() => replayEvents([
      event("hand-started", { seed: 42, seatCount: 2 }),
      event("unexpected", {})
    ])).toThrow("unsupported event type");
  });

  it("settles an uncontested fold without dealing community cards", () => {
    const result = replayEvents([
      event("hand-started", { seed: 42, seatCount: 2 }),
      event("action", { playerId: "button", action: { type: "fold" } })
    ]);

    expect(result.game.street).toBe("showdown");
    expect(result.game.board).toHaveLength(0);
    expect(result.settlement?.payouts).toEqual([0, 3]);
    expect(result.game.players.reduce((sum, player) => sum + player.stack, 0)).toBe(400);
  });
});
