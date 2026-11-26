import { describe, expect, it } from "vitest";
import {
  applyAction, createMultiwayGame, dealNextStreet, isBettingRoundComplete, legalActions, showdown, type Action, type GameState
} from "@ai-poker/poker-engine";
import { BUILT_IN_BOTS } from "./bots.js";
import { coachDecision, VERDICT_MARGIN } from "./coach.js";
import { currentCategory, helperOdds, potOddsNeeded } from "./odds.js";
import {
  LESSONS, LESSON_KEY, LESSON_SEATS, LESSON_VERSION, clearProgress, findLesson, lessonFacts, loadProgress, markLessonDone, mergeProgress,
  saveProgress
} from "./tutorial.js";

const bot = (id: string) => BUILT_IN_BOTS.find((entry) => entry.id === id)!.agent;
const lesson = (id: string) => findLesson(id)!;
const callOrCheck = (game: GameState): Action => legalActions(game).find((a) => a.type === "call") ?? legalActions(game).find((a) => a.type === "check")!;
const advance = (game: GameState): GameState => {
  while (game.street !== "showdown" && isBettingRoundComplete(game)) game = dealNextStreet(game);
  return game;
};
function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key)
  };
}

describe("lessons", () => {
  it("are four hands against built-in bots, heads-up, each with its own seed", () => {
    expect(LESSONS.map((entry) => entry.id)).toEqual(["buttons", "rankings", "odds", "bluff"]);
    expect(new Set(LESSONS.map((entry) => entry.seed)).size).toBe(LESSONS.length);
    for (const entry of LESSONS) expect(BUILT_IN_BOTS.some((candidate) => candidate.id === entry.opponentId), entry.id).toBe(true);
    expect(LESSON_SEATS).toBe(2);
    expect(findLesson("odds")).toBe(LESSONS[2]);
    expect(findLesson("nope")).toBeUndefined();
  });
});

/**
 * The seeds were chosen so each hand shows its idea. If the engine or a bot changes and one of these fails,
 * choose a new seed for that lesson (the search is a few lines: deal, play the first moves, check the idea).
 */
describe("each lesson's hand shows its idea", () => {
  it("rankings: calling down against the Caller you make a full house and win with it", () => {
    const { seed } = lesson("rankings");
    let game = createMultiwayGame(seed, LESSON_SEATS);
    let rng: number = seed;
    while (game.street !== "showdown") {
      if (game.currentPlayer === 0) game = applyAction(game, callOrCheck(game));
      else {
        const decision = bot("check-call")({ state: game, playerIndex: 1, rngState: rng });
        rng = decision.rngState;
        game = applyAction(game, decision.action);
      }
      game = advance(game);
    }
    expect(currentCategory([...game.players[0]!.holeCards, ...game.board])).toBe("full-house");
    expect(showdown(game)).toEqual([0]);
  });

  it("odds: after you call the blind the Aggressive bot raises, and your strong hand makes a call pay", () => {
    const { seed } = lesson("odds");
    let game = createMultiwayGame(seed, LESSON_SEATS);
    game = applyAction(game, callOrCheck(game));
    const reply = bot("aggressive")({ state: game, playerIndex: 1, rngState: seed });
    expect(reply.action.type).toBe("raise");
    game = applyAction(game, reply.action);
    const facts = lessonFacts(game)!;
    expect(facts).toMatchObject({ facingBet: true, toCall: 2, pot: 6, opponents: 1 });
    expect(facts.needed).toBeCloseTo(0.25, 12);
    const odds = helperOdds({ hole: facts.hole, board: facts.board, opponents: 1, seed });
    const equity = odds.win + odds.tie;
    expect(equity).toBeGreaterThan(0.7);
    const record = (action: Action) => ({
      eventIndex: 1, playerIndex: 0, playerId: "button", actor: "human" as const, street: "preflop" as const, action, pot: facts.pot, toCall: facts.toCall,
      facingBet: true, potOddsNeeded: facts.needed, holeCards: facts.hole, board: facts.board, opponents: 1
    });
    expect(coachDecision(record({ type: "call", amount: 2 }), equity).verdict).toBe("good");
    expect(equity - facts.needed).toBeGreaterThan(VERDICT_MARGIN);
    // Folding that hand would be the mistake the lesson warns about.
    expect(coachDecision(record({ type: "fold" }), equity).verdict).toBe("mistake");
  });

  it("bluff: you hold weak cards, raise, and the Careful bot folds", () => {
    const { seed } = lesson("bluff");
    let game = createMultiwayGame(seed, LESSON_SEATS);
    const odds = helperOdds({ hole: game.players[0]!.holeCards, board: [], opponents: 1, seed });
    // Below 80% of a fair share (40% heads-up): the coach itself would call a raise here a bluff.
    expect(odds.win + odds.tie).toBeLessThan(0.4);
    game = applyAction(game, legalActions(game).find((a) => a.type === "raise")!);
    const reply = bot("conservative")({ state: game, playerIndex: 1, rngState: seed });
    expect(reply.action.type).toBe("fold");
    game = applyAction(game, reply.action);
    expect(game.street).toBe("showdown");
    expect(showdown(game)).toEqual([0]);
  });

  it("buttons: the hand can be played to the end against the Caller with any legal moves", () => {
    const { seed } = lesson("buttons");
    let game = createMultiwayGame(seed, LESSON_SEATS);
    let rng: number = seed;
    let turns = 0;
    while (game.street !== "showdown" && turns < 40) {
      if (game.currentPlayer === 0) game = applyAction(game, callOrCheck(game));
      else {
        const decision = bot("check-call")({ state: game, playerIndex: 1, rngState: rng });
        rng = decision.rngState;
        game = applyAction(game, decision.action);
      }
      game = advance(game);
      turns += 1;
    }
    expect(game.street).toBe("showdown");
  });
});

