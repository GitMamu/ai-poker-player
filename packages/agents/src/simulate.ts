import {
  applyAction,
  buildSidePots,
  createHeadsUpGame,
  dealNextStreet,
  event,
  isBettingRoundComplete,
  legalActions,
  showdown,
  settleSidePots,
  type GameEvent,
  type GameState
} from "@ai-poker/poker-engine";
import { emptyTelemetry, recordDecision, type Agent, type DecisionTelemetry } from "./index.js";

export type HandSimulation = Readonly<{
  seed: number;
  finalState: GameState;
  winnerIndexes: readonly number[];
  payouts: readonly number[];
  finalStacks: readonly number[];
  telemetry: readonly DecisionTelemetry[];
  events: readonly GameEvent[];
}>;

export function simulateHand(agents: readonly [Agent, Agent], seed: number): HandSimulation {
  let state = createHeadsUpGame(seed);
  const rngState = [seed >>> 0, (seed + 1) >>> 0];
  const telemetry = [emptyTelemetry(), emptyTelemetry()];
  const events: GameEvent[] = [event("hand-started", { seed })];
  let actionCount = 0;

  while (state.street !== "showdown" && actionCount < 200) {
    if (isBettingRoundComplete(state)) {
      state = dealNextStreet(state);
      events.push(event("street-dealt", { street: state.street, board: state.board }));
      continue;
    }
    const playerIndex = state.currentPlayer;
    const output = agents[playerIndex]({ state, playerIndex, rngState: rngState[playerIndex] });
    if (!legalActions(state).some((action) => JSON.stringify(action) === JSON.stringify(output.action))) {
      throw new Error(`Agent ${playerIndex} returned an illegal action`);
    }
    rngState[playerIndex] = output.rngState;
    telemetry[playerIndex] = recordDecision(telemetry[playerIndex], output.action);
    state = applyAction(state, output.action);
    events.push(event("action-taken", { playerIndex, action: output.action, street: state.street }));
    actionCount += 1;

    if (state.players.some((player) => player.folded) || isBettingRoundComplete(state)) {
      if (state.players.some((player) => player.folded)) break;
      state = dealNextStreet(state);
      events.push(event("street-dealt", { street: state.street, board: state.board }));
    }
  }

  if (state.street !== "showdown") {
    throw new Error(`Hand simulation exceeded the action limit for seed ${seed}`);
  }
  const foldedIndex = state.players.findIndex((player) => player.folded);
  const winnerIndexes = foldedIndex >= 0
    ? [foldedIndex === 0 ? 1 : 0]
    : state.street === "showdown"
      ? showdown(state)
      : [];
  const contributions = state.players.map((player) => ({ amount: player.committed, folded: player.folded }));
  const payouts = winnerIndexes.length > 0
    ? settleSidePots(contributions, buildSidePots(contributions).map((pot) => showdown(state, pot.eligiblePlayers)), state.button).payouts
    : state.players.map(() => 0);
  const finalStacks = state.players.map((player, index) => player.stack + payouts[index]);
  events.push(event("hand-finished", { winnerIndexes, pot: state.pot }));
  return { seed, finalState: state, winnerIndexes, payouts, finalStacks, telemetry, events };
}
