import {
  applyAction,
  createMultiwayGame,
  dealNextStreet,
  event,
  isBettingRoundComplete,
  type Action,
  type GameEvent
} from "@ai-poker/poker-engine";
import { calculateSettlement, replayEvents } from "./replay.js";

/**
 * Share a hand as a link. The engine is deterministic, so a whole hand is fixed by its seed, its seat
 * count and the moves in order; that is all the link holds (about 70 characters), in the part of the
 * address after `#`, which a browser never sends to a server. Whoever opens the link has the engine
 * deal the hand and play the moves back, so a link cannot show anything the rules do not allow.
 *
 *   #hand=<schema version>.<seed in base 36, with a leading - if negative>.<seats>.<move>_<move>_...
 *   move = f (fold) | k (check) | c<chips> (call) | r<chips> (raise), then b if the computer made it
 *
 * Links come from anyone, so decoding checks every field before using it and then lets the engine
 * replay the hand; anything it does not accept is refused with a reason.
 *
 * The link does not record the engine's own settings (stack, blinds, the shuffle): those are fixed by
 * the engine. A change to any of them would deal old links different cards, so shareHand.test.ts pins a
 * real link to its exact cards and payouts, and such a change has to bump the first field.
 */
export const SHARE_PARAM = "hand";
/** What a link starts with in the address bar. */
export const SHARE_PREFIX = `#${SHARE_PARAM}=`;
export const MAX_SHARED_MOVES = 400;
export const MAX_SHARED_LENGTH = 4_096;

const MOVE = /^([fkcr])(\d{1,9})?(b?)$/;

type Version = 1 | 2;

/** Why a link was refused. The page turns each code into a sentence in the chosen language. */
export type ShareErrorCode =
  | "length" | "form" | "version" | "seed" | "players" | "tooManyMoves" | "move" | "moreMoves" | "notAllowed" | "replay" | "unreadable";

export class ShareLinkError extends Error {
  constructor(readonly code: ShareErrorCode, message: string) {
    super(message);
    this.name = "ShareLinkError";
  }
}

function isMove(payload: unknown): payload is { playerId: string; actor?: unknown; action: Action } {
  if (!payload || typeof payload !== "object") return false;
  const { action } = payload as { action?: unknown };
  if (!action || typeof action !== "object") return false;
  const { type, amount } = action as { type?: unknown; amount?: unknown };
  if (type === "fold" || type === "check") return amount === undefined;
  return (type === "call" || type === "raise") && Number.isInteger(amount) && (amount as number) > 0 && (amount as number) <= 999_999_999;
}

function seedText(seed: number): string {
  return seed < 0 ? `-${(-seed).toString(36)}` : seed.toString(36);
}

function parseSeed(text: string): number {
  const negative = text.startsWith("-");
  const digits = negative ? text.slice(1) : text;
  if (!/^[0-9a-z]{1,11}$/.test(digits)) throw new ShareLinkError("seed", "the seed is not valid");
  const value = parseInt(digits, 36);
  if (!Number.isSafeInteger(value)) throw new ShareLinkError("seed", "the seed is not valid");
  return negative ? -value : value;
}

/** The text of the link for a recorded hand. Throws when the events are not a hand this app can replay. */
export function encodeHand(events: readonly GameEvent[]): string {
  const started = events[0];
  const payload = started?.payload as { seed?: unknown; seatCount?: unknown } | undefined;
  if (started?.type !== "hand-started" || !Number.isSafeInteger(payload?.seed) || !Number.isInteger(payload?.seatCount)) {
    throw new Error("a hand needs to start with its seed and seat count");
  }
  const version = started.eventSchemaVersion;
  const moves: string[] = [];
  for (const entry of events) {
    if (entry.type !== "action") continue;
    if (!isMove(entry.payload)) throw new Error("a move in this hand is not valid");
    const { action, actor } = entry.payload;
    const letter = action.type === "fold" ? "f" : action.type === "check" ? "k" : action.type === "call" ? "c" : "r";
    moves.push(`${letter}${action.amount ?? ""}${actor === "bot" ? "b" : ""}`);
  }
  if (moves.length > MAX_SHARED_MOVES) throw new Error("this hand has too many moves to share");
  return `${version}.${seedText(payload!.seed as number)}.${payload!.seatCount}.${moves.join("_")}`;
}

