import {
  applyAction,
  buildSidePots,
  createMultiwayGame,
  dealNextStreet,
  isBettingRoundComplete,
  settleSidePots,
  showdown,
  type Action,
  type GameEvent,
  type GameState,
  type Settlement
} from "@ai-poker/poker-engine";

export type ReplayResult = Readonly<{
  game: GameState;
  settlement: Settlement | null;
}>;

export function replayEvents(events: readonly GameEvent[]): ReplayResult {
  if (events.length === 0 || events[0]?.type !== "hand-started") {
    throw new Error("Replay must begin with a hand-started event");
  }
  const started = events[0];
  if (!started || !isHandStartedPayload(started.payload)) {
    throw new Error("Replay must start with a hand-started event");
  }
  const version = started.eventSchemaVersion;
  if (version !== 1 && version !== 2) throw new Error("Replay contains an unsupported event version");

  let game = createMultiwayGame(started.payload.seed, started.payload.seatCount);
  let unannouncedStreet: GameState["street"] | null = null;
  let settled = false;
  for (let index = 0; index < events.length; index += 1) {
    const entry = events[index]!;
    if (entry.eventSchemaVersion !== version) throw new Error("Replay contains a mixed event version");
    if (index > 0 && entry.type === "hand-started") throw new Error("Replay contains more than one hand-started event");
    if (settled) throw new Error("Replay contains an event after settlement");
    if (entry.type === "action") {
      if (!isActionPayload(entry.payload)) throw new Error("Replay contains an invalid action event");
      if (game.street === "showdown") throw new Error("Replay contains an action after showdown");
      if (game.players[game.currentPlayer]?.id !== entry.payload.playerId) {
        throw new Error("Replay action player does not match the current player");
      }
      unannouncedStreet = null;
      game = applyAction(game, entry.payload.action);
      if (game.street !== "showdown" && isBettingRoundComplete(game)) {
        game = dealNextStreet(game);
        unannouncedStreet = game.street;
      }
      continue;
    }
    if (entry.type === "street-dealt") {
      if (isStreetPayload(entry.payload) && unannouncedStreet !== entry.payload.street &&
        game.street !== "showdown" && isBettingRoundComplete(game)) {
        game = dealNextStreet(game);
        unannouncedStreet = game.street;
      }
      if (!isStreetPayload(entry.payload) || unannouncedStreet !== entry.payload.street) {
        throw new Error("Replay street event does not match reconstructed state");
      }
      unannouncedStreet = null;
      continue;
    }
    if (entry.type === "settled") {
      if (game.street !== "showdown") throw new Error("Replay contains settlement before showdown");
      const { winners, settlement } = calculateSettlement(game, version);
      if (!isSettlementPayload(entry.payload) ||
        !sameNumbers(entry.payload.winners, winners) ||
        !sameNumbers(entry.payload.payouts, settlement.payouts)) {
        throw new Error("Replay settlement does not match reconstructed state");
      }
      settled = true;
      continue;
    }
    if (entry.type === "hand-started") continue;
    throw new Error(`Replay contains an unsupported event type: ${entry.type}`);
  }

  if (game.street !== "showdown") return { game, settlement: null };

  const { settlement } = calculateSettlement(game, version);
  return {
    game: {
      ...game,
      players: game.players.map((player, index) => ({
        ...player,
        stack: player.stack + (settlement.payouts[index] ?? 0)
      }))
    },
    settlement
  };
}

export function calculateSettlement(game: GameState, version: 1 | 2): { winners: readonly number[]; settlement: Settlement } {
  const pots = buildSidePots(game.players.map((player) => ({
    amount: player.committed,
    folded: player.folded
  })));
  const winnersByPot = pots.map((pot) => showdown(game, pot.eligiblePlayers));
  const settlement = settleSidePots(
    game.players.map((player) => ({ amount: player.committed, folded: player.folded })),
    winnersByPot,
    game.button,
    version === 1 ? "button-inclusive" : "left-of-button"
  );
  return { winners: showdown(game), settlement };
}

function sameNumbers(actual: readonly number[], expected: readonly number[]): boolean {
  return actual.length === expected.length && actual.every((value, index) => value === expected[index]);
}

function isSettlementPayload(payload: unknown): payload is { winners: number[]; payouts: number[] } {
  if (!payload || typeof payload !== "object") return false;
  const value = payload as { winners?: unknown; payouts?: unknown };
  return Array.isArray(value.winners) && value.winners.every(Number.isInteger)
    && Array.isArray(value.payouts) && value.payouts.every(Number.isInteger);
}

function isHandStartedPayload(payload: unknown): payload is { seed: number; seatCount: number } {
  if (!payload || typeof payload !== "object") return false;
  const value = payload as { seed?: unknown; seatCount?: unknown };
  return Number.isSafeInteger(value.seed)
    && Number.isInteger(value.seatCount)
    && (value.seatCount as number) >= 2
    && (value.seatCount as number) <= 8;
}

function isActionPayload(payload: unknown): payload is { playerId: string; action: Action } {
  if (!payload || typeof payload !== "object") return false;
  const value = payload as { playerId?: unknown; action?: unknown };
  if (typeof value.playerId !== "string" || !value.playerId || !value.action || typeof value.action !== "object") return false;
  const action = value.action as { type?: unknown; amount?: unknown };
  if (Object.keys(action).some((key) => key !== "type" && key !== "amount")) return false;
  if (action.type === "fold" || action.type === "check") return action.amount === undefined;
  return (action.type === "call" || action.type === "raise")
    && Number.isInteger(action.amount)
    && (action.amount as number) > 0;
}

function isStreetPayload(payload: unknown): payload is { street: GameState["street"] } {
  if (!payload || typeof payload !== "object") return false;
  const street = (payload as { street?: unknown }).street;
  return street === "preflop" || street === "flop" || street === "turn" || street === "river" || street === "showdown";
}
