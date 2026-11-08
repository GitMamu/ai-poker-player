import { Card } from "./cards.js";
export type Street = "preflop" | "flop" | "turn" | "river" | "showdown";
export type Action = Readonly<{
    type: "fold" | "check" | "call" | "raise";
    amount?: number;
}>;
export type PlayerState = Readonly<{
    id: string;
    stack: number;
    committed: number;
    streetCommitted: number;
    folded: boolean;
    holeCards: readonly Card[];
}>;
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
export type GameEvent = Readonly<{
    eventSchemaVersion: EventSchemaVersion;
    type: string;
    payload: unknown;
}>;
export declare const MAX_RAISES_PER_ROUND = 3;
export declare const DEFAULT_BIG_BLIND = 2;
export declare const DEFAULT_STACK = 200;
export declare function createMultiwayGame(masterSeed: number, seatCount: number, stack?: number, bigBlind?: number): GameState;
export declare function createHeadsUpGame(masterSeed: number, stack?: number, bigBlind?: number): GameState;
export declare function dealNextStreet(state: GameState): GameState;
export declare function legalActions(state: GameState, playerIndex?: number): readonly Action[];
export declare function applyAction(state: GameState, action: Action): GameState;
export declare function isBettingRoundComplete(state: GameState): boolean;
export declare function showdown(state: GameState, eligiblePlayers?: readonly number[]): readonly number[];
export declare function event(type: string, payload: unknown, eventSchemaVersion?: EventSchemaVersion): GameEvent;
