import {
  applyAction,
  createMultiwayGame,
  dealNextStreet,
  event,
  isBettingRoundComplete,
  legalActions,
  type Action,
  type GameEvent
} from "@ai-poker/poker-engine";

/** Test helper: plays a whole hand with a scripted chooser (told whose turn it is) and records it the way the app does. */
export function playHand(
  seed: number,
  seatCount: number,
  choose: (actions: readonly Action[], turn: number, playerIndex: number) => Action,
  bots: ReadonlySet<number> = new Set()
): GameEvent[] {
  const events: GameEvent[] = [event("hand-started", { seed, seatCount })];
  let game = createMultiwayGame(seed, seatCount);
  let turn = 0;
  while (game.street !== "showdown") {
    const action = choose(legalActions(game), turn, game.currentPlayer);
    const playerId = game.players[game.currentPlayer]!.id;
    const actor = bots.has(game.currentPlayer) ? { actor: "bot" } : {};
    game = applyAction(game, action);
    events.push(event("action", { playerId, ...actor, action }));
    turn += 1;
    if (game.street !== "showdown" && isBettingRoundComplete(game)) {
      const before = game.street;
      game = dealNextStreet(game);
      if (game.street !== before) events.push(event("street-dealt", { street: game.street }));
    }
  }
  return events;
}

export const checkOrCall = (actions: readonly Action[]): Action =>
  actions.find((action) => action.type === "check") ?? actions.find((action) => action.type === "call") ?? actions[0]!;

/** Folds whenever folding is possible, otherwise checks. */
export const foldWhenPossible = (actions: readonly Action[]): Action =>
  actions.find((action) => action.type === "fold") ?? checkOrCall(actions);

/** Raises whenever a raise is legal, otherwise checks or calls. */
export const raiseWhenPossible = (actions: readonly Action[]): Action =>
  actions.find((action) => action.type === "raise") ?? checkOrCall(actions);

/** Seat 0 calls the blind, then folds to the first real bet; the other seat raises whenever it can. */
export const foldsToRealBets = (actions: readonly Action[], turn: number, seat: number): Action =>
  seat !== 0 ? raiseWhenPossible(actions) : turn === 0 ? checkOrCall(actions) : foldWhenPossible(actions);

/** Seat 0 never folds and calls every bet; the other seat raises whenever it can. */
export const callsEveryBet = (actions: readonly Action[], _turn: number, seat: number): Action =>
  seat !== 0 ? raiseWhenPossible(actions) : checkOrCall(actions);

/** Seat 0 raises whenever it can; the other seat raises whenever it can too. */
export const raisesEveryTime = (actions: readonly Action[]): Action => raiseWhenPossible(actions);
