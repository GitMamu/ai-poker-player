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
  type GameState
} from "@ai-poker/poker-engine";
import { emptyTelemetry, recordDecision, type Agent, type DecisionTelemetry } from "./index.js";

/**
 * Hands and evaluations at tables of 2 to 8 seats (roadmap 2.8). The heads-up tools in simulate.ts and
 * evaluate.ts stay as they are; at two seats these give the same results (table.test.ts checks it).
 */

export type TableHand = Readonly<{
  seed: number;
  finalState: GameState;
  payouts: readonly number[];
  /** Chips each seat won or lost in the hand. They always add up to zero. */
  netChips: readonly number[];
  telemetry: readonly DecisionTelemetry[];
}>;

/** Plays one hand with `agents[i]` in seat i (seat 0 is the button). Each seat's RNG starts at seed + seat. */
export function simulateTableHand(agents: readonly Agent[], seed: number): TableHand {
  let state = createMultiwayGame(seed, agents.length);
  const rngState = agents.map((_, index) => (seed + index) >>> 0);
  const telemetry = agents.map(() => emptyTelemetry());
  let actionCount = 0;

  while (state.street !== "showdown") {
    if (isBettingRoundComplete(state)) {
      state = dealNextStreet(state);
      continue;
    }
    const playerIndex = state.currentPlayer;
    const legal = legalActions(state);
    if (legal.length === 0) throw new Error(`No legal action for seat ${playerIndex} on seed ${seed}`);
    const output = agents[playerIndex]!({ state, playerIndex, rngState: rngState[playerIndex]! });
    if (!legal.some((action) => action.type === output.action.type && action.amount === output.action.amount)) {
      throw new Error(`Agent ${playerIndex} returned an illegal action`);
    }
    rngState[playerIndex] = output.rngState;
    telemetry[playerIndex] = recordDecision(telemetry[playerIndex]!, output.action);
    state = applyAction(state, output.action);
    actionCount += 1;
    if (actionCount > 400) throw new Error(`Hand exceeded the action limit for seed ${seed}`);
  }

  const contributions = state.players.map((player) => ({ amount: player.committed, folded: player.folded }));
  const winnersByPot = buildSidePots(contributions).map((pot) => showdown(state, pot.eligiblePlayers));
  const { payouts } = settleSidePots(contributions, winnersByPot, state.button);
  const netChips = state.players.map((player, index) => player.stack + payouts[index]! - DEFAULT_STACK);
  return { seed, finalState: state, payouts, netChips, telemetry };
}

export type TableEvaluation = Readonly<{
  seed: number;
  seats: number;
  deals: number;
  /** Hands played: every deal is played once with the candidate in each seat. */
  hands: number;
  /** The candidate's mean chips per hand, and its 95% range from the per-deal averages. */
  meanChipsPerHand: number;
  confidence95ChipsPerHand: readonly [number, number];
  candidateTelemetry: DecisionTelemetry;
}>;

/**
 * How `candidate` does at a table with `field` in the other seats, on the same cards for everyone.
 *
 * Each deal is played once per seat: the line-up [candidate, ...field] is rotated one seat at a time, so
 * the candidate holds every seat's cards and position once, and so does every member of the field. This is
 * the multi-seat version of a mirrored heads-up deal: the luck of the cards cancels out across a deal.
 * At two seats it is a mirrored deal, and the mean is half of evaluateMirroredMatchup's chips per deal.
 */
export function evaluateTable(candidate: Agent, field: readonly Agent[], startSeed: number, deals: number): TableEvaluation {
  const seats = field.length + 1;
  checkTable(seats, startSeed, deals);
  const { perDeal, candidateTelemetry } = playDeals(candidate, field, startSeed, deals);
  const [mean, low, high] = meanWithRange(perDeal);
  return {
    seed: startSeed,
    seats,
    deals,
    hands: deals * seats,
    meanChipsPerHand: mean,
    confidence95ChipsPerHand: [low, high],
    candidateTelemetry
  };
}

export type TableComparison = Readonly<{
  seed: number;
  seats: number;
  deals: number;
  /** Extra chips per hand that `changed` wins over `baseline` in the same seats on the same deals. */
  meanGainPerHand: number;
  confidence95GainPerHand: readonly [number, number];
}>;

/**
 * Paired comparison: `changed` and `baseline` each play every deal against the same field, and the range
 * comes from the per-deal differences, so the luck of the cards cancels out. Used for small gains such as
 * the Reader's over the plain Thinker.
 */
export function compareOnTable(
  changed: Agent,
  baseline: Agent,
  field: readonly Agent[],
  startSeed: number,
  deals: number
): TableComparison {
  checkTable(field.length + 1, startSeed, deals);
  const a = playDeals(changed, field, startSeed, deals).perDeal;
  const b = playDeals(baseline, field, startSeed, deals).perDeal;
  const [mean, low, high] = meanWithRange(a.map((value, index) => value - b[index]!));
  return { seed: startSeed, seats: field.length + 1, deals, meanGainPerHand: mean, confidence95GainPerHand: [low, high] };
}

function checkTable(seats: number, startSeed: number, deals: number): void {
  if (seats < 2 || seats > 8) throw new Error("a table needs 2 to 8 seats");
  if (!Number.isInteger(deals) || deals < 2) throw new Error("deals must be an integer of at least 2");
  if (!Number.isSafeInteger(startSeed) || startSeed > Number.MAX_SAFE_INTEGER - (deals - 1)) {
    throw new Error("seed range must use safe integers");
  }
  if (deals > 2 ** 32) throw new Error("seed range cannot exceed the 32-bit seed period");
}

/** The candidate's mean chips per hand on each deal, over one hand in every seat. */
function playDeals(candidate: Agent, field: readonly Agent[], startSeed: number, deals: number) {
  const lineUp = [candidate, ...field];
  const seats = lineUp.length;
  const perDeal: number[] = [];
  let candidateTelemetry = emptyTelemetry();
  for (let offset = 0; offset < deals; offset += 1) {
    const seed = startSeed + offset;
    let dealChips = 0;
    for (let seat = 0; seat < seats; seat += 1) {
      // Seat s gets lineUp[(s - seat) mod seats], so the candidate sits in `seat`.
      const agents = lineUp.map((_, index) => lineUp[(index - seat + seats) % seats]!);
      const hand = simulateTableHand(agents, seed);
      dealChips += hand.netChips[seat]!;
      candidateTelemetry = addTelemetry(candidateTelemetry, hand.telemetry[seat]!);
    }
    perDeal.push(dealChips / seats);
  }
  return { perDeal, candidateTelemetry };
}

/** Mean and 95% range (normal approximation) of per-deal values. */
function meanWithRange(values: readonly number[]): [number, number, number] {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const sd = Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1));
  const margin = 1.96 * sd / Math.sqrt(values.length);
  return [mean, mean - margin, mean + margin];
}

function addTelemetry(left: DecisionTelemetry, right: DecisionTelemetry): DecisionTelemetry {
  return {
    decisions: left.decisions + right.decisions,
    folds: left.folds + right.folds,
    checks: left.checks + right.checks,
    calls: left.calls + right.calls,
    raises: left.raises + right.raises
  };
}
