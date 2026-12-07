/**
 * Difficulty levels for the opponent, easiest to hardest. Each level is one of the built-in bots.
 * The order is measured, not guessed: in mirrored heads-up matches every level beats the one
 * below it with a 95% range above zero (see difficulty.test.ts for the seeds and deal counts).
 * Master (the Thinker, roadmap 2.1) came next, and Grandmaster (the self-play neural network, roadmap 3.7)
 * last: it is not a built-in bot, because its weights load only when you pick it (networkBot.ts), and its
 * order above Master is checked by the promotion gate (scripts/promotion.ts), not by difficulty.test.ts.
 * The daily challenge keeps cycling through the first six (see DAILY_LEVELS in daily.ts).
 */
export const DIFFICULTY_LEVELS = [
  { id: "beginner", botId: "random" },
  { id: "easy", botId: "conservative" },
  { id: "medium", botId: "check-call" },
  { id: "hard", botId: "aggressive" },
  { id: "expert", botId: "probability" },
  { id: "champion", botId: "champion" },
  { id: "master", botId: "search" },
  { id: "grandmaster", botId: "network" }
] as const;

export type DifficultyId = (typeof DIFFICULTY_LEVELS)[number]["id"];

/** The level an opponent bot stands for, or null for any other bot (for example one you bred). */
export function levelForBot(botId: string): DifficultyId | null {
  return DIFFICULTY_LEVELS.find((level) => level.botId === botId)?.id ?? null;
}
