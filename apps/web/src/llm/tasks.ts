import type { BotReason } from "@ai-poker/agents";
import type { Street } from "@ai-poker/poker-engine";
import type { CoachedDecision } from "../coach.js";

/**
 * The language model's jobs besides choosing a move (roadmap 5.3 and 5.4), shared by the training data
 * (scripts/llm-data.ts) and the game, so the model is always asked in the words it was trained on.
 *
 * - Table talk: one line in character after its move and reason, on a line starting "Says: ".
 * - Chat between hands: a short reply to what the other player typed.
 * - Plain-language explanations: a bot's move retold from the numbers it recorded.
 * - Ask the coach: answers about the player's own hand, from the coach's record of it.
 *
 * The model never decides anything here, and every number it may use is in its question. The game checks that
 * (answerKeepsToNumbers) and shows the plain template text instead of an answer with a number of its own.
 * Pure: tested without a model.
 */

export const TALK_PREFIX = "Says: ";

export type ModelAnswer = Readonly<{ moveLine: string; reason: string; talk: string }>;

/** Words that name cards or made hands: table talk and chat must not reveal a hand, so a line with one is dropped. */
const CARD_WORDS = /\b(aces?|kings?|queens?|jacks?|tens?|nines?|eights?|sevens?|sixes|six|fives?|fours?|threes?|twos?|deuces?|pairs?|flush(es)?|straights?|full house|sets?|trips|quads|hearts?|spades?|clubs?|diamonds?|suited|(10|[2-9TJQKA])[hdcs])\b/i;

/** The talk line without quotes, or "" when it is empty, too long or could reveal cards. */
export function cleanTalk(line: string): string {
  const text = line.trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim();
  if (!text || text.length > 140 || CARD_WORDS.test(text) || /\d/.test(text)) return "";
  return text;
}

/** Splits a move answer into its first line (the move), the reason, and the table talk if there is any. */
export function splitAnswer(answer: string): ModelAnswer {
  const lines = answer.trim().split("\n").map((line) => line.trim()).filter(Boolean);
  const [moveLine = "", ...rest] = lines;
  const talkIndex = rest.findIndex((line) => line.toLowerCase().startsWith(TALK_PREFIX.toLowerCase()));
  const talk = talkIndex >= 0 ? cleanTalk(rest[talkIndex]!.slice(TALK_PREFIX.length)) : "";
  const reason = rest.filter((_, index) => index !== talkIndex).join(" ").trim();
  return { moveLine, reason, talk };
}

/** The numbers written in a text, as they read: "41%" gives 41, "1.5 chips" gives 1.5. */
export function numbersIn(text: string): Set<number> {
  return new Set([...text.matchAll(/\d+(?:\.\d+)?/g)].map((match) => Number(match[0])));
}

/** Whether every number in the answer is one of the question's numbers, so the model invented none. */
export function answerKeepsToNumbers(answer: string, question: string): boolean {
  const allowed = numbersIn(question);
  return [...numbersIn(answer)].every((value) => allowed.has(value));
}

/** A whole percentage, as every prompt and answer writes it. */
export const percentOf = (share: number) => Math.round(share * 100);

// ---------------------------------------------------------------------------------------------------------------
// Table talk (with each move)

export type TalkMove = "bet" | "raise" | "call" | "check" | "fold";

/** Lines a player may say with each move. None names a card or a number, so none can reveal a hand. */
export const TALK_LINES: Readonly<Record<TalkMove, readonly string[]>> = {
  bet: [
    "Let's make this interesting.", "I'll put some chips in.", "Your move.", "Let's see if you like this.",
    "I think I'll lead here.", "Chips in the middle.", "This one feels right.", "Time to build a pot.",
    "I'm not giving you a free card.", "Bet. Keep up if you can."
  ],
  raise: [
    "I'll raise, that bet doesn't scare me.", "Make it more.", "Raise. Are you sure about your hand?",
    "Not so fast.", "I'll take the lead from here.", "You're going to have to pay for that.",
    "I like my chances.", "Raising. Your turn to think.", "That's not enough, let's go bigger.",
    "Bold bet. Bolder raise."
  ],
  call: [
    "I'll call.", "I'll see what you've got.", "Fine, I'm in.", "Let's see the next card.", "I'm not going anywhere.",
    "Call. I'm curious.", "You won't push me off this one.", "I'll pay to find out.", "Sure, I'll come along.",
    "Calling. Let's keep it going."
  ],
  check: [
    "Check.", "I'll check to you.", "Nothing from me.", "Your turn.", "Let's slow down.", "Check. Do what you like.",
    "I'll wait and see.", "No bet from me.", "Free card for both of us?", "Checking. I'm patient."
  ],
  fold: [
    "Take it.", "Not this time.", "It's yours.", "I'll let this one go.", "Good bet, I'm out.", "I fold. Enjoy the pot.",
    "You win this one.", "Too rich for me.", "I'll save my chips for later.", "Fine, I'm out."
  ]
};

/** The talk line for a move, chosen from TALK_LINES by a whole number (a seed or a counter). */
export function talkLine(move: TalkMove, pick: number): string {
  const lines = TALK_LINES[move];
  return lines[Math.abs(Math.trunc(pick)) % lines.length]!;
}

// ---------------------------------------------------------------------------------------------------------------
// Chat between hands

