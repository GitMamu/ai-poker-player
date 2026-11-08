import { Card, compareHandValues, createDeck, evaluateHand, shuffleDeck } from "./cards.js";
import { hashSeed } from "./seed.js";

export type Street = "preflop" | "flop" | "turn" | "river" | "showdown";
export type Action = Readonly<{ type: "fold" | "check" | "call" | "raise"; amount?: number }>;
export type PlayerState = Readonly<{ id: string; stack: number; committed: number; streetCommitted: number; folded: boolean; holeCards: readonly Card[] }>;
export type GameState = Readonly<{
  street: Street;
  deck: readonly Card[];
  board: readonly Card[];
  players: readonly PlayerState[];
  pot: number;
  currentBet: number;
  bigBlind: number;
  minRaise: number;
  raisesThisRound: number;
  actedThisRound: readonly boolean[];
  canRaise: readonly boolean[];
  currentPlayer: number;
  button: number;
}>;

export type EventSchemaVersion = 1 | 2;
export type GameEvent = Readonly<{ eventSchemaVersion: EventSchemaVersion; type: string; payload: unknown }>;

export const MAX_RAISES_PER_ROUND = 3;
export const DEFAULT_BIG_BLIND = 2;
export const DEFAULT_STACK = 200;

function nextEligiblePlayer(players: readonly PlayerState[], fromIndex: number): number {
  for (let offset = 1; offset <= players.length; offset += 1) {
    const index = (fromIndex + offset) % players.length;
    const player = players[index];
    if (player && !player.folded && player.stack > 0) return index;
  }
  return fromIndex;
}

export function createMultiwayGame(
  masterSeed: number,
  seatCount: number,
  stack = DEFAULT_STACK,
  bigBlind = DEFAULT_BIG_BLIND
): GameState {
  if (!Number.isSafeInteger(masterSeed)) throw new Error("masterSeed must be a safe integer");
  if (!Number.isInteger(seatCount) || seatCount < 2 || seatCount > 8) {
    throw new Error("seatCount must be an integer between 2 and 8");
  }
  if (!Number.isSafeInteger(stack) || !Number.isSafeInteger(bigBlind) ||
      stack <= bigBlind || bigBlind <= 0 || bigBlind % 2 !== 0 ||
      stack > Math.floor(Number.MAX_SAFE_INTEGER / seatCount)) {
    throw new Error("stack and bigBlind must be safe integers, with stack exceeding a positive even big blind and total chips within the safe integer range");
  }
  const deck = shuffleDeck(createDeck(), hashSeed(masterSeed, "deck"));
  const smallBlind = bigBlind / 2;
  const holeCards = Array.from({ length: seatCount }, () => [] as Card[]);
  let dealIndex = 0;
  for (let round = 0; round < 2; round += 1) {
    for (let playerIndex = 0; playerIndex < seatCount; playerIndex += 1) {
      holeCards[playerIndex]!.push(deck[dealIndex]!);
      dealIndex += 1;
    }
  }
  const button = 0;
  const smallBlindIndex = seatCount === 2 ? button : 1;
  const bigBlindIndex = seatCount === 2 ? 1 : 2;
  const players = Array.from({ length: seatCount }, (_, index) => {
    const blind = index === smallBlindIndex ? smallBlind : index === bigBlindIndex ? bigBlind : 0;
    return {
      id: index === button ? "button" : `seat-${index}`,
      stack: stack - blind,
      committed: blind,
      streetCommitted: blind,
      folded: false,
      holeCards: holeCards[index]!
    };
  });
  return {
    street: "preflop",
    deck: deck.slice(dealIndex),
    board: [],
    players,
    pot: smallBlind + bigBlind,
    currentBet: bigBlind,
    bigBlind,
    minRaise: bigBlind,
    raisesThisRound: 0,
    actedThisRound: Array.from({ length: seatCount }, () => false),
    canRaise: Array.from({ length: seatCount }, () => true),
    currentPlayer: seatCount === 2 ? button : 3 % seatCount,
    button
  };
}

export function createHeadsUpGame(masterSeed: number, stack = DEFAULT_STACK, bigBlind = DEFAULT_BIG_BLIND): GameState {
  return createMultiwayGame(masterSeed, 2, stack, bigBlind);
}

export function dealNextStreet(state: GameState): GameState {
  const cardsToDeal = state.street === "preflop" ? 3 : state.street === "flop" || state.street === "turn" ? 1 : 0;
  if (cardsToDeal === 0) {
    if (state.street === "river") return { ...state, street: "showdown" };
    return state;
  }
  const nextStreet: Street = state.street === "preflop" ? "flop" : state.street === "flop" ? "turn" : "river";
  return {
    ...state,
    street: nextStreet,
    players: state.players.map((player) => ({ ...player, streetCommitted: 0 })),
    board: [...state.board, ...state.deck.slice(0, cardsToDeal)],
    deck: state.deck.slice(cardsToDeal),
    currentBet: 0,
    minRaise: state.bigBlind,
    raisesThisRound: 0,
    actedThisRound: state.players.map(() => false),
    canRaise: state.players.map((player) => !player.folded && player.stack > 0),
    currentPlayer: nextEligiblePlayer(
      state.players.map((player) => ({ ...player, streetCommitted: 0 })),
      state.button
    )
  };
}

