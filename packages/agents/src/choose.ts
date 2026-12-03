import { mulberry32, type Action } from "@ai-poker/poker-engine";
import type { AgentOutput, BotReason } from "./index.js";

/**
 * Plays actions[index] and works out the next random state. The next state depends only on the
 * current one, never on the move or the reason, so recording a reason cannot change later moves.
 */
export function chooseAction(actions: readonly Action[], index: number, rngState: number, reason?: BotReason): AgentOutput {
  const action = actions[index];
  if (!action) throw new Error("Agent selected an unavailable action");
  const random = mulberry32(rngState);
  random();
  const next = Math.floor(random() * 0x1_0000_0000) >>> 0;
  return reason ? { action, rngState: next, reason } : { action, rngState: next };
}
