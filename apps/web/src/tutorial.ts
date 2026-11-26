import { legalActions, type Action, type Card, type GameState } from "@ai-poker/poker-engine";
import type { HandCategory } from "@ai-poker/poker-engine";
import { currentCategory, potOddsNeeded } from "./odds.js";
import { isRealBet } from "./review.js";

/**
 * Guided hands for beginners. Each lesson is a fixed hand (a seed) against a fixed opponent, so everyone gets
 * the same cards and the same opponent behaviour, and teaches one idea. The seeds were chosen so that the hand
 * really shows the idea, and tutorial.test.ts re-checks that on every run: if the engine or a bot changes and a
 * lesson no longer shows its idea, a test fails and the seed must be chosen again.
 *
 *  - buttons:  any hand against the Caller; what Fold, Check, Call and Raise do.
 *  - rankings: a full house against the Caller, which calls everything: what beats what.
 *  - odds:     a strong hand facing the Aggressive bot's raise: a call pays off (about 84% to win, 25% needed).
 *  - bluff:    weak cards against the Careful bot, which folds to a raise: a bluff can win the pot.
 */
export const LESSONS = [
  { id: "buttons", seed: 7, opponentId: "check-call" },
  { id: "rankings", seed: 3, opponentId: "check-call" },
  { id: "odds", seed: 133, opponentId: "aggressive" },
  { id: "bluff", seed: 72, opponentId: "conservative" }
] as const;

export type LessonId = (typeof LESSONS)[number]["id"];
export type Lesson = (typeof LESSONS)[number];
export const LESSON_SEATS = 2;

export const findLesson = (id: string): Lesson | undefined => LESSONS.find((lesson) => lesson.id === id);

/** Everything the lesson box shows about the decision you are facing. Pure: computed from the game state alone. */
export type LessonFacts = Readonly<{
  hole: readonly Card[];
  board: readonly Card[];
  /** The best hand your cards make right now (cards only, so "high card" before the flop unless you hold a pair). */
  category: HandCategory;
  pot: number;
  /** Chips a call would cost (0 when checking is free). */
  toCall: number;
  /** An opponent has really bet or raised (owing the big blind is not a bet). */
  facingBet: boolean;
  /** The share of the pot a call must win to break even. */
  needed: number;
  /** Opponents still in the hand. */
  opponents: number;
  actions: readonly Action[];
}>;

/** The facts for the player in `seat`, or null when that seat has no decision to make. */
export function lessonFacts(game: GameState, seat = 0): LessonFacts | null {
  const player = game.players[seat];
  if (!player || game.street === "showdown" || game.currentPlayer !== seat) return null;
  const actions = legalActions(game, seat);
  if (actions.length === 0 || player.holeCards.length !== 2) return null;
  const toCall = actions.find((action) => action.type === "call")?.amount ?? 0;
  return {
    hole: player.holeCards,
    board: game.board,
    category: currentCategory([...player.holeCards, ...game.board]),
    pot: game.pot,
    toCall,
    facingBet: isRealBet(game, toCall),
    needed: potOddsNeeded(game.pot, toCall),
    opponents: game.players.filter((other, index) => index !== seat && !other.folded).length,
    actions
  };
}

/** Lessons you have finished, by id, with when. */
export type LessonProgress = Readonly<Record<string, number>>;

export const LESSON_KEY = "ai-poker-lessons";
export const LESSON_VERSION = 1;

export function markLessonDone(progress: LessonProgress, id: LessonId, at: number): LessonProgress {
  return progress[id] === undefined ? { ...progress, [id]: at } : progress;
}

/** Progress from two copies (for example two open tabs): a lesson counts as done if it is in either, keeping the earlier time. */
export function mergeProgress(first: LessonProgress, second: LessonProgress): LessonProgress {
  const merged: Record<string, number> = { ...first };
  for (const [id, at] of Object.entries(second)) merged[id] = merged[id] === undefined ? at : Math.min(merged[id]!, at);
  return merged;
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultStore(): Store | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function loadProgress(store: Store | null = defaultStore()): LessonProgress {
  if (!store) return {};
  try {
    const raw = store.getItem(LESSON_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as { version?: unknown; done?: unknown };
    if (parsed.version !== LESSON_VERSION || !parsed.done || typeof parsed.done !== "object" || Array.isArray(parsed.done)) return {};
    const done: Record<string, number> = {};
    for (const lesson of LESSONS) {
      const at = (parsed.done as Record<string, unknown>)[lesson.id];
      if (typeof at === "number" && Number.isFinite(at)) done[lesson.id] = at;
    }
    return done;
  } catch {
    return {};
  }
}

/** Returns false when the browser refused to store the data. */
export function saveProgress(progress: LessonProgress, store: Store | null = defaultStore()): boolean {
  if (!store) return false;
  try {
    store.setItem(LESSON_KEY, JSON.stringify({ version: LESSON_VERSION, done: progress }));
    return true;
  } catch {
    return false;
  }
}

export function clearProgress(store: Store | null = defaultStore()): boolean {
  if (!store) return false;
  try {
    store.removeItem(LESSON_KEY);
    return true;
  } catch {
    return false;
  }
}