export function legalActions(state: GameState, playerIndex = state.currentPlayer): readonly Action[] {
  const player = state.players[playerIndex];
  if (state.street === "showdown" || !player || player.folded || player.stack <= 0 || isBettingRoundComplete(state)) return [];
  const toCall = Math.max(0, state.currentBet - player.streetCommitted);
  const canBetAgainstOpponent = state.players.some((opponent, index) =>
    index !== playerIndex && !opponent.folded && opponent.stack > 0
  );
  if (!canBetAgainstOpponent && toCall === 0) return [];
  const actions: Action[] = [{ type: "fold" }];
  if (toCall === 0) actions.push({ type: "check" });
  else actions.push({ type: "call", amount: Math.min(toCall, player.stack) });
  if (canBetAgainstOpponent && state.canRaise[playerIndex] !== false && state.raisesThisRound < MAX_RAISES_PER_ROUND && player.stack > toCall) {
    actions.push({ type: "raise", amount: Math.min(player.stack, toCall + state.minRaise) });
  }
  return actions;
}

export function applyAction(state: GameState, action: Action): GameState {
  if (!action || typeof action !== "object" || Object.keys(action).some((key) => key !== "type" && key !== "amount")) {
    throw new Error("Invalid action");
  }
  const player = state.players[state.currentPlayer];
  if (!player) throw new Error("No current player");
  const legal = legalActions(state).some((candidate) =>
    candidate.type === action.type && candidate.amount === action.amount
  );
  if (!legal) throw new Error(`Illegal action: ${action.type}`);
  const toCall = Math.max(0, state.currentBet - player.streetCommitted);
  let contribution = 0;
  let currentBet = state.currentBet;
  let minRaise = state.minRaise;
  let raisesThisRound = state.raisesThisRound;
  if (action.type === "call") contribution = Math.min(toCall, player.stack);
  if (action.type === "raise") {
    contribution = action.amount ?? 0;
    const newBet = player.streetCommitted + contribution;
    const raiseSize = newBet - currentBet;
    if (raiseSize < minRaise && contribution !== player.stack) throw new Error("Raise is below the minimum");
    currentBet = newBet;
    if (raiseSize >= minRaise) minRaise = raiseSize;
    raisesThisRound += 1;
  }
  const players = state.players.map((candidate, index) => {
    if (index !== state.currentPlayer) return candidate;
    return {
      ...candidate,
      stack: candidate.stack - contribution,
      committed: candidate.committed + contribution,
      streetCommitted: candidate.streetCommitted + contribution,
      folded: action.type === "fold"
    };
  });
  let canRaise = state.canRaise;
  if (action.type === "raise" && currentBet > state.currentBet && currentBet - state.currentBet >= state.minRaise) {
    canRaise = state.players.map((candidate, index) =>
      index !== state.currentPlayer && !candidate.folded && candidate.stack > 0
    );
  } else if (action.type === "raise") {
    canRaise = state.players.map((candidate, index) =>
      index !== state.currentPlayer && !candidate.folded && candidate.stack > 0 &&
      (state.canRaise[index] || candidate.streetCommitted === 0 || currentBet - candidate.streetCommitted >= state.minRaise)
    );
  } else {
    canRaise = state.canRaise.map((allowed, index) => index === state.currentPlayer ? false : allowed);
  }
  return {
    ...state,
    street: action.type === "fold" && players.filter((candidate) => !candidate.folded).length === 1
      ? "showdown"
      : state.street,
    players,
    pot: state.pot + contribution,
    currentBet,
    minRaise,
    raisesThisRound,
    actedThisRound: state.actedThisRound.map((acted, index) => index === state.currentPlayer ? true : acted),
    canRaise,
    currentPlayer: nextEligiblePlayer(players, state.currentPlayer)
  };
}

export function isBettingRoundComplete(state: GameState): boolean {
  const active = state.players.filter((player) => !player.folded);
  if (active.length <= 1) return true;
  const ableToAct = active.filter((player) => player.stack > 0);
  if (ableToAct.length <= 1) {
    return ableToAct.every((player) => player.streetCommitted >= state.currentBet);
  }
  return active.every((player) => player.stack === 0 || player.streetCommitted === state.currentBet) &&
    state.actedThisRound.every((acted, index) => acted || state.players[index].folded || state.players[index].stack === 0);
}

export function showdown(state: GameState, eligiblePlayers?: readonly number[]): readonly number[] {
  const eligible = eligiblePlayers ? new Set(eligiblePlayers) : undefined;
  const active = state.players
    .map((player, index) => ({ index, player }))
    .filter(({ index, player }) => !player.folded && (!eligible || eligible.has(index)))
  if (active.length <= 1) return active.map(({ index }) => index);
  if (state.board.length !== 5) throw new Error("Showdown requires a five-card board");
  const evaluated = active
    .map(({ index, player }) => ({ index, value: evaluateHand([...player.holeCards, ...state.board]) }));
  const best = evaluated.reduce((current, candidate) =>
    compareHandValues(candidate.value, current.value) > 0 ? candidate : current
  );
  return evaluated.filter(({ value }) => compareHandValues(value, best.value) === 0).map(({ index }) => index);
}

export function event(type: string, payload: unknown, eventSchemaVersion: EventSchemaVersion = 2): GameEvent {
  return { eventSchemaVersion, type, payload };
}
