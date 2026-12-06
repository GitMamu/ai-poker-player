import {
  aggressiveAgent,
  checkOrCallAgent,
  conservativeAgent,
  encodeObservation,
  hasDecision,
  legalActionMask,
  OBSERVATION_SIZE,
  OBSERVATION_VERSION,
  probabilityAwareAgent,
  randomAgent,
  type Agent
} from "@ai-poker/agents";
import { applyAction, createMultiwayGame, dealNextStreet, isBettingRoundComplete, type GameState } from "@ai-poker/poker-engine";

/**
 * Shared fixtures for the observation spec (roadmap 3.1): seeded hands at 2, 3, 6 and 8 seats, every decision
 * recorded with the state as the player sees it, the TypeScript encoding and the action mask. The Python
 * encoder (ml/poker_ml/observation.py) must reproduce them exactly. Rebuilt by npm run observation:fixtures.
 */
export const OBSERVATION_FIXTURE_PATH = "ml/fixtures/observation-v1.json";

const BOTS: readonly Agent[] = [aggressiveAgent, randomAgent, checkOrCallAgent, probabilityAwareAgent, conservativeAgent];
const TABLES = [
  { seats: 2, stack: 200, seeds: [1, 2, 3] },
  { seats: 3, stack: 200, seeds: [4, 5] },
  { seats: 6, stack: 200, seeds: [6, 7] },
  { seats: 8, stack: 200, seeds: [8] },
  // Short stacks, so players go all-in and the all-in features and masks are covered.
  { seats: 3, stack: 12, seeds: [9, 10] },
  { seats: 6, stack: 8, seeds: [11] }
] as const;

export type ObservationCase = Readonly<{
  seats: number;
  seed: number;
  playerIndex: number;
  /** The state with the deck and every other player's hole cards removed. */
  state: GameState;
  observation: readonly number[];
  mask: readonly number[];
}>;

/** What the player may see: no deck, no other player's hole cards. */
export function visibleState(state: GameState, playerIndex: number): GameState {
  return {
    ...state,
    deck: [],
    players: state.players.map((player, index) => (index === playerIndex ? player : { ...player, holeCards: [] }))
  };
}

export function buildObservationFixtures() {
  const cases: ObservationCase[] = [];
  for (const table of TABLES) {
    for (const seed of table.seeds) {
      let state = createMultiwayGame(seed, table.seats, table.stack);
      const rng = Array.from({ length: table.seats }, (_, index) => (seed + index) >>> 0);
      while (state.street !== "showdown") {
        if (isBettingRoundComplete(state)) {
          state = dealNextStreet(state);
          continue;
        }
        const playerIndex = state.currentPlayer;
        if (!hasDecision(state, playerIndex)) throw new Error(`seat ${playerIndex} has no decision on seed ${seed}`);
        const seen = visibleState(state, playerIndex);
        cases.push({
          seats: table.seats,
          seed,
          playerIndex,
          state: seen,
          observation: encodeObservation(seen, playerIndex),
          mask: legalActionMask(seen, playerIndex)
        });
        const output = BOTS[(playerIndex + seed) % BOTS.length]!({ state, playerIndex, rngState: rng[playerIndex]! });
        rng[playerIndex] = output.rngState;
        state = applyAction(state, output.action);
      }
    }
  }
  return { version: OBSERVATION_VERSION, size: OBSERVATION_SIZE, cases };
}
