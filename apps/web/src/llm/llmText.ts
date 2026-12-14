import type { CoachedDecision } from "../coach.js";
import {
  answerKeepsToNumbers,
  chatMessages,
  cleanChatReply,
  coachMessages,
  explainMessages,
  type ExplainFacts,
  type LastHand
} from "./tasks.js";

/**
 * The game's questions to the language model besides its moves (roadmap 5.3 and 5.4), through any `ask` function:
 * the loaded model in the game, a fake one in tests. Each returns null when the answer cannot be used, so the game
 * shows its own template text instead: an answer with a number the question does not have, an empty answer, or a
 * chat reply that names cards. The model never changes a move or a number the player sees.
 */
export type Ask = (messages: readonly { role: string; content: string }[], maxNewTokens?: number) => Promise<string>;

/** Room for two or three sentences. */
export const LONG_ANSWER_TOKENS = 160;
/** Room for one line of chat. */
export const CHAT_TOKENS = 48;

const oneParagraph = (answer: string) => answer.replace(/\s+/g, " ").trim();

/** A bot's move retold in plain words, from the numbers it recorded only. */
export async function naturalExplanation(ask: Ask, facts: ExplainFacts): Promise<string | null> {
  const messages = explainMessages(facts);
  const answer = oneParagraph(await ask(messages, LONG_ANSWER_TOKENS));
  return answer && answerKeepsToNumbers(answer, messages[1]!.content) ? answer : null;
}

/** The coach's answer to a question about the hand, from the hand record's numbers only. */
export async function coachAnswer(ask: Ask, coached: readonly CoachedDecision[], question: string): Promise<string | null> {
  if (coached.length === 0 || !question.trim()) return null;
  const messages = coachMessages(coached, question);
  const answer = oneParagraph(await ask(messages, LONG_ANSWER_TOKENS));
  return answer && answerKeepsToNumbers(answer, messages[1]!.content) ? answer : null;
}

/** The model's reply to a chat line between hands: one short line that names no cards, or null. */
export async function chatReply(ask: Ask, last: LastHand, message: string): Promise<string | null> {
  if (!message.trim()) return null;
  return cleanChatReply(await ask(chatMessages(last, message), CHAT_TOKENS)) || null;
}
