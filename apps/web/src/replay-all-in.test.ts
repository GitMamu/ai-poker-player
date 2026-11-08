import { describe, expect, it, vi } from "vitest";

vi.mock("@ai-poker/poker-engine", async (importOriginal) => {
  const engine = await importOriginal<typeof import("@ai-poker/poker-engine")>();
  return {
    ...engine,
    createMultiwayGame: (seed: number, seatCount: number) => engine.createMultiwayGame(seed, seatCount, 3)
  };
});

import { event } from "@ai-poker/poker-engine";
import { replayEvents } from "./replay.js";

describe("all-in replay", () => {
  it("reconstructs an automatic board runout and settles the hand", () => {
    const events = [
      event("hand-started", { seed: 28, seatCount: 2 }),
      event("action", { playerId: "button", action: { type: "call", amount: 1 } }),
      event("action", { playerId: "seat-1", action: { type: "raise", amount: 1 } }),
      event("action", { playerId: "button", action: { type: "call", amount: 1 } }),
      event("street-dealt", { street: "flop" }),
      event("street-dealt", { street: "turn" }),
      event("street-dealt", { street: "river" }),
      event("street-dealt", { street: "showdown" })
    ];
    const result = replayEvents(events);
    expect(result.game.street).toBe("showdown");
    expect(result.game.board).toHaveLength(5);
    expect(result.settlement?.payouts.reduce((sum, amount) => sum + amount, 0)).toBe(6);
    expect(result.game.players.reduce((sum, player) => sum + player.stack, 0)).toBe(6);
  });
});