export const CHAT_SYSTEM =
  "You are a poker player chatting at the table between hands. Reply with one short, friendly line in character. " +
  "Never say what cards you or anyone else held.";

export type LastHand = Readonly<{ chips: number } | { none: true }>;

/** What the model knows between hands: only how the last hand went for it, never anyone's cards. */
export function chatContext(last: LastHand): string {
  if ("none" in last) return "No hand has been played yet.";
  if (last.chips > 0) return `You won the last hand (${last.chips} chips).`;
  if (last.chips < 0) return `You lost the last hand (${-last.chips} chips).`;
  return "The last hand was a split pot.";
}

/** The other player's message, trimmed and shortened, so a pasted wall of text cannot crowd out the question. */
export const chatMessageText = (message: string) => message.replace(/\s+/g, " ").trim().slice(0, 200);

export function chatMessages(last: LastHand, message: string) {
  return [
    { role: "system", content: CHAT_SYSTEM },
    { role: "user", content: `${chatContext(last)}\nThe other player says: "${chatMessageText(message)}"\nReply with one short line.` }
  ];
}

/** A chat reply is shown only if it is one short line that names no cards and no number. */
export const cleanChatReply = (answer: string) => cleanTalk(answer.trim().split("\n")[0] ?? "");

// ---------------------------------------------------------------------------------------------------------------
// Plain-language explanations of a bot's move

export const EXPLAIN_SYSTEM =
  "You explain a poker bot's move to a beginner in one or two plain sentences. Use only the numbers given, and no others.";

export type ExplainFacts = Readonly<{
  bot: string;
  street: Street;
  /** The move as players say it: "call 2", "bet 1", "check". */
  move: string;
  pot: number;
  toCall: number;
  /** Its chance to win against a random hand, from 0 to 1, when the bot recorded one (the Thinker). */
  equity?: number;
  /** How often the neural net's policy picks this move here, from 0 to 1, when it is the neural net. */
  preference?: number;
}>;

/** The recorded numbers an explanation may use, from the bot's reason (see botReason.ts). */
export function explainFacts(bot: string, street: Street, move: string, pot: number, toCall: number, reason?: BotReason): ExplainFacts {
  const chosen = move.split(" ")[0];
  const share = chosen === "fold" ? reason?.foldShare : chosen === "bet" || chosen === "raise" ? reason?.raiseShare : reason?.callShare;
  return {
    bot, street, move, pot, toCall,
    ...(reason?.equity !== undefined ? { equity: reason.equity } : {}),
    ...(reason?.rule === "network" && share !== undefined ? { preference: share } : {})
  };
}

export function explainPrompt(facts: ExplainFacts): string {
  const needed = facts.toCall > 0 ? percentOf(facts.toCall / (facts.pot + facts.toCall)) : null;
  return [
    `Bot: ${facts.bot}.`,
    `Street: ${facts.street}. Move: ${facts.move}.`,
    `Pot: ${facts.pot}. Cost to call: ${facts.toCall}.`,
    ...(needed === null ? [] : [`A call must win ${needed}% of the time to break even.`]),
    ...(facts.equity === undefined ? [] : [`Its chance to win against a random hand: ${percentOf(facts.equity)}%.`]),
    ...(facts.preference === undefined ? [] : [`Its trained strategy picks this move ${percentOf(facts.preference)}% of the time here.`]),
    "Explain the move."
  ].join("\n");
}

export const explainMessages = (facts: ExplainFacts) => [
  { role: "system", content: EXPLAIN_SYSTEM },
  { role: "user", content: explainPrompt(facts) }
];

// ---------------------------------------------------------------------------------------------------------------
// Ask the coach

export const COACH_SYSTEM =
  "You are a friendly poker coach. Answer the player's question about their hand in two or three plain sentences. " +
  "Use only the numbers in the hand record, and no others.";

/** One line of the hand record per decision, from the coach's numbers only. */
export function coachLine(item: CoachedDecision, index: number): string {
  const { action, street, pot, toCall } = item.decision;
  const move = action.type === "fold" ? (toCall === 0 ? "folded when checking was free" : `folded facing ${toCall} into a pot of ${pot}`)
    : action.type === "check" ? "checked"
    : action.type === "call" ? `called ${toCall} into a pot of ${pot}`
    : `${toCall === 0 ? "bet" : "raised"} ${action.amount ?? ""} into a pot of ${pot}`.replace("  ", " ");
  const verdict = item.verdict === "mistake" ? `mistake, about ${item.chipsLost.toFixed(1)} chips lost on average`
    : item.verdict === "bluff" ? "a bluff" : item.verdict;
  return [
    `${index + 1}. ${street}: you ${move}.`,
    `Chance to win ${percentOf(item.equity)}%.`,
    ...(toCall > 0 ? [`A call needed ${percentOf(item.needed)}%.`] : []),
    `Verdict: ${verdict}.`
  ].join(" ");
}

export function coachRecord(coached: readonly CoachedDecision[]): string {
  return ["Hand record:", ...coached.map(coachLine)].join("\n");
}

export const coachMessages = (coached: readonly CoachedDecision[], question: string) => [
  { role: "system", content: COACH_SYSTEM },
  { role: "user", content: `${coachRecord(coached)}\nQuestion: ${chatMessageText(question)}` }
];
