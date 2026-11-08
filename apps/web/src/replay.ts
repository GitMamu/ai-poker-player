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
  const started = events.find((entry) => entry.type === "hand-started");
  if (!started || !isHandStartedPayload(started.payload)) {
    throw new Error("Replay must start with a hand-started event");
  }

  let game = createMultiwayGame(started.payload.seed, started.payload.seatCount);
  for (const entry of events) {
    if (entry.type !== "action" || !isActionPayload(entry.payload)) continue;
    if (game.street === "showdown") throw new Error("Replay contains an action after showdown");
    if (game.players[game.currentPlayer]?.id !== entry.payload.playerId) {
      throw new Error("Replay action player does not match the current player");
    }
    game = applyAction(game, entry.payload.action);
    if (game.street !== "showdown" && isBettingRoundComplete(game)) {
      game = dealNextStreet(game);
    }
  }

  if (game.street !== "showdown") return { game, settlement: null };

  const pots = buildSidePots(game.players.map((player) => ({
    amount: player.committed,
    folded: player.folded
  })));
  const winnersByPot = pots.map((pot) => showdown(game, pot.eligiblePlayers));
  const settlement = settleSidePots(
    game.players.map((player) => ({ amount: player.committed, folded: player.folded })),
    winnersByPot,
    game.button
  );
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

function isHandStartedPayload(payload: unknown): payload is { seed: number; seatCount: number } {
  if (!payload || typeof payload !== "object") return false;
  const value = payload as { seed?: unknown; seatCount?: unknown };
  return Number.isInteger(value.seed)
    && Number.isInteger(value.seatCount)
    && (value.seatCount as number) >= 2
    && (value.seatCount as number) <= 8;
}

function isActionPayload(payload: unknown): payload is { playerId: string; action: Action } {
  if (!payload || typeof payload !== "object") return false;
  const value = payload as { playerId?: unknown; action?: unknown };
  return typeof value.playerId === "string"
    && Boolean(value.action)
    && typeof value.action === "object";
}
