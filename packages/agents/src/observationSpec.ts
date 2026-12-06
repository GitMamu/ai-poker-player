import {
  isBettingRoundComplete,
  legalActions,
  MAX_RAISES_PER_ROUND,
  type Action,
  type Card,
  type GameState
} from "@ai-poker/poker-engine";

/**
 * Observation and action spec, version 1 (roadmap 3.1). The written spec is docs/observation-spec.md; the
 * Python twin is ml/poker_ml/observation.py, and both must give identical numbers on the shared fixtures in
 * ml/fixtures/observation-v1.json. Change the layout only together with OBSERVATION_VERSION, the spec, the
 * Python code and the fixtures.
 */
export const OBSERVATION_VERSION = 1;

/** Seat slots, enough for the largest table (8 seats). Smaller tables leave the last slots at zero. */
export const MAX_SEATS = 8;
export const SEAT_FEATURES = 8;
const SUITS = ["clubs", "diamonds", "hearts", "spades"] as const;
const STREETS = ["preflop", "flop", "turn", "river"] as const;

export const OBSERVATION_LAYOUT = {
  holeCards: { offset: 0, size: 52 },
  board: { offset: 52, size: 52 },
  street: { offset: 104, size: 4 },
  betting: { offset: 108, size: 6 },
  seats: { offset: 114, size: MAX_SEATS * SEAT_FEATURES }
} as const;
export const OBSERVATION_SIZE = 114 + MAX_SEATS * SEAT_FEATURES; // 178

/** The network's three outputs. Fixed-limit, so a raise has one size and needs no amount. */
export const ACTION_SPACE = ["fold", "check-or-call", "raise"] as const;
export type ActionIndex = 0 | 1 | 2;

/** 0 to 51: rank 2 is 0 to 3 and the ace 48 to 51, suits in the order clubs, diamonds, hearts, spades. */
export function cardIndex(card: Card): number {
  return (card.rank - 2) * 4 + SUITS.indexOf(card.suit);
}

/**
 * What `playerIndex` can see, as OBSERVATION_SIZE numbers. Uses only public information and the player's own
 * hole cards: never the deck or another player's cards (a test checks this). Chips are divided by 100 big
 * blinds, a full starting stack, so they fall between 0 and about 1.
 */
export function encodeObservation(state: GameState, playerIndex: number): number[] {
  const seats = state.players.length;
  const self = state.players[playerIndex];
  if (!self) throw new Error(`No player in seat ${playerIndex}`);
  if (seats < 2 || seats > MAX_SEATS) throw new Error(`a table needs 2 to ${MAX_SEATS} seats`);
  const street = STREETS.indexOf(state.street as (typeof STREETS)[number]);
  if (street < 0) throw new Error("no decision is made at showdown");

  const out = new Array<number>(OBSERVATION_SIZE).fill(0);
  const scale = 100 * state.bigBlind;
  for (const card of self.holeCards) out[OBSERVATION_LAYOUT.holeCards.offset + cardIndex(card)] = 1;
  for (const card of state.board) out[OBSERVATION_LAYOUT.board.offset + cardIndex(card)] = 1;
  out[OBSERVATION_LAYOUT.street.offset + street] = 1;

  const toCall = Math.max(0, state.currentBet - self.streetCommitted);
  const opponents = state.players.filter((player, index) => index !== playerIndex && !player.folded).length;
  const betting = OBSERVATION_LAYOUT.betting.offset;
  out[betting] = state.pot / scale;
  out[betting + 1] = toCall / scale;
  out[betting + 2] = toCall > 0 ? toCall / (state.pot + toCall) : 0;
  out[betting + 3] = state.raisesThisRound / MAX_RAISES_PER_ROUND;
  out[betting + 4] = opponents / (MAX_SEATS - 1);
  out[betting + 5] = seats / MAX_SEATS;

  // Slot 0 is the player, then the next seats in turn order, so the same slot means the same position
  // relative to the player at any table size.
  for (let slot = 0; slot < seats; slot += 1) {
    const seat = (playerIndex + slot) % seats;
    const player = state.players[seat]!;
    const base = OBSERVATION_LAYOUT.seats.offset + slot * SEAT_FEATURES;
    out[base] = 1;
    out[base + 1] = player.folded ? 1 : 0;
    out[base + 2] = player.stack / scale;
    out[base + 3] = player.committed / scale;
    out[base + 4] = player.streetCommitted / scale;
    out[base + 5] = seat === state.button ? 1 : 0;
    out[base + 6] = state.actedThisRound[seat] ? 1 : 0;
    out[base + 7] = player.stack === 0 && !player.folded ? 1 : 0;
  }
  return out;
}

/** 1 for each of ACTION_SPACE that is legal now, else 0. All zero when the player has no decision. */
export function legalActionMask(state: GameState, playerIndex: number): [number, number, number] {
  const types = new Set(legalActions(state, playerIndex).map((action) => action.type));
  return [types.has("fold") ? 1 : 0, types.has("check") || types.has("call") ? 1 : 0, types.has("raise") ? 1 : 0];
}

/** The engine action for a network output. Throws if the mask does not allow it. */
export function actionForIndex(state: GameState, playerIndex: number, index: ActionIndex): Action {
  const legal = legalActions(state, playerIndex);
  const wanted = index === 0 ? ["fold"] : index === 1 ? ["check", "call"] : ["raise"];
  const found = legal.find((action) => wanted.includes(action.type));
  if (!found) throw new Error(`${ACTION_SPACE[index]} is not legal here`);
  return found;
}

/** Whether `playerIndex` has a decision to make, which is when an observation is taken. */
export function hasDecision(state: GameState, playerIndex: number): boolean {
  return state.street !== "showdown" && !isBettingRoundComplete(state) && state.currentPlayer === playerIndex &&
    legalActions(state, playerIndex).length > 0;
}
