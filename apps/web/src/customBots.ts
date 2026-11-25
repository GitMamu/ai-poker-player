import { createHeuristicAgent } from "@ai-poker/agents";
import type { BotInfo } from "./bots.js";
import { areSettings, settingsToGenome, type BotSettings } from "./builder.js";

/**
 * Bots you build with the bot builder, kept in this browser only (versioned localStorage).
 * A bot is stored as its name and its three slider values, not as a genome, so what a setting means
 * can be improved later without breaking a saved bot.
 *
 * A bot's id is never used again, even after the bot is deleted: saved hands name their opponent by
 * id, so reusing an id would hand an old bot's history to a new bot. A counter that only ever goes up
 * is saved with the list for that.
 */
export const CUSTOM_KEY = "ai-poker-bots";
export const CUSTOM_VERSION = 1;
export const MAX_CUSTOM_BOTS = 10;
export const MAX_NAME_LENGTH = 24;
export const DEFAULT_BOT_NAME = "My bot";
export const CUSTOM_ID_PREFIX = "custom-";

export type CustomBot = Readonly<{ id: string; name: string; settings: BotSettings }>;

/** The bots, and the number the next new bot's id will use. */
export type CustomBotsState = Readonly<{ bots: readonly CustomBot[]; next: number }>;

export const EMPTY_CUSTOM_BOTS: CustomBotsState = { bots: [], next: 1 };

const ID_PATTERN = /^custom-[1-9]\d{0,5}$/;
export const isCustomId = (id: string): boolean => ID_PATTERN.test(id);
const idNumber = (id: string): number => Number(id.slice(CUSTOM_ID_PREFIX.length));

// Control characters and the Unicode line and paragraph separators are written as escapes in a string,
// so no invisible character can sit in this file.
const INVISIBLE = new RegExp("[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029]", "g");

/** A name safe to show: no control characters, one space between words, at most 24 characters. Empty becomes the default name. */
export function cleanName(raw: string): string {
  const name = raw.replace(INVISIBLE, " ").replace(/\s+/g, " ").trim();
  return Array.from(name).slice(0, MAX_NAME_LENGTH).join("").trim() || DEFAULT_BOT_NAME;
}

/** The text of a name box as you type: control characters out, at most 24 characters, spaces left alone. */
export function limitName(raw: string): string {
  return Array.from(raw.replace(INVISIBLE, " ")).slice(0, MAX_NAME_LENGTH).join("");
}

/** The next number to use: above the counter and above every id in the list. */
const nextNumber = (state: CustomBotsState): number => Math.max(state.next, ...state.bots.map((bot) => idNumber(bot.id) + 1));

/**
 * The same list with a counter that is at least above the given ids. Saved hands name their opponent by id,
 * so the ids they mention are in use even when the list no longer has them.
 */
export function counterAbove(state: CustomBotsState, usedIds: Iterable<string>): CustomBotsState {
  let next = state.next;
  for (const id of usedIds) if (isCustomId(id)) next = Math.max(next, idNumber(id) + 1);
  return next === state.next ? state : { ...state, next };
}

/** Adds a bot with a new id, or throws when there are already MAX_CUSTOM_BOTS. */
export function addCustomBot(state: CustomBotsState, name: string, settings: BotSettings): CustomBotsState {
  if (state.bots.length >= MAX_CUSTOM_BOTS) throw new Error("There is room for ten bots; delete one first");
  if (!areSettings(settings)) throw new Error("Bot settings must be whole numbers from 0 to 100");
  const number = nextNumber(state);
  const bot: CustomBot = { id: `${CUSTOM_ID_PREFIX}${number}`, name: cleanName(name), settings: { ...settings } };
  return { bots: [...state.bots, bot], next: number + 1 };
}

/** Changes the name and settings of a bot, keeping its id (so hands saved against it keep its name). */
export function updateCustomBot(state: CustomBotsState, id: string, name: string, settings: BotSettings): CustomBotsState {
  if (!areSettings(settings)) throw new Error("Bot settings must be whole numbers from 0 to 100");
  return { ...state, bots: state.bots.map((bot) => (bot.id === id ? { id, name: cleanName(name), settings: { ...settings } } : bot)) };
}

/** Removes a bot. Its id is not given out again. */
export const deleteCustomBot = (state: CustomBotsState, id: string): CustomBotsState =>
  ({ ...state, bots: state.bots.filter((bot) => bot.id !== id) });

/**
 * Two copies (for example two open tabs) as one: every bot once, the first copy winning, up to ten, and the
 * higher counter. `removed` lists ids deleted in this tab, which must not come back from an older copy.
 */
export function mergeCustomBots(first: CustomBotsState, second: CustomBotsState, removed: ReadonlySet<string> = new Set()): CustomBotsState {
  const byId = new Map<string, CustomBot>();
  for (const bot of [...first.bots, ...second.bots]) if (!byId.has(bot.id) && !removed.has(bot.id)) byId.set(bot.id, bot);
  return { bots: [...byId.values()].slice(0, MAX_CUSTOM_BOTS), next: Math.max(first.next, second.next) };
}

/** The bot as the app plays it, named as you named it. */
export function customBotInfo(bot: CustomBot): BotInfo {
  const genome = settingsToGenome(bot.settings);
  return { id: bot.id, label: bot.name, description: `Your bot ${bot.name}.`, agent: createHeuristicAgent(genome), genome };
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultStore(): Store | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function isCustomBot(value: unknown): value is CustomBot {
  if (!value || typeof value !== "object") return false;
  const bot = value as Record<string, unknown>;
  return typeof bot.id === "string" && isCustomId(bot.id) && typeof bot.name === "string" && areSettings(bot.settings);
}

export function loadCustomBots(store: Store | null = defaultStore()): CustomBotsState {
  if (!store) return EMPTY_CUSTOM_BOTS;
  try {
    const raw = store.getItem(CUSTOM_KEY);
    if (!raw) return EMPTY_CUSTOM_BOTS;
    const parsed = JSON.parse(raw) as { version?: unknown; next?: unknown; bots?: unknown };
    if (parsed.version !== CUSTOM_VERSION || !Array.isArray(parsed.bots)) return EMPTY_CUSTOM_BOTS;
    const bots = parsed.bots.filter(isCustomBot).map((bot) => ({ id: bot.id, name: cleanName(bot.name), settings: { ...bot.settings } }));
    const counter = typeof parsed.next === "number" && Number.isSafeInteger(parsed.next) && parsed.next >= 1 ? parsed.next : 1;
    const merged = mergeCustomBots({ bots, next: counter }, EMPTY_CUSTOM_BOTS);
    return { ...merged, next: nextNumber(merged) };
  } catch {
    return EMPTY_CUSTOM_BOTS;
  }
}

/** Returns false when the browser refused to store the data. */
export function saveCustomBots(state: CustomBotsState, store: Store | null = defaultStore()): boolean {
  if (!store) return false;
  try {
    store.setItem(CUSTOM_KEY, JSON.stringify({ version: CUSTOM_VERSION, next: state.next, bots: state.bots }));
    return true;
  } catch {
    return false;
  }
}

export function clearCustomBots(store: Store | null = defaultStore()): boolean {
  if (!store) return false;
  try {
    store.removeItem(CUSTOM_KEY);
    return true;
  } catch {
    return false;
  }
}
