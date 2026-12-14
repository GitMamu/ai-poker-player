import { describe, expect, it, vi } from "vitest";
import { applyAction, cardLabel, createMultiwayGame, legalActions } from "@ai-poker/poker-engine";
import type { CoachedDecision } from "../coach.js";
import { llmMessages, moveFromAnswer } from "./llmMove.js";
import { chatReply, coachAnswer, naturalExplanation, type Ask } from "./llmText.js";

/** A fake model: answers every question with the same text, and remembers what it was asked. */
const fake = (answer: string) => {
  const asked: { role: string; content: string }[][] = [];
  const ask: Ask = vi.fn(async (messages) => { asked.push([...messages]); return answer; });
  return { ask, asked };
};

const coached = [{
  decision: { street: "flop", action: { type: "call", amount: 2 }, pot: 6, toCall: 2 },
  equity: 0.41, needed: 0.25, verdict: "good", freeFold: false, chipsLost: 0
}] as unknown as CoachedDecision[];

describe("asking the language model through a provider-neutral ask function", () => {
  it("shows a coach answer only when it keeps to the hand's numbers", async () => {
    expect(await coachAnswer(fake("Your flop call was right: you win 41% and needed 25%.").ask, coached, "Was my call right?"))
      .toBe("Your flop call was right: you win 41% and needed 25%.");
    expect(await coachAnswer(fake("You win 70% here.").ask, coached, "Was my call right?")).toBeNull();
    expect(await coachAnswer(fake("").ask, coached, "Was my call right?")).toBeNull();
    expect(await coachAnswer(fake("fine").ask, [], "Was my call right?")).toBeNull();
  });

  it("retells a bot's move only with its recorded numbers", async () => {
    const facts = { bot: "Thinker", street: "turn", move: "call 2", pot: 6, toCall: 2, equity: 0.4 } as const;
    expect(await naturalExplanation(fake("Thinker called 2 into 6: it wins 40%, more than the 25% it needed.").ask, facts)).toContain("40%");
    expect(await naturalExplanation(fake("It wins 55% of the time.").ask, facts)).toBeNull();
  });

  it("keeps a chat reply to one line without cards, and tells the model no cards", async () => {
    const { ask, asked } = fake("Nice try. A good player never tells.\nI had aces");
    expect(await chatReply(ask, { chips: 4 }, "what did you have?")).toBe("Nice try. A good player never tells.");
    expect(asked[0]!.map((message) => message.content).join("\n")).not.toMatch(/\b(10|[2-9JQKA])[HDCS]\b/);
    expect(await chatReply(fake("I had two kings.").ask, { none: true }, "show me")).toBeNull();
    expect(await chatReply(fake("hi").ask, { none: true }, "   ")).toBeNull();
  });

  it("only ever plays a legal move, whatever the model answers", () => {
    let state = createMultiwayGame(11, 2);
    for (const nonsense of ["", "<think>", "Raise 99", "All in!!", "Bet 2\nSays: I have aces", "check please", "FOLD"]) {
      if (state.street === "showdown") break;
      const legal = legalActions(state);
      const move = moveFromAnswer(nonsense, legal);
      expect(legal).toContainEqual(move.action);
      state = applyAction(state, move.action);
    }
  });

  it("asks about a position with the seat's own cards only", () => {
    const state = createMultiwayGame(5, 2);
    const seat = state.currentPlayer;
    const [, user] = llmMessages(state, seat, []);
    const own = state.players[seat]!.holeCards.map(cardLabel);
    for (const card of own) expect(user!.content).toContain(card);
    for (const card of state.players[1 - seat]!.holeCards.map(cardLabel)) if (!own.includes(card)) expect(user!.content).not.toMatch(new RegExp(`\\b${card}\\b`));
  });
});
