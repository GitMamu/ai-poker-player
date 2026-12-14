import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Agent } from "@ai-poker/agents";
import {
  applyAction,
  createHeadsUpGame,
  dealNextStreet,
  isBettingRoundComplete,
  legalActions,
  type Action,
  type HandCategory
} from "@ai-poker/poker-engine";
import { resolveBot } from "../apps/web/src/bots.js";
import { helperOdds, potOddsNeeded } from "../apps/web/src/odds.js";
import { describeSeat, moveWords, SYSTEM_PROMPT } from "../apps/web/src/speedTest/prompt.js";
import { talkLine, TALK_PREFIX, type TalkMove } from "../apps/web/src/llm/tasks.js";
import { buildChatExamples, buildCoachExamples, buildExplainExamples } from "./llm-tasks-data.js";
import { currentChampion, loadHall, loadModelAgent, memberAgent, sha256 } from "./promotion.js";

/**
 * Training text for the language model (roadmap 5, step 3). The champion network plays heads-up from seeded
 * deals against a rotation of opponents; every decision of the champion becomes one chat example: the position
 * as its seat may see it (the same text the game will send the model) and an answer of the champion's move plus
 * one sentence of reasons.
 *
 * Version 1 reasons with the Thinker's numbers: the hand made so far, its simulated chance to win against one
 * random hand, and the pot odds a call needs. A sentence whose numbers point to another move (a fold with enough
 * equity to call, a call without it, a value bet with a weak hand) is not used, because it would teach the model
 * reasons that contradict its moves (the lesson of roadmap 4.5); that decision gets version 0's sentence instead,
 * the price and the network's own preference, which can never contradict. Whole hands go to either the training
 * or the held-out file (every fifth hand held out), so no position is in both.
 *
 *   npm run llm:data -- --hands 4000 --out ml/llm/data/v1
 */
export const LLM_DATA_SEED = 190_000_000; // apart from training (30M to 160M), the gate (80M to 90M) and the critique (180M)
export const LLM_DATA_VERSION = 2;
/**
 * How much of each other job version 2 adds (roadmap 5.3 and 5.4): hands for explanations (two decisions each),
 * hands for coach questions (two questions each) and chat lines. Each job has its own seeds, apart from the moves'.
 */
export const LLM_TASK_DATA = { explainHands: 1_800, coachHands: 2_000, chatLines: 2_500 } as const;
const TASK_SEEDS = { explain: 1_000_000, coach: 2_000_000, chat: 3_000_000 } as const;
/** Opponents, in turn by hand: itself, the Thinker, the evolved rule bot, the Calculator, and two simple styles. */
export const LLM_DATA_OPPONENTS = ["self", "search", "champion", "probability", "aggressive", "conservative"] as const;
/** Run-outs per equity estimate: the share is then within about 3 points, enough for a rounded percentage. */
export const LLM_DATA_ITERATIONS = 1_000;

export type ChatExample = { messages: { role: "system" | "user" | "assistant"; content: string }[] };
export type ReasonKind = "equity" | "fallback";

const percent = (share: number) => `${Math.round(share * 100)}%`;

const MADE: Readonly<Record<HandCategory, string>> = {
  "high-card": "no pair yet", pair: "a pair", "two-pair": "two pair", "three-of-a-kind": "three of a kind",
  straight: "a straight", flush: "a flush", "full-house": "a full house", "four-of-a-kind": "four of a kind",
  "straight-flush": "a straight flush"
};

/** Version 0's sentence: the price of a call and how strongly the network preferred its move. Never contradicts. */
export function fallbackReason(action: Action, pot: number, toCall: number, shares: { fold?: number; call?: number; raise?: number }): string {
  const share = action.type === "fold" ? shares.fold : action.type === "raise" ? shares.raise : shares.call;
  const preference = share === undefined ? "" : `, and my strategy picks this move ${percent(share)} of the time here`;
  if (toCall === 0) return `Nothing to call into a pot of ${pot}${preference}.`;
  return `Calling costs ${toCall} into a pot of ${pot}, so a call must win ${percent(potOddsNeeded(pot, toCall))} of the time${preference}.`;
}