/** The recorded hand a link describes, in the same form the app keeps its own hands. Throws with a reason if the link is not valid. */
export function decodeHand(body: string): GameEvent[] {
  if (body.length === 0 || body.length > MAX_SHARED_LENGTH) throw new ShareLinkError("length", "the link has the wrong length");
  const fields = body.split(".");
  if (fields.length !== 4) throw new ShareLinkError("form", "the link is not in the expected form");
  const [versionText, seedField, seatsText, movesText] = fields as [string, string, string, string];
  if (versionText !== "1" && versionText !== "2") throw new ShareLinkError("version", "the link is from a version this app does not know");
  const version: Version = versionText === "1" ? 1 : 2;
  const seed = parseSeed(seedField);
  if (!/^[2-8]$/.test(seatsText)) throw new ShareLinkError("players", "the number of players is not valid");
  const seatCount = Number(seatsText);
  const tokens = movesText === "" ? [] : movesText.split("_");
  if (tokens.length > MAX_SHARED_MOVES) throw new ShareLinkError("tooManyMoves", "the link has too many moves");

  const events: GameEvent[] = [event("hand-started", { seed, seatCount }, version)];
  let game = createMultiwayGame(seed, seatCount);
  for (const token of tokens) {
    const match = MOVE.exec(token);
    if (!match) throw new ShareLinkError("move", "a move in the link is not valid");
    const [, letter, amountText, bot] = match as unknown as [string, string, string | undefined, string];
    const needsAmount = letter === "c" || letter === "r";
    if (needsAmount !== (amountText !== undefined)) throw new ShareLinkError("move", "a move in the link is not valid");
    if (game.street === "showdown") throw new ShareLinkError("moreMoves", "the link has more moves than the hand has");
    const action: Action = letter === "f" ? { type: "fold" } : letter === "k" ? { type: "check" }
      : { type: letter === "c" ? "call" : "raise", amount: Number(amountText) };
    const playerId = game.players[game.currentPlayer]!.id;
    try {
      game = applyAction(game, action);
    } catch {
      throw new ShareLinkError("notAllowed", "a move in the link is not allowed by the rules");
    }
    events.push(event("action", bot ? { playerId, actor: "bot", action } : { playerId, action }, version));
    while (game.street !== "showdown" && isBettingRoundComplete(game)) {
      const next = dealNextStreet(game);
      if (next.street !== game.street) events.push(event("street-dealt", { street: next.street }, version));
      game = next;
    }
  }
  if (game.street === "showdown") {
    const { winners, settlement } = calculateSettlement(game, version);
    events.push(event("settled", { winners, payouts: settlement.payouts }, version));
  }
  try {
    replayEvents(events);
  } catch {
    throw new ShareLinkError("replay", "the hand does not replay");
  }
  return events;
}

/** The full link to a hand, for the page at `page`. */
export function shareUrl(events: readonly GameEvent[], page: Readonly<{ origin: string; pathname: string }>): string {
  return `${page.origin}${page.pathname}${SHARE_PREFIX}${encodeHand(events)}`;
}

export type SharedHand = Readonly<{ events: GameEvent[] }> | Readonly<{ error: string; code: ShareErrorCode }>;

/** What a page address (`location.hash`) holds: nothing, a hand, or a reason it could not be used. */
export function readSharedHand(hash: string): SharedHand | null {
  if (!hash.startsWith(SHARE_PREFIX)) return null;
  try {
    return { events: decodeHand(hash.slice(SHARE_PREFIX.length)) };
  } catch (error) {
    if (error instanceof ShareLinkError) return { error: error.message, code: error.code };
    return { error: "the link could not be read", code: "unreadable" };
  }
}
