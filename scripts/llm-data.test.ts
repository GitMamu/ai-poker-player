import { describe, expect, it } from "vitest";
import { resolveBot } from "../apps/web/src/bots.js";
import { buildExamples, equityReason, LLM_DATA_OPPONENTS, LLM_DATA_SEED } from "./llm-data.js";
import type { CoachedDecision } from "../apps/web/src/coach.js";
import { answerKeepsToNumbers, cleanChatReply, cleanTalk, splitAnswer, TALK_LINES, TALK_PREFIX } from "../apps/web/src/llm/tasks.js";
import { buildChatExamples, buildCoachExamples, buildExplainExamples, decisionAnswer, explainAnswer } from "./llm-tasks-data.js";
import { currentChampion, loadHall, memberAgent } from "./promotion.js";

describe("llm-data", () => {
  const opponents = LLM_DATA_OPPONENTS.map((id) => (id === "self" ? ("self" as const) : resolveBot({ id }).agent));
  const built = buildExamples(memberAgent(currentChampion(loadHall())), opponents, 24, LLM_DATA_SEED);
  const all = [...built.train, ...built.heldOut];

  it("holds every fifth hand out and counts every example's reason once", () => {
    expect(built.train.length).toBeGreaterThan(0);
    expect(built.heldOut.length).toBeGreaterThan(0);
    expect(built.reasons.equity + built.reasons.fallback).toBe(all.length);
    expect(built.reasons.equity).toBeGreaterThan(0);
  });

  it("answers only with a move the prompt lists as legal", () => {
    for (const example of all) {
      const legal = example.messages[1]!.content.match(/Legal moves: (.*)\./)![1]!.toLowerCase().split(", ");
      expect(legal).toContain(example.messages[2]!.content.split("\n")[0]!.toLowerCase());
    }
  });

  it("calls an opening bet a bet, and a bet into a bet a raise", () => {
    const answers = all.map((example) => example.messages[2]!.content.split(" ")[0]);
    expect(answers).toContain("Bet");
    expect(answers).toContain("Raise");
  });

  it("gives an equity reason only when its numbers agree with the move", () => {
    // A call needs 2 / (6 + 2) = 25%.
    expect(equityReason({ type: "call", amount: 2 }, "pair", 0.6, 6, 2)).toContain("more than the 25% a call needs");
    expect(equityReason({ type: "call", amount: 2 }, "high-card", 0.2, 6, 2)).toBeNull();
    expect(equityReason({ type: "fold" }, "high-card", 0.2, 6, 2)).toContain("less than the 25% a call needs");
    expect(equityReason({ type: "fold" }, "pair", 0.6, 6, 2)).toBeNull();
    expect(equityReason({ type: "raise", amount: 4 }, "pair", 0.7, 6, 2)).toContain("strong enough");
    expect(equityReason({ type: "raise", amount: 4 }, "high-card", 0.3, 6, 2)).toBeNull();
    expect(equityReason({ type: "check" }, "high-card", 0.3, 6, 0)).toContain("free card");
    expect(equityReason({ type: "check" }, "two-pair", 0.8, 6, 0)).toBeNull();
  });
});

describe("llm-data version 2", () => {
  const champion = memberAgent(currentChampion(loadHall()));
  const opponents = LLM_DATA_OPPONENTS.map((id) => (id === "self" ? ("self" as const) : resolveBot({ id }).agent));
  const moves = buildExamples(champion, opponents, 12, LLM_DATA_SEED, true);
  const bots = ["search", "probability", "random"].map((id) => ({ label: resolveBot({ id }).label, agent: resolveBot({ id }).agent }))
    .concat({ label: "Grandmaster", agent: champion });
  const explain = buildExplainExamples(bots, 20, LLM_DATA_SEED + 1_000_000);
  const coach = buildCoachExamples([resolveBot({ id: "random" }).agent, resolveBot({ id: "check-call" }).agent],
    [resolveBot({ id: "probability" }).agent], 20, LLM_DATA_SEED + 2_000_000);
  const chat = buildChatExamples(30, LLM_DATA_SEED + 3_000_000);
  const all = (split: { train: { messages: { content: string }[] }[]; heldOut: { messages: { content: string }[] }[] }) =>
    [...split.train, ...split.heldOut];

  it("ends every move answer with one line of table talk that names no card", () => {
    for (const example of all(moves)) {
      const answer = splitAnswer(example.messages[2]!.content);
      expect(answer.talk).not.toBe("");
      expect(answer.reason).not.toContain(TALK_PREFIX.trim());
    }
    for (const lines of Object.values(TALK_LINES)) for (const line of lines) expect(cleanTalk(line)).toBe(line);
  });

  it("uses no number in an answer that its question does not have", () => {
    for (const split of [explain, coach, chat]) {
      expect(split.train.length).toBeGreaterThan(0);
      for (const example of all(split)) {
        const question = example.messages.slice(0, -1).map((message) => message.content).join("\n");
        expect(answerKeepsToNumbers(example.messages.at(-1)!.content, question)).toBe(true);
      }
    }
  });

  it("explains the Thinker with its chance to win and the neural net with its preference", () => {
    const prompts = all(explain).map((example) => example.messages[1]!.content);
    expect(prompts.some((text) => text.startsWith("Bot: Thinker.") && text.includes("chance to win"))).toBe(true);
    expect(prompts.some((text) => text.startsWith("Bot: Grandmaster.") && text.includes("trained strategy"))).toBe(true);
  });

  it("never shows another player's cards in a chat, an explanation or a hand record", () => {
    const card = /\b(10|[2-9JQKA])[HDCS]\b/;
    for (const example of [...all(explain), ...all(chat), ...all(coach)]) expect(example.messages[1]!.content).not.toMatch(card);
  });

  it("answers coach questions from the hand record, with a verdict for a mistake", () => {
    const answers = all(coach).map((example) => example.messages[2]!.content);
    expect(answers.some((text) => /mistake|too careful|gave the pot away/.test(text))).toBe(true);
    expect(answers.some((text) => text.startsWith("Pot odds compare"))).toBe(true);
  });

  it("explains a decision the way the coach judged it", () => {
    const decision = { street: "turn", action: { type: "call", amount: 2 }, pot: 6, toCall: 2 } as const;
    const base = { decision, equity: 0.15, needed: 0.25, freeFold: false } as unknown as CoachedDecision;
    expect(decisionAnswer({ ...base, verdict: "mistake", chipsLost: 0.8 })).toBe(
      "Your turn call was a mistake: you win only 15% of the time, but the call needed 25%. Folding would have saved about 0.8 chips on average.");
    expect(explainAnswer({ bot: "Thinker", street: "preflop", move: "fold", pot: 6, toCall: 2, equity: 0.2 }, 1)).toContain("less than the 25%");
  });

  it("data version 3: chat covers many intents and languages, and every reply passes the game's filter as written", () => {
    const chat = buildChatExamples(4_000, LLM_DATA_SEED + 3_000_000);
    const all = [...chat.train, ...chat.heldOut];
    const replies = new Set(all.map((example) => example.messages[2]!.content));
    for (const reply of replies) expect(cleanChatReply(reply)).toBe(reply);
    const said = all.map((example) => example.messages[1]!.content);
    expect(said.some((text) => /zeig deine karten/i.test(text))).toBe(true);
    expect(said.some((text) => /tell me a joke/i.test(text))).toBe(true);
    expect(new Set(said).size).toBeGreaterThan(150);
  });
});
