import { serializeEvents, type GameEvent } from "@ai-poker/poker-engine";
import { cleanName } from "./customBots.js";

/**
 * Finished hands kept in this browser only (localStorage), so you can review any of them later
 * and the stats dashboard has something to count. Nothing leaves the browser.
 *
 * The stored format is versioned: a change to it bumps ARCHIVE_VERSION, and data in another
 * version is ignored instead of being misread. Every storage call is guarded, because browsers
 * block or clear storage in private windows.
 */
export const ARCHIVE_KEY = "ai-poker-hands";
export const ARCHIVE_VERSION = 1;
export const ARCHIVE_LIMIT = 100;
/** Data found in another version is copied here before it is replaced, so a format change cannot silently delete it. */
export const ARCHIVE_BACKUP_KEY = `${ARCHIVE_KEY}.backup`;

export type ArchivedHand = Readonly<{
  /** Identifies the hand by its content, so the same hand is never saved twice. */
  id: string;
  /** Milliseconds since 1970, for sorting and display only. */
  savedAt: number;
  /** The computer opponent for this hand (a bot id such as "aggressive"). */
  opponentId: string;
  /**
   * The name of the opponent when it was a bot you built, kept so the hand still names it after the
   * bot is deleted. Missing for the built-in bots, which have names of their own.
   */
  opponentName?: string;
  /** The hand's event log as JSON text, in the same format as Tech tab save and load. */
  events: string;
  /**
   * Your chance to win at each of your decisions, in order (see odds.ts), filled in a moment after
   * the hand is saved. Missing until then. The coach and the Stats mistakes are worked out from it.
   */
  equities?: readonly number[];
}>;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultStore(): Store | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** 32-bit FNV-1a hash of the event text, as 8 hex digits. */
export function handId(events: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < events.length; index += 1) {
    hash ^= events.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

export function archiveHand(events: readonly GameEvent[], opponentId: string, savedAt: number, opponentName?: string): ArchivedHand {
  const text = serializeEvents(events);
  return { id: handId(text), savedAt, opponentId, ...(opponentName === undefined ? {} : { opponentName: cleanName(opponentName) }), events: text };
}

function isArchivedHand(value: unknown): value is ArchivedHand {
  if (!value || typeof value !== "object") return false;
  const hand = value as Record<string, unknown>;
  return typeof hand.id === "string" && typeof hand.opponentId === "string" && typeof hand.events === "string" &&
    typeof hand.savedAt === "number" && Number.isFinite(hand.savedAt);
}

function isEquities(value: unknown): value is readonly number[] {
  return Array.isArray(value) && value.every((item) => typeof item === "number" && Number.isFinite(item) && item >= 0 && item <= 1);
}

/** Keeps the hand but drops what is not usable: an equities list that is not chances between zero and one, or a name that is not text. */
function sanitize(hand: ArchivedHand): ArchivedHand {
  let clean: ArchivedHand = hand;
  if (clean.equities !== undefined && !isEquities(clean.equities)) {
    const { equities: _dropped, ...rest } = clean;
    clean = rest;
  }
  if (clean.opponentName !== undefined) {
    if (typeof clean.opponentName !== "string") {
      const { opponentName: _dropped, ...rest } = clean;
      return rest;
    }
    return { ...clean, opponentName: cleanName(clean.opponentName) };
  }
  return clean;
}

/** The same archive with the equities of one hand filled in. */
export function withEquities(hands: readonly ArchivedHand[], id: string, equities: readonly number[]): ArchivedHand[] {
  return hands.map((hand) => (hand.id === id ? { ...hand, equities: [...equities] } : hand));
}

/** Adds a hand at the end (newest last), ignoring a hand already saved, and keeps the newest ARCHIVE_LIMIT. */
export function addHand(hands: readonly ArchivedHand[], hand: ArchivedHand): ArchivedHand[] {
  if (hands.some((existing) => existing.id === hand.id)) return [...hands];
  return [...hands, hand].slice(-ARCHIVE_LIMIT);
}

/** Hands from two copies of the archive (for example two open tabs), once each, oldest first, newest kept. */
export function mergeArchives(first: readonly ArchivedHand[], second: readonly ArchivedHand[]): ArchivedHand[] {
  const byId = new Map<string, ArchivedHand>();
  for (const hand of [...first, ...second]) {
    const seen = byId.get(hand.id);
    // The same hand in both copies: keep the one that already has its equities.
    if (!seen || (seen.equities === undefined && hand.equities !== undefined)) byId.set(hand.id, hand);
  }
  return [...byId.values()].sort((a, b) => a.savedAt - b.savedAt).slice(-ARCHIVE_LIMIT);
}

/**
 * Reading is where a future version change should migrate old data. Until a migration exists,
 * data in another version is ignored here, and saveArchive keeps a copy of it before replacing it.
 */
export function loadArchive(store: Store | null = defaultStore()): ArchivedHand[] {
  if (!store) return [];
  try {
    const raw = store.getItem(ARCHIVE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { version?: unknown; hands?: unknown };
    if (parsed.version !== ARCHIVE_VERSION || !Array.isArray(parsed.hands)) return [];
    return parsed.hands.filter(isArchivedHand).map(sanitize).slice(-ARCHIVE_LIMIT);
  } catch {
    return [];
  }
}

function keepOtherVersion(store: Store): void {
  const raw = store.getItem(ARCHIVE_KEY);
  if (!raw || store.getItem(ARCHIVE_BACKUP_KEY) !== null) return;
  let version: unknown;
  try {
    version = (JSON.parse(raw) as { version?: unknown }).version;
  } catch {
    return;
  }
  if (version !== ARCHIVE_VERSION) store.setItem(ARCHIVE_BACKUP_KEY, raw);
}

/** Returns false when the browser refused to store the data. */
export function saveArchive(hands: readonly ArchivedHand[], store: Store | null = defaultStore()): boolean {
  if (!store) return false;
  try {
    keepOtherVersion(store);
    store.setItem(ARCHIVE_KEY, JSON.stringify({ version: ARCHIVE_VERSION, hands }));
    return true;
  } catch {
    return false;
  }
}

export function clearArchive(store: Store | null = defaultStore()): boolean {
  if (!store) return false;
  try {
    store.removeItem(ARCHIVE_KEY);
    store.removeItem(ARCHIVE_BACKUP_KEY);
    return true;
  } catch {
    return false;
  }
}
