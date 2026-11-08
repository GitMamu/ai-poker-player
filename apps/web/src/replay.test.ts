import { describe, expect, it } from "vitest";
import {
  applyAction,
  createMultiwayGame,
  dealNextStreet,
  deserializeEvents,
  event,
  isBettingRoundComplete,
  legalActions,
  serializeEvents,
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
    expect(() => replayEvents([
      event("hand-started", { seed: Number.MAX_SAFE_INTEGER + 1, seatCount: 2 })
    ])).toThrow("hand-started");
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

  it("validates settlement claims against the reconstructed hand", () => {
    const start = event("hand-started", { seed: 42, seatCount: 2 });
    const fold = event("action", { playerId: "button", action: { type: "fold" } });
    const settled = event("settled", { winners: [1], payouts: [0, 3] });
    expect(replayEvents([start, fold, settled]).settlement?.payouts).toEqual([0, 3]);
    expect(() => replayEvents([start, settled])).toThrow("settlement before showdown");
    expect(() => replayEvents([start, fold, event("settled", { winners: [0], payouts: [3, 0] })]))
      .toThrow("settlement does not match");
    expect(() => replayEvents([start, fold, event("settled", {})])).toThrow("settlement does not match");
    expect(() => replayEvents([start, fold, settled, settled])).toThrow("event after settlement");
  });

  it("accepts an optional street marker only once after the corresponding deal", () => {
    const start = event("hand-started", { seed: 42, seatCount: 2 });
    const call = event("action", { playerId: "button", action: { type: "call", amount: 1 } });
    const check = event("action", { playerId: "seat-1", action: { type: "check" } });
    const flop = event("street-dealt", { street: "flop" });
    expect(replayEvents([start, call, check]).game.street).toBe("flop");
    expect(replayEvents([start, call, check, flop]).game.street).toBe("flop");
    expect(() => replayEvents([start, flop])).toThrow("street event does not match");
    expect(() => replayEvents([start, call, check, flop, flop])).toThrow("street event does not match");
  });

  it("preserves versioned odd-chip payouts for recorded and reconstructed settlements", () => {
    const makeEvents = (version: 1 | 2): GameEvent[] => {
      const entries: GameEvent[] = [event("hand-started", { seed: 22, seatCount: 3 }, version)];
      const actions = [
        ["button", { type: "call", amount: 2 }],
        ["seat-1", { type: "fold" }],
        ["seat-2", { type: "check" }],
        ["seat-2", { type: "check" }],
        ["button", { type: "check" }],
        ["seat-2", { type: "check" }],
        ["button", { type: "check" }],
        ["seat-2", { type: "check" }],
        ["button", { type: "check" }]
      ] as const;
      return [...entries, ...actions.map(([playerId, action]) => event("action", { playerId, action }, version))];
    };

    for (const [version, payouts] of [[1, [3, 0, 2]], [2, [2, 0, 3]]] as const) {
      const entries = makeEvents(version);
      expect(replayEvents(entries.slice(0, -1)).game.street).toBe("river");
      expect(replayEvents(entries).settlement?.payouts).toEqual(payouts);
      const recorded = event("settled", { winners: [0, 2], payouts }, version);
      const restored = deserializeEvents(serializeEvents([...entries, recorded]));
      expect(restored.eventSchemaVersion).toBe(version);
      expect(replayEvents(restored.events).settlement?.payouts).toEqual(payouts);
      const wrong = event("settled", { winners: [0, 2], payouts: version === 1 ? [2, 0, 3] : [3, 0, 2] }, version);
      expect(() => replayEvents([...entries, wrong])).toThrow("settlement does not match");
    }
    expect(() => replayEvents([...makeEvents(1), event("settled", { winners: [0, 2], payouts: [3, 0, 2] }, 2)]))
      .toThrow("mixed event version");
  });
});
