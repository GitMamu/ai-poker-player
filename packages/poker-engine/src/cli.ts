import { createHeadsUpGame, legalActions } from "./game.js";

const seed = Number(process.argv[2] ?? 42);
const game = createHeadsUpGame(seed);
console.log(`seed=${seed}`);
console.log(`street=${game.street} pot=${game.pot} currentPlayer=${game.players[game.currentPlayer].id}`);
console.log(`hole cards: ${game.players.map((player) => `${player.id}=${player.holeCards.map((card) => `${card.rank}${card.suit[0]}`).join(",")}`).join(" ")}`);
console.log(`legal actions: ${legalActions(game).map((action) => action.type + (action.amount === undefined ? "" : `(${action.amount})`)).join(", ")}`);
