import { writeFileSync } from "node:fs";
import { aggressiveAgent, probabilityAwareAgent, randomAgent, type Agent } from "@ai-poker/agents";
import { applyAction, createHeadsUpGame, dealNextStreet, isBettingRoundComplete, legalActions } from "@ai-poker/poker-engine";
import { describeSeat, moveWords, parseMove, SYSTEM_PROMPT } from "../apps/web/src/speedTest/prompt.js";
import { TALK_LINES, TALK_PREFIX } from "../apps/web/src/llm/tasks.js";

/**
 * Fixtures for the Python twin of the language model's move prompt (ml/poker_ml/llm_prompt.py): seeded heads-up
 * hands with every decision's prompt, the table-talk lines and parseMove cases. The self-play loop asks the model
 * in Python, so its prompts must match the TypeScript the model was trained on exactly. Rebuilt by
 * npm run llm:py-fixtures.
 */
export const LLM_PROMPT_FIXTURE_PATH = "ml/fixtures/llm-prompt-v1.json";

const BOTS: readonly Agent[] = [aggressiveAgent, randomAgent, probabilityAwareAgent];

export function llmPromptFixtures() {
  const positions: { seed: number; moves: string[]; seat: number; prompt: string; legal: string[] }[] = [];
  for (let seed = 1; seed <= 24; seed += 1) {
    let state = createHeadsUpGame(seed);
    const moves: string[] = [];
    const history: string[] = [];
    let rngState = seed;
    while (state.street !== "showdown") {
      if (isBettingRoundComplete(state)) { state = dealNextStreet(state); continue; }
      const seat = state.currentPlayer;
      positions.push({
        seed, moves: [...moves], seat, prompt: describeSeat({ state, seat, history }),
        legal: legalActions(state, seat).map((action) => moveWords(action, state))
      });
      const out = BOTS[(seed + moves.length) % BOTS.length]!({ state, playerIndex: seat, rngState });
      rngState = out.rngState;
      history.push(`${state.street}: player ${seat + 1} ${moveWords(out.action, state)}`);
      moves.push(out.action.type);
      state = applyAction(state, out.action);
    }
  }
  const legal = [{ type: "fold" }, { type: "call", amount: 2 }, { type: "raise", amount: 4 }] as const;
  const answers = ["Call 2\nCheap.", "Raising here", "I'll bet", "checks", "<think>", "FOLD\nno", "  calls  ", "no idea"];
  return {
    systemPrompt: SYSTEM_PROMPT,
    talkPrefix: TALK_PREFIX,
    talkLines: TALK_LINES,
    positions,
    parseMove: answers.map((answer) => ({ answer, move: parseMove(answer, legal)?.type ?? null }))
  };
}

if (process.argv[1]?.endsWith("llm-py-fixtures.ts")) {
  writeFileSync(LLM_PROMPT_FIXTURE_PATH, JSON.stringify(llmPromptFixtures(), null, 1) + "\n");
  console.log(`wrote ${LLM_PROMPT_FIXTURE_PATH}`);
}
