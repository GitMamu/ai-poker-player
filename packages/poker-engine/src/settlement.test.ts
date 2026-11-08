import { describe, expect, it } from "vitest";
// @ts-expect-error Vitest executes the TypeScript source directly.
import { applyAction, createMultiwayGame, dealNextStreet, isBettingRoundComplete, showdown } from "./game.ts";
import { createDeck, type Card } from "./cards.js";
// @ts-expect-error Vitest executes the TypeScript source directly.
import { buildSidePots, settleSidePots } from "./settlement.ts";
import { settleSidePots as settleEmittedSidePots } from "./settlement.js";

describe("side-pot settlement", () => {
  it("keeps all chips in the system and handles an odd chip", () => {
    const result = settleSidePots(
      [
        { amount: 5, folded: false },
        { amount: 5, folded: false },
        { amount: 3, folded: false }
      ],
      [[0, 1], [0, 1]],
      0
    );
    expect(result.pots.map((pot) => pot.amount)).toEqual([9, 4]);
    expect(result.payouts).toEqual([6, 7, 0]);
    expect(result.payouts.reduce((sum, payout) => sum + payout, 0)).toBe(13);
  });

  it("excludes folded players from eligibility but keeps their contribution in the pot", () => {
    const result = settleSidePots(
      [
        { amount: 10, folded: true },
        { amount: 10, folded: false },
        { amount: 4, folded: false }
      ],
      [[1], [1]],
      1
    );
    expect(result.pots[0].eligiblePlayers).toEqual([1, 2]);
    expect(result.payouts).toEqual([0, 24, 0]);
  });

  it("awards odd chips left of the button, wrapping to the button last", () => {
    const contributions = Array.from({ length: 5 }, (_, index) => ({ amount: 1, folded: index === 4 }));
    const winners = [[0, 1, 3]];
    const standard = settleSidePots(contributions, winners, 3);
    expect(standard.payouts).toEqual([2, 2, 0, 1, 0]);
    expect(settleEmittedSidePots(contributions, winners, 3)).toEqual(standard);
    const legacy = settleSidePots(contributions, winners, 3, "button-inclusive");
    expect(legacy.payouts).toEqual([2, 1, 0, 2, 0]);
    expect(settleEmittedSidePots(contributions, winners, 3, "button-inclusive")).toEqual(legacy);
  });

  it("settles tied main and side pots independently with folded chips and a nonzero button", () => {
    const card = (rank: Card["rank"], suit: Card["suit"]): Card => ({ rank, suit });
    const holes: Card[][] = [
      [card(12, "hearts"), card(12, "diamonds")],
      [card(12, "clubs"), card(12, "spades")],
      [card(14, "hearts"), card(14, "diamonds")],
      [card(14, "clubs"), card(14, "spades")],
      [card(5, "clubs"), card(6, "clubs")]
    ];
    const board = [card(2, "clubs"), card(3, "diamonds"), card(7, "hearts"), card(9, "spades"), card(13, "clubs")];
    const used = [...holes.flat(), ...board];
    const remaining = createDeck().filter((candidate) =>
      !used.some((known) => known.rank === candidate.rank && known.suit === candidate.suit)
    );
    let game = createMultiwayGame(42, 5, 5, 2);
    game = {
      ...game,
      button: 3,
      currentPlayer: 1,
      deck: [...board, ...remaining],
      players: game.players.map((player, index) => ({
        ...player,
        stack: [3, 5, 3, 3, 4][index]!,
        committed: [2, 0, 0, 0, 1][index]!,
        streetCommitted: [2, 0, 0, 0, 1][index]!,
        holeCards: holes[index]!
      }))
    };
    const initialTotal = game.pot + game.players.reduce((sum, player) => sum + player.stack, 0);
    game = applyAction(game, { type: "call", amount: 2 });
    game = applyAction(game, { type: "raise", amount: 3 });
    game = applyAction(game, { type: "call", amount: 3 });
    game = applyAction(game, { type: "call", amount: 2 });
    game = applyAction(game, { type: "call", amount: 1 });
    game = applyAction(game, { type: "call", amount: 1 });
    expect(isBettingRoundComplete(game)).toBe(true);

    game = dealNextStreet(game);
    game = applyAction(game, { type: "check" });
    game = applyAction(game, { type: "raise", amount: 2 });
    game = applyAction(game, { type: "call", amount: 2 });
    game = applyAction(game, { type: "fold" });
    expect(isBettingRoundComplete(game)).toBe(true);
    while (game.street !== "showdown") game = dealNextStreet(game);
    expect(game.board).toEqual(board);

    const contributions = game.players.map(({ committed, folded }) => ({ amount: committed, folded }));
    expect(contributions.map(({ amount }) => amount)).toEqual([5, 5, 3, 3, 3]);
    const pots = buildSidePots(contributions);
    expect(pots).toEqual([
      { amount: 15, eligiblePlayers: [0, 1, 2, 3] },
      { amount: 4, eligiblePlayers: [0, 1] }
    ]);
    const winners = pots.map(({ eligiblePlayers }) => showdown(game, eligiblePlayers));
    expect(winners).toEqual([[2, 3], [0, 1]]);
    const { payouts } = settleSidePots(contributions, winners, game.button);
    expect(payouts).toEqual([2, 2, 8, 7, 0]);
    expect(settleSidePots(contributions, winners, game.button, "button-inclusive").payouts).toEqual([2, 2, 7, 8, 0]);
    expect(payouts.reduce((sum, amount) => sum + amount, 0)).toBe(game.pot);
    expect(game.players.reduce((sum, player, index) => sum + player.stack + payouts[index]!, 0)).toBe(initialTotal);
  });
});
