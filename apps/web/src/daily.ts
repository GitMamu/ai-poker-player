import { hashSeed } from "@ai-poker/poker-engine";
import { DIFFICULTY_LEVELS, type DifficultyId } from "./difficulty.js";

/**
 * The levels the daily opponent cycles through: the six that existed when the daily challenge
 * started. A level added later (Master) must not shift the cycle, or the opponent of a date would
 * change and earlier results would no longer compare.
 */
export const DAILY_LEVELS = DIFFICULTY_LEVELS.slice(0, 6);

/**
 * The daily challenge: one fixed hand a day, the same for everyone, so scores compare.
 *
 * The hand is dealt from a seed derived from the UTC date, and the opponent of the day is one of the
 * six difficulty levels, chosen by the day number. The engine and the bots are deterministic, so
 * the same actions always lead to the same score, whoever plays and wherever they are. There is no
 * server: results stay in this browser (versioned localStorage), and people compare by sharing the
 * result text. The seed is a pure function of the date, so anyone can work out any day's hand.
 */
export const DAILY_MASTER_SEED = 0x41495044;
export const DAILY_SEATS = 2;
export const DAILY_KEY = "ai-poker-daily";
export const DAILY_VERSION = 1;
export const DAILY_LIMIT = 365;

const DAY_MS = 86_400_000;
const KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** The UTC date as `YYYY-MM-DD`: the same string for everyone at the same moment. */
export function dateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Milliseconds at 00:00 UTC of a date key, or null when it is not a real date. */
export function parseDateKey(key: string): number | null {
  if (!KEY_PATTERN.test(key)) return null;
  const ms = Date.parse(`${key}T00:00:00Z`);
  return Number.isFinite(ms) && dateKey(new Date(ms)) === key ? ms : null;
}

const shiftKey = (key: string, days: number): string => dateKey(new Date(parseDateKey(key)! + days * DAY_MS));

export type DailyChallenge = Readonly<{
  dateKey: string;
  seed: number;
  /** Which difficulty level the opponent of the day stands for. */
  level: DifficultyId;
  opponentId: string;
}>;

export function dailyChallenge(key: string): DailyChallenge {
  const ms = parseDateKey(key);
  if (ms === null) throw new Error("A daily challenge needs a date like 2026-11-25");
  const day = Math.floor(ms / DAY_MS);
  const level = DAILY_LEVELS[((day % DAILY_LEVELS.length) + DAILY_LEVELS.length) % DAILY_LEVELS.length]!;
  return { dateKey: key, seed: hashSeed(DAILY_MASTER_SEED, `daily/${key}`), level: level.id, opponentId: level.botId };
}

export type DailyResult = Readonly<{
  dateKey: string;
  seed: number;
  opponentId: string;
  /** Chips won or lost in the hand. */
  netChips: number;
  /** Milliseconds since 1970, for display only. */
  playedAt: number;
}>;

/** Adds a result, oldest day first. Only the first try of a day counts: a day already there is kept as it is. */
export function addDailyResult(results: readonly DailyResult[], entry: DailyResult): DailyResult[] {
  if (results.some((result) => result.dateKey === entry.dateKey)) return [...results];
  return [...results, entry].sort((a, b) => a.dateKey.localeCompare(b.dateKey)).slice(-DAILY_LIMIT);
}

/** Results from two copies (for example two open tabs), one per day, keeping the earliest try of a day. */
export function mergeDailyResults(first: readonly DailyResult[], second: readonly DailyResult[]): DailyResult[] {
  const byDay = new Map<string, DailyResult>();
  for (const result of [...first, ...second]) {
    const seen = byDay.get(result.dateKey);
    if (!seen || result.playedAt < seen.playedAt) byDay.set(result.dateKey, result);
  }
  return [...byDay.values()].sort((a, b) => a.dateKey.localeCompare(b.dateKey)).slice(-DAILY_LIMIT);
}

/**
 * Days in a row you have played, counting back from today. A streak is still alive on a day you
 * have not played yet: if you played yesterday it counts until the day ends.
 */
export function dailyStreak(results: readonly DailyResult[], today: string): number {
  if (parseDateKey(today) === null) return 0;
  const played = new Set(results.map((result) => result.dateKey));
  let day = played.has(today) ? today : shiftKey(today, -1);
  let streak = 0;
  while (played.has(day)) {
    streak += 1;
    day = shiftKey(day, -1);
  }
  return streak;
}

export type DailyTotals = Readonly<{ played: number; wins: number; netChips: number; best: DailyResult | null }>;

export function dailyTotals(results: readonly DailyResult[]): DailyTotals {
  let wins = 0;
  let netChips = 0;
  let best: DailyResult | null = null;
  for (const result of results) {
    if (result.netChips > 0) wins += 1;
    netChips += result.netChips;
    if (!best || result.netChips > best.netChips) best = result;
  }
  return { played: results.length, wins, netChips, best };
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultStore(): Store | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function isDailyResult(value: unknown): value is DailyResult {
  if (!value || typeof value !== "object") return false;
  const result = value as Record<string, unknown>;
  return typeof result.dateKey === "string" && parseDateKey(result.dateKey) !== null &&
    typeof result.opponentId === "string" &&
    typeof result.seed === "number" && Number.isSafeInteger(result.seed) &&
    typeof result.netChips === "number" && Number.isFinite(result.netChips) &&
    typeof result.playedAt === "number" && Number.isFinite(result.playedAt);
}

export function loadDaily(store: Store | null = defaultStore()): DailyResult[] {
  if (!store) return [];
  try {
    const raw = store.getItem(DAILY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { version?: unknown; results?: unknown };
    if (parsed.version !== DAILY_VERSION || !Array.isArray(parsed.results)) return [];
    return mergeDailyResults(parsed.results.filter(isDailyResult), []);
  } catch {
    return [];
  }
}

/** Returns false when the browser refused to store the data. */
export function saveDaily(results: readonly DailyResult[], store: Store | null = defaultStore()): boolean {
  if (!store) return false;
  try {
    store.setItem(DAILY_KEY, JSON.stringify({ version: DAILY_VERSION, results }));
    return true;
  } catch {
    return false;
  }
}

export function clearDaily(store: Store | null = defaultStore()): boolean {
  if (!store) return false;
  try {
    store.removeItem(DAILY_KEY);
    return true;
  } catch {
    return false;
  }
}
