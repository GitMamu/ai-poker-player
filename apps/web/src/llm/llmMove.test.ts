import { describe, expect, it } from "vitest";
import { applyAction, createMultiwayGame, legalActions, type Action, type GameEvent } from "@ai-poker/poker-engine";
import { handHistory, llmMessages, moveFromAnswer } from "./llmMove.js";

const action = (move: Action): GameEvent => ({ eventSchemaVersion: 2, type: "action", payload: { playerId: "p", action: move } } as GameEvent);

describe("the language-model opponent's question and answer", () => {
  it("rebuilds the moves so far in players' words, through the deal of the flop", () => {
    let state = createMultiwayGame(7, 2);
    const call = legalActions(state).find((move) => move.type === "call")!;
    state = applyAction(state, call);
    const check = legalActions(state).find((move) => move.type === "check")!;
    const events = [action(call), action(check)];
    const lines = handHistory(7, 2, events);
    expect(lines).toEqual([`preflop: player ${createMultiwayGame(7, 2).currentPlayer + 1} call ${call.amount}`, expect.stringMatching(/^preflop: player \d check$/)]);
  });

  it("asks with the training prompt and only the seat's own cards", () => {
    const state = createMultiwayGame(3, 2);
    const [system, user] = llmMessages(state, state.currentPlayer, []);
    expect(system!.content).toMatch(/poker player/);
    expect(user!.content).toContain("Legal moves:");
    expect(user!.content).toContain("Moves so far: none.");
  });

  it("reads the move and the reason, and falls back to check or fold on a bad answer", () => {
    const legal: Action[] = [{ type: "fold" }, { type: "call", amount: 2 }, { type: "raise", amount: 4 }];
    expect(moveFromAnswer("Call 2\nCheap enough.", legal)).toEqual({ action: { type: "call", amount: 2 }, reason: "Cheap enough.", legal: true });
    expect(moveFromAnswer("Raise 4\nStrong.", legal).action.type).toBe("raise");
    expect(moveFromAnswer("<think>hmm", legal)).toEqual({ action: { type: "fold" }, reason: "", legal: false });
    expect(moveFromAnswer("no idea", [{ type: "check" }, { type: "raise", amount: 2 }]).action.type).toBe("check");
  });
});
