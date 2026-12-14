import { describe, expect, it } from "vitest";
import type { CoachedDecision } from "../coach.js";
import {
  answerKeepsToNumbers,
  chatMessages,
  cleanChatReply,
  cleanTalk,
  coachLine,
  coachMessages,
  explainFacts,
  explainPrompt,
  numbersIn,
  splitAnswer
} from "./tasks.js";

type Over = Omit<Partial<CoachedDecision>, "decision"> & { decision: Partial<CoachedDecision["decision"]> };
const coached = ({ decision, ...over }: Over): CoachedDecision => ({
  equity: 0.41, needed: 0.25, verdict: "good", freeFold: false, chipsLost: 0, ...over,
  decision: { ...{ street: "flop", action: { type: "call", amount: 2 }, pot: 6, toCall: 2 }, ...decision }
}) as unknown as CoachedDecision;

describe("the language model's other jobs", () => {
  it("splits a move answer into move, reason and talk, wherever the talk line is", () => {
    expect(splitAnswer("Raise 4\nStrong hand.\nSays: Make it more.")).toEqual({ moveLine: "Raise 4", reason: "Strong hand.", talk: "Make it more." });
    expect(splitAnswer("Check\nsays: \"Your turn.\"\nFree card.")).toEqual({ moveLine: "Check", reason: "Free card.", talk: "Your turn." });
    expect(splitAnswer("")).toEqual({ moveLine: "", reason: "", talk: "" });
  });

  it("drops talk that names a card, a made hand or a number, or runs too long", () => {
    expect(cleanTalk("I'll call.")).toBe("I'll call.");
    for (const leak of ["I have the ace", "nice pair", "flush draw!", "I hold KD", "I hold 10h", "80% to win", "x".repeat(141)]) expect(cleanTalk(leak)).toBe("");
    expect(cleanChatReply("A good player never tells.\nI had two jacks")).toBe("A good player never tells.");
  });

  it("accepts an answer only when every number in it is in the question", () => {
    expect([...numbersIn("Call 2: 41% beats 25%, about 1.5 chips")]).toEqual([2, 41, 25, 1.5]);
    expect(answerKeepsToNumbers("You win 41%, a call needed 25%.", "Chance to win 41%. A call needed 25%.")).toBe(true);
    expect(answerKeepsToNumbers("You win 45%.", "Chance to win 41%.")).toBe(false);
    expect(answerKeepsToNumbers("No numbers at all.", "Pot: 6.")).toBe(true);
  });

  it("writes one hand-record line per decision from the coach's numbers", () => {
    expect(coachLine(coached({ decision: {} }), 0)).toBe("1. flop: you called 2 into a pot of 6. Chance to win 41%. A call needed 25%. Verdict: good.");
    expect(coachLine(coached({ verdict: "mistake", chipsLost: 1.26, equity: 0.6, decision: { action: { type: "fold" } } }), 1))
      .toBe("2. flop: you folded facing 2 into a pot of 6. Chance to win 60%. A call needed 25%. Verdict: mistake, about 1.3 chips lost on average.");
    expect(coachLine(coached({ verdict: "bluff", equity: 0.2, decision: { action: { type: "raise", amount: 2 }, toCall: 0 } }), 2))
      .toBe("3. flop: you bet 2 into a pot of 6. Chance to win 20%. Verdict: a bluff.");
    const [, user] = coachMessages([coached({ decision: {} })], "  Was my   call right? ");
    expect(user!.content).toMatch(/^Hand record:\n1\. flop/);
    expect(user!.content.endsWith("Question: Was my call right?")).toBe(true);
  });

  it("gives the explanation only the numbers the bot recorded", () => {
    const thinker = explainFacts("Thinker", "turn", "call 2", 6, 2, { rule: "equity-call", wanted: "call", facingBet: true, equity: 0.4 });
    expect(explainPrompt(thinker)).toBe("Bot: Thinker.\nStreet: turn. Move: call 2.\nPot: 6. Cost to call: 2.\n" +
      "A call must win 25% of the time to break even.\nIts chance to win against a random hand: 40%.\nExplain the move.");
    const net = explainFacts("Grandmaster", "flop", "bet 2", 4, 0, { rule: "network", wanted: "raise", facingBet: false, callShare: 0.3, raiseShare: 0.7 });
    expect(explainPrompt(net)).toContain("Its trained strategy picks this move 70% of the time here.");
    expect(explainPrompt(net)).not.toContain("A call must win");
    expect(explainPrompt(explainFacts("Caller", "river", "check", 8, 0))).not.toMatch(/chance to win|strategy/);
  });

  it("tells the chat only how the last hand went, never anyone's cards", () => {
    const [, won] = chatMessages({ chips: 6 }, "nice hand");
    expect(won!.content).toBe('You won the last hand (6 chips).\nThe other player says: "nice hand"\nReply with one short line.');
    expect(chatMessages({ chips: -3 }, "gg")[1]!.content).toContain("You lost the last hand (3 chips).");
    expect(chatMessages({ none: true }, "x".repeat(500))[1]!.content.length).toBeLessThan(320);
  });
});
