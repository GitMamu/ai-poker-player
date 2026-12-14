import { evaluateTable, simulateTableHand, type Agent } from "@ai-poker/agents";
import {
  applyAction,
  buildSidePots,
  createMultiwayGame,
  dealNextStreet,
  DEFAULT_STACK,
  isBettingRoundComplete,
  legalActions,
  settleSidePots,
  showdown,
  type Action
} from "@ai-poker/poker-engine";
import { describeSeat, moveWords, parseMove, SYSTEM_PROMPT } from "../speedTest/prompt.js";

/**
 * The language-model gate (roadmap 5, step 5). The model plays heads-up in the TypeScript engine on recorded
 * deals: every deal twice, once from each seat, against each opponent, exactly as the network gate's
 * evaluateTable does, so the cards are the same for the model and for its teacher. Each decision of the model is
 * also asked of the teacher (the network it learned from), which gives how often they agree in real play.
 *
 * The answer's first line must name a legal move. An answer that does not is counted and replaced by check, or
 * fold when check is not allowed, so one bad answer cannot stop the run.
 */

export type Ask = (messages: readonly { role: string; content: string }[]) => Promise<string>;

export type GateOpponentReport = Readonly<{
  opponent: string;
  deals: number;
  hands: number;
  decisions: number;
  illegal: number;
  sameAsTeacher: number;
  /** Chips per hand with 95% ranges, the model's and its teacher's on the same deals and seats. */
  model: readonly [number, number, number];
  teacher: readonly [number, number, number];
  /** The model's chips per hand minus the teacher's, deal by deal, so the luck of the cards cancels out. */
  gain: readonly [number, number, number];
  /** Up to five answers that were not a legal move, for the record. */
  badAnswers: readonly string[];
  /**
   * Every question the model was asked and its answer. ml/llm/compare_precision.py asks the full 16-bit model the
   * same questions, which measures what shrinking to 4 bits costs on exactly the same positions (open problem 2).
   */
  asked: readonly Readonly<{ prompt: string; answer: string }>[];
}>;

/** Mean and 95% range (normal approximation), as the network gate computes them. */
export function meanWithRange(values: readonly number[]): readonly [number, number, number] {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  if (values.length < 2) return [mean, mean, mean];
  const sd = Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1));
  const margin = (1.96 * sd) / Math.sqrt(values.length);
  return [mean, mean - margin, mean + margin];
}

const sameMove = (left: Action, right: Action) => left.type === right.type;

/** One heads-up hand with the model in `modelSeat`, mirroring simulateTableHand step for step. */
async function playHand(ask: Ask, teacher: Agent, opponent: Agent, seed: number, modelSeat: number, tally: Tally): Promise<number> {
  let state = createMultiwayGame(seed, 2);
  const rngState = [seed >>> 0, (seed + 1) >>> 0];
  const history: string[] = [];
  let teacherRng = rngState[modelSeat]!;
  let actions = 0;
  while (state.street !== "showdown") {
    if (isBettingRoundComplete(state)) {
      state = dealNextStreet(state);
      continue;
    }
    const seat = state.currentPlayer;
    const legal = legalActions(state);
    let action: Action;
    if (seat === modelSeat) {
      const prompt = describeSeat({ state, seat, history });
      const answer = await ask([
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: prompt }
      ]);
      tally.asked.push({ prompt, answer });
      const parsed = parseMove(answer, legal);
      if (!parsed) {
        tally.illegal += 1;
        if (tally.badAnswers.length < 5) tally.badAnswers.push(answer);
      }
      action = parsed ?? legal.find((move) => move.type === "check") ?? legal.find((move) => move.type === "fold")!;
      // The teacher's choice in the same spot, with its own random stream for this seat, advanced as it would be in
      // its own play. It only counts agreement and never changes the hand. A non-answer never agrees.
      const asked = teacher({ state, playerIndex: seat, rngState: teacherRng });
      teacherRng = asked.rngState;
      if (parsed && sameMove(asked.action, parsed)) tally.same += 1;
      tally.decisions += 1;
    } else {
      const out = opponent({ state, playerIndex: seat, rngState: rngState[seat]! });
      rngState[seat] = out.rngState;
      action = out.action;
    }
    history.push(`${state.street}: player ${seat + 1} ${moveWords(action, state)}`);
    state = applyAction(state, action);
    actions += 1;
    if (actions > 400) throw new Error(`Hand exceeded the action limit for seed ${seed}`);
  }
  const contributions = state.players.map((player) => ({ amount: player.committed, folded: player.folded }));
  const winners = buildSidePots(contributions).map((pot) => showdown(state, pot.eligiblePlayers));
  const { payouts } = settleSidePots(contributions, winners, state.button);
  return state.players[modelSeat]!.stack + payouts[modelSeat]! - DEFAULT_STACK;
}

