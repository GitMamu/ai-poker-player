import { legalActions, type Action, type Card, type GameState, type Street } from "@ai-poker/poker-engine";

export type HoldemObservation = Readonly<{
  playerIndex: number;
  holeCards: readonly Card[];
  board: readonly Card[];
  street: Street;
  players: readonly Readonly<{
    id: string;
    stack: number;
    committed: number;
    streetCommitted: number;
    folded: boolean;
  }>[];
  pot: number;
  currentBet: number;
  bigBlind: number;
  button: number;
  currentPlayer: number;
  legalActions: readonly Action[];
}>;

export function observeHoldem(state: GameState, playerIndex: number): HoldemObservation {
  if (!Number.isInteger(playerIndex) || playerIndex < 0 || playerIndex >= state.players.length) {
    throw new Error("playerIndex must identify a player");
  }
  return {
    playerIndex,
    holeCards: state.players[playerIndex]!.holeCards.map((card) => ({ ...card })),
    board: state.board.map((card) => ({ ...card })),
    street: state.street,
    players: state.players.map(({ id, stack, committed, streetCommitted, folded }) => ({
      id, stack, committed, streetCommitted, folded
    })),
    pot: state.pot,
    currentBet: state.currentBet,
    bigBlind: state.bigBlind,
    button: state.button,
    currentPlayer: state.currentPlayer,
    legalActions: playerIndex === state.currentPlayer
      ? legalActions(state, playerIndex).map((action) => ({ ...action }))
      : []
  };
}
