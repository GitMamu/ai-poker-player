import type { BotReason, BotRule } from "@ai-poker/agents";
import type { Action } from "@ai-poker/poker-engine";
import type { Dict } from "./i18n.js";

/**
 * Why a bot moved, as stored with its action in a saved hand (roadmap 2.3). The record comes from the
 * agent at the moment it decided (see BotReason in packages/agents); this file only reads it back from
 * stored JSON, which may be old, hand-edited or loaded from a file, and decides which of its numbers an
 * explanation may show. An explanation quotes these numbers and nothing else, so it cannot invent a reason.
 */

const RULES: readonly BotRule[] = ["check-call", "random", "strong", "bluff", "medium", "weak", "weak-facing-bet", "default"];
const ACTION_TYPES: readonly Action["type"][] = ["fold", "check", "call", "raise"];
const SHARES = ["strength", "callThreshold", "raiseThreshold", "bluffFrequency", "bluffRoll"] as const;
type Share = (typeof SHARES)[number];

/** The fields each rule needs before it can be explained, and the comparison its name claims. */
const NEEDS: Readonly<Record<BotRule, readonly Share[]>> = {
  "check-call": [],
  random: [],
  strong: ["strength", "raiseThreshold"],
  bluff: ["strength", "raiseThreshold", "bluffFrequency", "bluffRoll"],
  medium: ["strength", "callThreshold", "raiseThreshold"],
  weak: ["strength"],
  "weak-facing-bet": ["strength", "callThreshold"],
  default: ["strength", "callThreshold"]
};

function consistent(reason: BotReason): boolean {
  const { strength = 0, callThreshold, raiseThreshold, bluffFrequency, bluffRoll } = reason;
  switch (reason.rule) {
    case "strong": return strength >= raiseThreshold!;
    case "bluff": return strength < raiseThreshold! && bluffRoll! < bluffFrequency!;
    case "medium": return strength >= callThreshold! && strength < raiseThreshold!;
    case "weak":
      return (callThreshold === undefined || strength < callThreshold) && (raiseThreshold === undefined || strength < raiseThreshold) &&
        (callThreshold !== undefined || raiseThreshold !== undefined);
    case "weak-facing-bet": return reason.facingBet && strength < callThreshold!;
    case "default": return !reason.facingBet || strength >= callThreshold!;
    case "random": return reason.options !== undefined;
    default: return true;
  }
}

/**
 * The reason stored in an action event's payload, or undefined when there is none or it is not usable.
 * Unknown fields are dropped, and a record whose numbers contradict its own rule is refused rather than explained.
 */
export function readReason(payload: unknown): BotReason | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const raw = (payload as { reason?: unknown }).reason;
  if (!raw || typeof raw !== "object") return undefined;
  const value = raw as Record<string, unknown>;
  if (!RULES.includes(value.rule as BotRule) || !ACTION_TYPES.includes(value.wanted as Action["type"]) ||
    typeof value.facingBet !== "boolean") return undefined;
  const reason: Record<string, unknown> = { rule: value.rule, wanted: value.wanted, facingBet: value.facingBet };
  for (const key of SHARES) {
    const share = value[key];
    if (share === undefined) continue;
    if (typeof share !== "number" || !Number.isFinite(share) || share < 0 || share > 1) return undefined;
    reason[key] = share;
  }
  if (value.options !== undefined) {
    if (typeof value.options !== "number" || !Number.isInteger(value.options) || value.options < 1 || value.options > 10) return undefined;
    reason.options = value.options;
  }
  const clean = reason as BotReason;
  if (NEEDS[clean.rule].some((key) => clean[key] === undefined) || !consistent(clean)) return undefined;
  return clean;
}

/**
 * How many decimals the 0-100 scores need so that two numbers the rule compares never print the same
 * while one is really below the other (0.619 and 0.62 would both round to 62).
 */
export function scoreDigits(reason: BotReason): number {
  const pairs: [number | undefined, number | undefined][] = [
    [reason.strength, reason.callThreshold], [reason.strength, reason.raiseThreshold], [reason.bluffRoll, reason.bluffFrequency]
  ];
  for (let digits = 0; digits < 4; digits += 1) {
    const round = (value: number) => Math.round(value * 100 * 10 ** digits);
    if (pairs.every(([a, b]) => a === undefined || b === undefined || a === b || round(a) !== round(b))) return digits;
  }
  return 4;
}

/** Every number an explanation of this reason may show, on the 0-100 score scale, plus the Random bot's move count. */
export function reasonNumbers(reason: BotReason): number[] {
  const digits = scoreDigits(reason);
  const numbers = SHARES.flatMap((key) => (reason[key] === undefined ? [] : [Number((reason[key]! * 100).toFixed(digits))]));
  return reason.options === undefined ? numbers : [...numbers, reason.options];
}

/** The text pieces an explanation needs, in a language-neutral form: which sentence, and its numbers as shown. */
export type ReasonText = Readonly<{
  rule: BotRule;
  facingBet: boolean;
  strength?: string;
  call?: string;
  raise?: string;
  roll?: string;
  rate?: string;
  options?: number;
  wanted: Action["type"];
  /** The move actually played, when the wanted one was not allowed. */
  instead?: Action["type"];
}>;

export function reasonText(reason: BotReason, chosen: Action["type"], format: (value: number, digits: number) => string): ReasonText {
  const digits = scoreDigits(reason);
  const score = (value: number | undefined) => (value === undefined ? undefined : format(value * 100, digits));
  const text: Record<string, unknown> = {
    rule: reason.rule, facingBet: reason.facingBet, wanted: reason.wanted,
    strength: score(reason.strength), call: score(reason.callThreshold), raise: score(reason.raiseThreshold),
    roll: score(reason.bluffRoll), rate: score(reason.bluffFrequency), options: reason.options,
    instead: chosen === reason.wanted ? undefined : chosen
  };
  for (const key of Object.keys(text)) if (text[key] === undefined) delete text[key];
  return text as ReasonText;
}

/** The explanation as sentences in the chosen language. Every number in it comes from `text`, which comes only from the record. */
export function explainReason(text: ReasonText, why: Dict["review"]["why"]): string[] {
  const { strength: s = "", call = "", raise = "" } = text;
  const first = (() => {
    switch (text.rule) {
      case "check-call": return why.checkCall;
      case "random": return why.random(text.options ?? 0);
      case "strong": return why.strong(s, raise);
      case "bluff": return why.bluff(s, raise, text.roll ?? "", text.rate ?? "");
      case "medium": return why.medium(s, call, raise);
      case "weak": return text.call === undefined ? why.weakRaise(s, raise) : why.weakCall(s, call);
      case "weak-facing-bet": return why.carefulFold(s, call);
      case "default": return text.facingBet ? why.carefulCall(s, call) : why.free;
    }
  })();
  const sentences = [first];
  if (text.rule !== "check-call" && text.rule !== "random") sentences.push(why.wanted(text.wanted));
  if (text.instead !== undefined) sentences.push(why.instead(text.wanted, text.instead));
  return sentences;
}