type Tally = { decisions: number; illegal: number; same: number; badAnswers: string[]; asked: { prompt: string; answer: string }[] };

export async function gateAgainst(
  ask: Ask,
  teacher: Agent,
  opponent: { id: string; agent: Agent },
  startSeed: number,
  deals: number,
  onHand: (done: number) => void = () => undefined
): Promise<GateOpponentReport> {
  const tally: Tally = { decisions: 0, illegal: 0, same: 0, badAnswers: [], asked: [] };
  const perDeal: number[] = [];
  for (let offset = 0; offset < deals; offset += 1) {
    let chips = 0;
    // As in evaluateTable: the line-up is rotated one seat at a time, so the model holds both seats' cards.
    for (let seat = 0; seat < 2; seat += 1) {
      chips += await playHand(ask, teacher, opponent.agent, startSeed + offset, seat, tally);
      onHand(offset * 2 + seat + 1);
    }
    perDeal.push(chips / 2);
  }
  const teacherPerDeal = Array.from({ length: deals }, (_, offset) => {
    const seed = startSeed + offset;
    const first = simulateTableHand([teacher, opponent.agent], seed).netChips[0]!;
    const second = simulateTableHand([opponent.agent, teacher], seed).netChips[1]!;
    return (first + second) / 2;
  });
  return {
    opponent: opponent.id,
    deals,
    hands: deals * 2,
    decisions: tally.decisions,
    illegal: tally.illegal,
    sameAsTeacher: tally.same,
    model: meanWithRange(perDeal),
    teacher: meanWithRange(teacherPerDeal),
    gain: meanWithRange(perDeal.map((value, index) => value - teacherPerDeal[index]!)),
    badAnswers: tally.badAnswers,
    asked: tally.asked
  };
}

/** The teacher's chips per hand on the same deals, the way the network gate measures it (a cross-check). */
export const teacherOnTable = (teacher: Agent, opponent: Agent, startSeed: number, deals: number) =>
  evaluateTable(teacher, [opponent], startSeed, deals).meanChipsPerHand;

/** Seeds of the language-model gate, apart from every training, gate and data range (see roadmap 5). */
export const LLM_GATE_SEED = 195_000_000;
/** Opponents of the gate: the Thinker, the evolved rule bot and the Calculator. */
export const LLM_GATE_OPPONENTS = ["search", "champion", "probability"] as const;
export const LLM_GATE_LEGAL_SHARE = 0.99;

export type GateCheck = Readonly<{ rule: string; passed: boolean }>;

/**
 * The model passes when it answers with a legal move almost always, and against no opponent does clearly worse
 * than its teacher on the same deals (the upper end of the gain's 95% range is not below zero).
 */
export function llmGateChecks(reports: readonly GateOpponentReport[]): GateCheck[] {
  const decisions = reports.reduce((sum, report) => sum + report.decisions, 0);
  const illegal = reports.reduce((sum, report) => sum + report.illegal, 0);
  const legalShare = decisions === 0 ? 0 : 1 - illegal / decisions;
  return [
    { rule: `at least ${LLM_GATE_LEGAL_SHARE * 100}% legal answers (${(legalShare * 100).toFixed(1)}%)`, passed: decisions > 0 && legalShare >= LLM_GATE_LEGAL_SHARE },
    ...reports.map((report) => ({
      rule: `not clearly worse than its teacher against ${report.opponent} (gain ${report.gain[0].toFixed(3)}, 95% range ${report.gain[1].toFixed(3)} to ${report.gain[2].toFixed(3)})`,
      passed: report.gain[2] >= 0
    }))
  ];
}