/**
 * The Thinker-style sentence, or null when its numbers would argue for another move. A bet or raise counts as
 * value when the hand wins at least half the time; below that it is not explained by equity at all.
 */
export function equityReason(action: Action, made: HandCategory, equity: number, pot: number, toCall: number): string | null {
  const hand = `I have ${MADE[made]} and win about ${percent(equity)} against a random hand`;
  const needed = potOddsNeeded(pot, toCall);
  switch (action.type) {
    case "fold": return toCall > 0 && equity < needed ? `${hand}, less than the ${percent(needed)} a call needs.` : null;
    case "call": return equity >= needed ? `${hand}, more than the ${percent(needed)} a call needs.` : null;
    case "check": return toCall === 0 && equity < 0.5 ? `${hand}, so I take the free card instead of betting.` : null;
    case "raise": return equity >= 0.5 ? `${hand}, strong enough to put more chips in.` : null;
  }
}

export type BuildResult = { train: ChatExample[]; heldOut: ChatExample[]; reasons: Record<ReasonKind, number>; moves: Record<string, number> };

/**
 * The move examples. With `talk` (data version 2) each answer ends with a line of table talk, "Says: ...", picked
 * from TALK_LINES by the move; version 1 had the move and the reason only.
 */
export function buildExamples(champion: Agent, opponents: readonly (Agent | "self")[], hands: number, seed: number, talk = false): BuildResult {
  const result: BuildResult = { train: [], heldOut: [], reasons: { equity: 0, fallback: 0 }, moves: {} };
  let rngState = seed;
  for (let hand = 0; hand < hands; hand += 1) {
    const opponent = opponents[hand % opponents.length]!;
    const championSeat = Math.floor(hand / opponents.length) % 2; // both seats against every opponent
    let state = createHeadsUpGame(seed + hand);
    const history: string[] = [];
    const target = hand % 5 === 4 ? result.heldOut : result.train;
    let decision = 0;
    while (state.street !== "showdown") {
      const seat = state.currentPlayer;
      const learner = opponent === "self" || seat === championSeat;
      const agent = seat === championSeat || opponent === "self" ? champion : opponent;
      const out = agent({ state, playerIndex: seat, rngState });
      rngState = out.rngState;
      const { action } = out;
      if (!legalActions(state, seat).some((legal) => legal.type === action.type)) throw new Error("a bot chose an illegal move");
      const move = moveWords(action, state);
      if (learner) {
        const me = state.players[seat]!;
        const toCall = Math.max(0, state.currentBet - me.streetCommitted);
        const odds = helperOdds({
          hole: me.holeCards, board: state.board, opponents: 1, seed: seed + hand * 64 + decision, iterations: LLM_DATA_ITERATIONS
        });
        const byEquity = equityReason(action, odds.current, odds.win + odds.tie, state.pot, toCall);
        const reason = byEquity ?? fallbackReason(action, state.pot, toCall, {
          fold: out.reason?.foldShare, call: out.reason?.callShare, raise: out.reason?.raiseShare
        });
        result.reasons[byEquity ? "equity" : "fallback"] += 1;
        const word = move.split(" ")[0]!;
        result.moves[word] = (result.moves[word] ?? 0) + 1;
        target.push({
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: describeSeat({ state, seat, history }) },
            {
              role: "assistant",
              content: `${move[0]!.toUpperCase()}${move.slice(1)}\n${reason}` +
                (talk ? `\n${TALK_PREFIX}${talkLine(word as TalkMove, seed + hand * 64 + decision)}` : "")
            }
          ]
        });
      }
      decision += 1;
      history.push(`${state.street}: player ${seat + 1} ${move}`);
      state = applyAction(state, action);
      if (state.street !== "showdown" && isBettingRoundComplete(state)) state = dealNextStreet(state);
    }
  }
  return result;
}

