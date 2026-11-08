import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const output = resolve("fixtures/poker-engine-fixtures.json");
const fixture = {
  fixtureSchemaVersion: 1,
  reference: {
    engine: "PokerKit",
    runtimePolicy: "Generated JSON is committed; Python/PokerKit is never a runtime dependency.",
    regeneration: "python scripts/generate_pokerkit_fixtures.py"
  },
  handEvaluations: [
    {
      name: "wheel-straight",
      cards: [
        { rank: 14, suit: "spades" },
        { rank: 2, suit: "clubs" },
        { rank: 3, suit: "diamonds" },
        { rank: 4, suit: "hearts" },
        { rank: 5, suit: "spades" }
      ],
      expected: { category: "straight", score: 4, tiebreakers: [5] }
    },
    {
      name: "best-five-full-house",
      cards: [
        { rank: 14, suit: "spades" },
        { rank: 14, suit: "clubs" },
        { rank: 10, suit: "hearts" },
        { rank: 10, suit: "clubs" },
        { rank: 10, suit: "diamonds" },
        { rank: 2, suit: "spades" },
        { rank: 3, suit: "spades" }
      ],
      expected: { category: "full-house", score: 6, tiebreakers: [10, 14] }
    }
  ],
  settlements: [
    {
      name: "odd-chip-clockwise",
      button: 0,
      contributions: [
        { amount: 5, folded: false },
        { amount: 5, folded: false },
        { amount: 3, folded: false }
      ],
      winnersByPot: [[0, 1], [0, 1]],
      expectedPots: [
        { amount: 9, eligiblePlayers: [0, 1, 2] },
        { amount: 4, eligiblePlayers: [0, 1] }
      ],
      expectedPayouts: [7, 6, 0]
    },
    {
      name: "folded-contribution-remains-in-pot",
      button: 1,
      contributions: [
        { amount: 10, folded: true },
        { amount: 10, folded: false },
        { amount: 4, folded: false }
      ],
      winnersByPot: [[1], [1]],
      expectedPots: [
        { amount: 12, eligiblePlayers: [1, 2] },
        { amount: 12, eligiblePlayers: [1] }
      ],
      expectedPayouts: [0, 24, 0]
    }
  ]
} as const;

mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, `${JSON.stringify(fixture, null, 2)}\n`);