describe("lesson facts", () => {
  it("describe your first decision: the blind is owed, which is not a bet", () => {
    const game = createMultiwayGame(lesson("odds").seed, LESSON_SEATS);
    const facts = lessonFacts(game)!;
    expect(facts.hole).toHaveLength(2);
    expect(facts.board).toEqual([]);
    expect(facts).toMatchObject({ pot: 3, toCall: 1, facingBet: false, opponents: 1 });
    expect(facts.needed).toBeCloseTo(0.25, 12);
    expect(facts.actions.map((action) => action.type)).toEqual(["fold", "call", "raise"]);
    expect(["high-card", "pair"]).toContain(facts.category);
  });

  it("name the hand you have right now from your cards and the board", () => {
    let game = createMultiwayGame(lesson("rankings").seed, LESSON_SEATS);
    let rng: number = lesson("rankings").seed;
    let last = lessonFacts(game)!;
    while (game.street !== "showdown") {
      if (game.currentPlayer === 0) {
        last = lessonFacts(game) ?? last;
        game = applyAction(game, callOrCheck(game));
      } else {
        const decision = bot("check-call")({ state: game, playerIndex: 1, rngState: rng });
        rng = decision.rngState;
        game = applyAction(game, decision.action);
      }
      game = advance(game);
    }
    // At your last decision (the river) you already hold the full house.
    expect(last.board).toHaveLength(5);
    expect(last.category).toBe("full-house");
  });

  it("show a free check as costing nothing and not facing a bet", () => {
    let game = createMultiwayGame(lesson("buttons").seed, LESSON_SEATS);
    game = applyAction(game, callOrCheck(game));
    game = applyAction(game, callOrCheck(game));
    game = advance(game);
    // On the flop the other seat acts first; after its check you may check for free.
    game = applyAction(game, callOrCheck(game));
    const facts = lessonFacts(game)!;
    expect(facts).toMatchObject({ toCall: 0, facingBet: false, needed: 0 });
    expect(facts.actions.map((action) => action.type)).toContain("check");
    expect(facts.actions.map((action) => action.type)).not.toContain("call");
  });

  it("is null when it is not your turn or the hand is over", () => {
    let game = createMultiwayGame(lesson("odds").seed, LESSON_SEATS);
    expect(lessonFacts(game, 1)).toBeNull();
    game = applyAction(game, legalActions(game).find((a) => a.type === "fold")!);
    expect(lessonFacts(game)).toBeNull();
    expect(lessonFacts(game, 1)).toBeNull();
  });

  it("agree with the pot odds helper", () => {
    const game = createMultiwayGame(lesson("odds").seed, LESSON_SEATS);
    const facts = lessonFacts(game)!;
    expect(facts.needed).toBe(potOddsNeeded(facts.pot, facts.toCall));
  });
});

describe("lesson progress", () => {
  it("marks a lesson done once, keeping the first time", () => {
    const first = markLessonDone({}, "odds", 100);
    expect(first).toEqual({ odds: 100 });
    expect(markLessonDone(first, "odds", 999)).toBe(first);
    expect(markLessonDone(first, "bluff", 5)).toEqual({ odds: 100, bluff: 5 });
  });

  it("merges two copies: done in either counts, with the earlier time", () => {
    expect(mergeProgress({ odds: 50, bluff: 9 }, { odds: 20, rankings: 70 })).toEqual({ odds: 20, bluff: 9, rankings: 70 });
    expect(mergeProgress({}, {})).toEqual({});
  });

  it("saves and loads in a versioned format", () => {
    const store = memoryStore();
    const progress = { buttons: 1, odds: 3 };
    expect(saveProgress(progress, store)).toBe(true);
    expect(JSON.parse(store.data.get(LESSON_KEY)!)).toEqual({ version: LESSON_VERSION, done: progress });
    expect(loadProgress(store)).toEqual(progress);
  });

  it("ignores data it cannot trust, keeping only real lessons with real times", () => {
    expect(loadProgress(memoryStore())).toEqual({});
    expect(loadProgress(memoryStore({ [LESSON_KEY]: "{no" }))).toEqual({});
    expect(loadProgress(memoryStore({ [LESSON_KEY]: JSON.stringify({ version: 9, done: { odds: 1 } }) }))).toEqual({});
    for (const done of [null, "x", 5, [1, 2]]) expect(loadProgress(memoryStore({ [LESSON_KEY]: JSON.stringify({ version: LESSON_VERSION, done }) }))).toEqual({});
    const mixed = { odds: 4, bluff: "later", rankings: Number.NaN, buttons: 8, secret: 99, __proto__: 1 };
    expect(loadProgress(memoryStore({ [LESSON_KEY]: JSON.stringify({ version: LESSON_VERSION, done: mixed }) }))).toEqual({ odds: 4, buttons: 8 });
  });

  it("clears what it saved, and survives a browser that blocks storage", () => {
    const store = memoryStore();
    saveProgress({ odds: 1 }, store);
    expect(clearProgress(store)).toBe(true);
    expect(loadProgress(store)).toEqual({});
    const blocked = {
      getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); }
    };
    expect(loadProgress(blocked)).toEqual({});
    expect(saveProgress({ odds: 1 }, blocked)).toBe(false);
    expect(clearProgress(blocked)).toBe(false);
    expect(loadProgress(null)).toEqual({});
    expect(saveProgress({}, null)).toBe(false);
    expect(clearProgress(null)).toBe(false);
  });
});
