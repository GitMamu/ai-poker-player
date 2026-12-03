import { describe, expect, it } from "vitest";
import { createSearchAgent, defaultSearchSettings, type Agent, type BotReason } from "@ai-poker/agents";
import {
  applyAction, createMultiwayGame, dealNextStreet, event, isBettingRoundComplete, type GameEvent
} from "@ai-poker/poker-engine";
import { BUILT_IN_BOTS } from "./bots.js";
import { explainReason, readReason, reasonNumbers, reasonText, scoreDigits } from "./botReason.js";
import { LANGS, makeI18n } from "./i18n.js";
import { reviewHand } from "./review.js";

/** Plays a hand where every seat is the given bot, recorded the way the app records bot moves (reason included). */
function botHand(agent: Agent, seed: number, seatCount: number): GameEvent[] {
  const events: GameEvent[] = [event("hand-started", { seed, seatCount })];
  let game = createMultiwayGame(seed, seatCount);
  let rngState = seed;
  while (game.street !== "showdown") {
    const decision = agent({ state: game, playerIndex: game.currentPlayer, rngState });
    rngState = decision.rngState;
    events.push(event("action", {
      playerId: game.players[game.currentPlayer]!.id, actor: "bot", action: decision.action,
      ...(decision.reason ? { reason: decision.reason } : {})
    }));
    game = applyAction(game, decision.action);
    if (game.street !== "showdown" && isBettingRoundComplete(game)) {
      const before = game.street;
      game = dealNextStreet(game);
      if (game.street !== before) events.push(event("street-dealt", { street: game.street }));
    }
  }
  return events;
}

/**
 * Every bot decision from a spread of real hands, with its reason as read back from the stored events. The
 * Thinker no longer bluffs, so a bluffing Thinker (as the Reader plays against a player who folds a lot) is
 * added to reach its bluff sentence too.
 */
const sampleBots = [...BUILT_IN_BOTS, { agent: createSearchAgent({ ...defaultSearchSettings, bluffFrequency: 0.3 }) }];
const decisions = sampleBots.flatMap((bot) =>
  [2, 3, 6].flatMap((seats) => Array.from({ length: 12 }, (_, index) => reviewHand(botHand(bot.agent, 1000 + index * 7 + seats, seats))).flat()));

/** Numbers in a sentence, read the way the four languages write them (a decimal point or a decimal comma). */
function numbersIn(text: string): number[] {
  return [...text.matchAll(/\d+(?:[.,]\d+)?/g)].map((match) => Number(match[0].replace(",", ".")));
}

const all = (reason: BotReason, chosen: BotReason["wanted"]) => LANGS.map((lang) => {
  const t = makeI18n(lang);
  return explainReason(reasonText(reason, chosen, t.num), t.review.why).join(" ");
});

describe("why a bot moved", () => {
  it("is saved with every move of every built-in bot and read back unchanged", () => {
    expect(decisions.length).toBeGreaterThan(500);
    for (const decision of decisions) expect(decision.reason).toBeDefined();
    const rules = new Set(decisions.map((decision) => decision.reason!.rule));
    // The sample reaches every branch, so the explanation test below covers every sentence.
    expect([...rules].sort()).toEqual([
      "bluff", "check-call", "default", "equity-bluff", "equity-call", "equity-check", "equity-fold", "equity-raise",
      "medium", "random", "strong", "weak", "weak-facing-bet"
    ]);
  });

  it("only quotes numbers that are in the record, in every language", () => {
    for (const decision of decisions) {
      const allowed = reasonNumbers(decision.reason!);
      for (const text of all(decision.reason!, decision.action.type)) {
        for (const number of numbersIn(text)) expect(allowed, text).toContain(number);
      }
    }
  });

  it("would catch a sentence that quotes a number from somewhere else", () => {
    const reason = decisions.find((decision) => decision.reason!.rule === "strong")!.reason!;
    const forged = `${all(reason, "raise")[0]} It won 97% of the time.`;
    expect(numbersIn(forged).every((number) => reasonNumbers(reason).includes(number))).toBe(false);
  });

  it("says what the rule wanted, and what was played instead when that move was not allowed", () => {
    const reason: BotReason = { rule: "strong", wanted: "raise", strength: 0.8, facingBet: true, raiseThreshold: 0.62 };
    const t = makeI18n("en");
    expect(explainReason(reasonText(reason, "raise", t.num), t.review.why))
      .toEqual(["Its cards scored 80, at or above its raise line of 62.", "So it wanted to raise."]);
    expect(explainReason(reasonText(reason, "call", t.num), t.review.why).at(-1)).toBe("raise was not allowed here, so it played call.");
  });

  it("adds decimals when rounding would make two compared numbers look equal", () => {
    const close: BotReason = { rule: "medium", wanted: "call", strength: 0.619, facingBet: true, callThreshold: 0.35, raiseThreshold: 0.62 };
    expect(scoreDigits(close)).toBe(1);
    expect(explainReason(reasonText(close, "call", makeI18n("en").num), makeI18n("en").review.why)[0]).toContain("scored 61.9: at or above its call line of 35.0, under its raise line of 62.0");
    expect(scoreDigits({ ...close, strength: 0.5 })).toBe(0);
  });

  it("refuses stored reasons that are malformed or contradict their own rule, and drops unknown fields", () => {
    const good = { rule: "medium", wanted: "call", strength: 0.5, facingBet: true, callThreshold: 0.35, raiseThreshold: 0.62 };
    expect(readReason({ reason: { ...good, note: "trust me" } })).toEqual(good);
    expect(readReason({})).toBeUndefined();
    expect(readReason({ reason: { ...good, rule: "genius" } })).toBeUndefined();
    expect(readReason({ reason: { ...good, strength: 1.5 } })).toBeUndefined();
    expect(readReason({ reason: { ...good, strength: 0.9 } })).toBeUndefined(); // above the raise line is not "medium"
    expect(readReason({ reason: { ...good, raiseThreshold: undefined } })).toBeUndefined();
    expect(readReason({ reason: { rule: "random", wanted: "fold", facingBet: false } })).toBeUndefined();
  });

  it("is not given to a person's move even if the event carries one", () => {
    const events = botHand(BUILT_IN_BOTS[0]!.agent, 7, 2).map((entry) => {
      if (entry.type !== "action") return entry;
      const { actor: _actor, ...rest } = entry.payload as Record<string, unknown>;
      return { ...entry, payload: rest };
    });
    expect(reviewHand(events).every((decision) => decision.reason === undefined)).toBe(true);
  });
});