const jsonLines = (examples: readonly { messages: readonly { role: string; content: string }[] }[]) => examples.map((example) => JSON.stringify(example)).join("\n") + "\n";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const option = (name: string, fallback: string) => {
    const index = process.argv.indexOf(name);
    return index >= 0 && process.argv[index + 1] ? process.argv[index + 1]! : fallback;
  };
  const champion = currentChampion(loadHall());
  const custom = process.argv.includes("--model");
  const modelPath = option("--model", `ml/models/${champion.name}.json`);
  const hands = Number(option("--hands", "60"));
  const seed = Number(option("--seed", String(LLM_DATA_SEED)));
  const out = option("--out", "ml/llm/data/sample");
  if (!Number.isInteger(hands) || hands < 5) throw new Error("--hands must be a whole number of at least 5");
  if (!Number.isSafeInteger(seed)) throw new Error("--seed must be a whole number");
  // The champion is checked against its hall-of-fame hash, so the data always comes from the promoted network.
  const agent = custom ? loadModelAgent(modelPath) : memberAgent(champion);
  const opponents = LLM_DATA_OPPONENTS.map((id) => (id === "self" ? "self" : resolveBot({ id }).agent));
  const moveData = buildExamples(agent, opponents, hands, seed, LLM_DATA_VERSION >= 2);
  const { reasons, moves } = moveData;
  // Version 2: the other jobs, built from the same bots, with the champion network as the Grandmaster.
  const named = ["search", "probability", "champion", "aggressive", "conservative", "check-call", "random"]
    .map((id) => ({ label: resolveBot({ id }).label, agent: resolveBot({ id }).agent }));
  const grandmaster = { label: "Grandmaster", agent };
  const scale = hands / 3_000; // a small --hands run makes a small sample of every job
  const count = (full: number) => Math.max(5, Math.round(full * scale));
  const explain = buildExplainExamples([...named, grandmaster], count(LLM_TASK_DATA.explainHands), seed + TASK_SEEDS.explain);
  const coach = buildCoachExamples(
    ["random", "check-call", "aggressive", "conservative", "probability", "search"].map((id) => resolveBot({ id }).agent).concat(agent),
    ["search", "probability", "champion", "aggressive", "conservative"].map((id) => resolveBot({ id }).agent).concat(agent),
    count(LLM_TASK_DATA.coachHands), seed + TASK_SEEDS.coach);
  const chat = buildChatExamples(count(LLM_TASK_DATA.chatLines), seed + TASK_SEEDS.chat);
  const train = [...moveData.train, ...explain.train, ...coach.train, ...chat.train];
  const heldOut = [...moveData.heldOut, ...explain.heldOut, ...coach.heldOut, ...chat.heldOut];
  const tasks = {
    move: { train: moveData.train.length, heldOut: moveData.heldOut.length },
    explain: { train: explain.train.length, heldOut: explain.heldOut.length },
    coach: { train: coach.train.length, heldOut: coach.heldOut.length },
    chat: { train: chat.train.length, heldOut: chat.heldOut.length }
  };
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "train.jsonl"), jsonLines(train));
  writeFileSync(join(out, "heldout.jsonl"), jsonLines(heldOut));
  const hash = (text: string) => createHash("sha256").update(text).digest("hex");
  const info = {
    version: LLM_DATA_VERSION, model: modelPath, modelSha256: sha256(modelPath), opponents: LLM_DATA_OPPONENTS,
    iterations: LLM_DATA_ITERATIONS, hands, seed, train: train.length, heldOut: heldOut.length, tasks, reasons, moves,
    sha256: { train: hash(jsonLines(train)), heldOut: hash(jsonLines(heldOut)) }
  };
  writeFileSync(join(out, "info.json"), JSON.stringify(info, null, 2) + "\n");
  console.log(JSON.stringify(info));
}
