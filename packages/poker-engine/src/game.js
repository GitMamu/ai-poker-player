import { compareHandValues, createDeck, evaluateHand, shuffleDeck } from "./cards.js";
import { hashSeed } from "./seed.js";
export const MAX_RAISES_PER_ROUND = 3;
export const DEFAULT_BIG_BLIND = 2;
export const DEFAULT_STACK = 200;
export function createHeadsUpGame(masterSeed, stack = DEFAULT_STACK, bigBlind = DEFAULT_BIG_BLIND) {
    const deck = shuffleDeck(createDeck(), hashSeed(masterSeed, "deck"));
    const smallBlind = bigBlind / 2;
    return {
        street: "preflop",
        deck: deck.slice(4),
        board: [],
        players: [
            { id: "button", stack: stack - smallBlind, committed: smallBlind, streetCommitted: smallBlind, folded: false, holeCards: [deck[0], deck[2]] },
            { id: "big-blind", stack: stack - bigBlind, committed: bigBlind, streetCommitted: bigBlind, folded: false, holeCards: [deck[1], deck[3]] }
        ],
        pot: smallBlind + bigBlind,
        currentBet: bigBlind,
        bigBlind,
        minRaise: bigBlind,
        raisesThisRound: 0,
        actedThisRound: [false, false],
        currentPlayer: 0,
        button: 0
    };
}
export function dealNextStreet(state) {
    const cardsToDeal = state.street === "preflop" ? 3 : state.street === "flop" || state.street === "turn" ? 1 : 0;
    if (cardsToDeal === 0) {
        if (state.street === "river")
            return { ...state, street: "showdown" };
        return state;
    }
    const nextStreet = state.street === "preflop" ? "flop" : state.street === "flop" ? "turn" : "river";
    return {
        ...state,
        street: nextStreet,
        players: state.players.map((player) => ({ ...player, streetCommitted: 0 })),
        board: [...state.board, ...state.deck.slice(0, cardsToDeal)],
        deck: state.deck.slice(cardsToDeal),
        currentBet: 0,
        minRaise: state.bigBlind,
        raisesThisRound: 0,
        actedThisRound: [false, false],
        currentPlayer: state.button === 0 ? 1 : 0
    };
}
export function legalActions(state, playerIndex = state.currentPlayer) {
    const player = state.players[playerIndex];
    if (!player || player.folded || player.stack < 0)
        return [];
    const toCall = Math.max(0, state.currentBet - player.streetCommitted);
    const actions = [{ type: "fold" }];
    if (toCall === 0)
        actions.push({ type: "check" });
    else
        actions.push({ type: "call", amount: Math.min(toCall, player.stack) });
    if (state.raisesThisRound < MAX_RAISES_PER_ROUND && player.stack > toCall) {
        actions.push({ type: "raise", amount: Math.min(player.stack, toCall + state.minRaise) });
    }
    return actions;
}
export function applyAction(state, action) {
    const player = state.players[state.currentPlayer];
    if (!player)
        throw new Error("No current player");
    const legal = legalActions(state).some((candidate) => candidate.type === action.type && (candidate.type !== "raise" || candidate.amount === action.amount));
    if (!legal)
        throw new Error(`Illegal action: ${action.type}`);
    const toCall = Math.max(0, state.currentBet - player.streetCommitted);
    let contribution = 0;
    let currentBet = state.currentBet;
    let minRaise = state.minRaise;
    let raisesThisRound = state.raisesThisRound;
    if (action.type === "call")
        contribution = Math.min(toCall, player.stack);
    if (action.type === "raise") {
        contribution = action.amount ?? 0;
        const newBet = player.streetCommitted + contribution;
        const raiseSize = newBet - currentBet;
        if (raiseSize < minRaise)
            throw new Error("Raise is below the minimum");
        currentBet = newBet;
        minRaise = raiseSize;
        raisesThisRound += 1;
    }
    const players = state.players.map((candidate, index) => {
        if (index !== state.currentPlayer)
            return candidate;
        return {
            ...candidate,
            stack: candidate.stack - contribution,
            committed: candidate.committed + contribution,
            streetCommitted: candidate.streetCommitted + contribution,
            folded: action.type === "fold"
        };
    });
    return {
        ...state,
        players,
        pot: state.pot + contribution,
        currentBet,
        minRaise,
        raisesThisRound,
        actedThisRound: state.actedThisRound.map((acted, index) => index === state.currentPlayer ? true : acted),
        currentPlayer: (state.currentPlayer + 1) % state.players.length
    };
}
export function isBettingRoundComplete(state) {
    const active = state.players.filter((player) => !player.folded);
    if (active.length <= 1)
        return true;
    return active.every((player) => player.stack === 0 || player.streetCommitted === state.currentBet) &&
        state.actedThisRound.every((acted, index) => acted || state.players[index].folded || state.players[index].stack === 0);
}
export function showdown(state, eligiblePlayers) {
    if (state.board.length !== 5)
        throw new Error("Showdown requires a five-card board");
    const eligible = eligiblePlayers ? new Set(eligiblePlayers) : undefined;
    const active = state.players
        .map((player, index) => ({ index, player }))
        .filter(({ index, player }) => !player.folded && (!eligible || eligible.has(index)))
        .map(({ index, player }) => ({ index, value: evaluateHand([...player.holeCards, ...state.board]) }));
    if (active.length === 0)
        return [];
    const best = active.reduce((current, candidate) => compareHandValues(candidate.value, current.value) > 0 ? candidate : current);
    return active.filter(({ value }) => compareHandValues(value, best.value) === 0).map(({ index }) => index);
}
export function event(type, payload) {
    return { eventSchemaVersion: 1, type, payload };
}
