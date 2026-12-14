import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  applyAction,
  createHeadsUpGame,
  dealNextStreet,
  isBettingRoundComplete,
  legalActions,
  type Action
} from "@ai-poker/poker-engine";
import { describeSeat, SYSTEM_PROMPT } from "../apps/web/src/speedTest/prompt.js";
import type { Agent } from "@ai-poker/agents";
import { currentChampion, loadHall, loadModelAgent, memberAgent, sha256 } from "./promotion.js";

/**
 * Training text for the language model (roadmap 5, step 3), version 0. The champion network plays heads-up
 * against itself from seeded deals; every decision becomes one chat example: the position as its seat may see
 * it (the same text the game will send the model) and an answer of the champion's move plus one sentence.
 *
 * The sentence only states facts the engine knows and the network's own preference for the move it made, so it
 * can never contradict the move (the lesson of roadmap 4.5). Whole hands go to either the training or the held-out
 * file (every fifth hand held out), so no position is in both.
 *
 *   npm run llm:data -- --hands 50 --out ml/llm/data/pipeline-sample
 */
export const LLM_DATA_SEED = 190_000_000; // apart from training (30M to 160M), the gate (80M to 90M) and the critique (180M)
export const LLM_DATA_VERSION = 0;

export type ChatExample = { messages: { role: "system" | "user" | "assistant"; content: string }[] };

/** The move in the words of the prompt's "Legal moves" line, which says "raise" for an opening bet too. */
const said = (action: Action) =>
  action.type === "raise" ? `raise ${action.amount}` : action.type === "call" ? `call ${action.amount}` : action.type;

const percent = (share: number) => `${Math.round(share * 100)}%`;

/** One sentence of facts behind the move: the price of a call and how strongly the network preferred its move. */
export function reasonFor(action: Action, pot: number, toCall: number, shares: { fold?: number; call?: number; raise?: number }): string {
  const share = action.type === "fold" ? shares.fold : action.type === "raise" ? shares.raise : shares.call;
  const preference = share === undefined ? "" : `, and my strategy picks this move ${percent(share)} of the time here`;
  if (toCall === 0) return `Nothing to call into a pot of ${pot}${preference}.`;
  return `Calling costs ${toCall} into a pot of ${pot}, so a call must win ${percent(toCall / (pot + toCall))} of the time${preference}.`;
}

export function buildExamples(agent: Agent, hands: number, seed: number): { train: ChatExample[]; heldOut: ChatExample[] } {
  const train: ChatExample[] = [];
  const heldOut: ChatExample[] = [];
  let rngState = seed;
  for (let hand = 0; hand < hands; hand += 1) {
    let state = createHeadsUpGame(seed + hand);
    const history: string[] = [];
    const target = hand % 5 === 4 ? heldOut : train;
    while (state.street !== "showdown") {
      const seat = state.currentPlayer;
      const me = state.players[seat]!;
      const toCall = Math.max(0, state.currentBet - me.streetCommitted);
      const prompt = describeSeat({ state, seat, history });
      const out = agent({ state, playerIndex: seat, rngState });
      rngState = out.rngState;
      const { action } = out;
      if (!legalActions(state, seat).some((legal) => legal.type === action.type)) throw new Error("the champion chose an illegal move");
      const move = said(action);
      const reason = reasonFor(action, state.pot, toCall, { fold: out.reason?.foldShare, call: out.reason?.callShare, raise: out.reason?.raiseShare });
      target.push({
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: prompt },
          { role: "assistant", content: `${move[0]!.toUpperCase()}${move.slice(1)}\n${reason}` }
        ]
      });
      history.push(`${state.street}: player ${seat + 1} ${move}`);
      state = applyAction(state, action);
      if (state.street !== "showdown" && isBettingRoundComplete(state)) state = dealNextStreet(state);
    }
  }
  return { train, heldOut };
}

const jsonLines = (examples: ChatExample[]) => examples.map((example) => JSON.stringify(example)).join("\n") + "\n";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const option = (name: string, fallback: string) => {
    const index = process.argv.indexOf(name);
    return index >= 0 && process.argv[index + 1] ? process.argv[index + 1]! : fallback;
  };
  const champion = currentChampion(loadHall());
  const custom = process.argv.includes("--model");
  const modelPath = option("--model", `ml/models/${champion.name}.json`);
  const hands = Number(option("--hands", "50"));
  const seed = Number(option("--seed", String(LLM_DATA_SEED)));
  if (!Number.isSafeInteger(seed)) throw new Error("--seed must be a whole number");
  const out = option("--out", "ml/llm/data/sample");
  if (!Number.isInteger(hands) || hands < 5) throw new Error("--hands must be a whole number of at least 5");
  // The champion is checked against its hall-of-fame hash, so the data always comes from the promoted network.
  const agent = custom ? loadModelAgent(modelPath) : memberAgent(champion);
  const { train, heldOut } = buildExamples(agent, hands, seed);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "train.jsonl"), jsonLines(train));
  writeFileSync(join(out, "heldout.jsonl"), jsonLines(heldOut));
  const sha = (text: string) => createHash("sha256").update(text).digest("hex");
  const info = {
    version: LLM_DATA_VERSION, model: modelPath, modelSha256: sha256(modelPath), hands, seed, train: train.length, heldOut: heldOut.length,
    sha256: { train: sha(jsonLines(train)), heldOut: sha(jsonLines(heldOut)) }
  };
  writeFileSync(join(out, "info.json"), JSON.stringify(info, null, 2) + "\n");
  console.log(JSON.stringify(info));
}
