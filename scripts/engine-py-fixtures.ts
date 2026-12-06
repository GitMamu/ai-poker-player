import { createHash } from "node:crypto";
import { cardIndex } from "@ai-poker/agents";
import {
  applyAction,
  buildSidePots,
  createDeck,
  createMultiwayGame,
  dealNextStreet,
  evaluateHand,
  hashSeed,
  isBettingRoundComplete,
  legalActions,
  mulberry32,
  settleSidePots,
  showdown,
  shuffleDeck,
  type Card,
  type GameState
} from "@ai-poker/poker-engine";

/**
 * Fixtures for the Python engine port (roadmap 3.2): the TypeScript engine's seeds, shuffles, hand rankings
 * and whole hands, which ml/poker_ml/engine.py must reproduce exactly. Rebuilt by npm run engine:py-fixtures.
 */
export const ENGINE_FIXTURE_PATH = "ml/fixtures/engine-v1.json";

/** JSON with object keys sorted, so both languages write a state the same way. States hold only integers. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined);
    return `{${entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export const stateDigest = (state: GameState) => createHash("sha256").update(canonicalJson(state)).digest("hex").slice(0, 16);

/**
 * The scripted player both languages use: a stream from hashSeed(seed, "actions"); folds when a draw is under
 * 0.1 and folding is legal, otherwise picks evenly among the other legal actions.
 */
export function playScriptedHand(seed: number, seats: number, stack: number, bigBlind: number) {
  const random = mulberry32(hashSeed(seed, "actions"));
  let state = createMultiwayGame(seed, seats, stack, bigBlind);
  const digests = [stateDigest(state)];
  const actions: string[] = [];
  while (state.street !== "showdown") {
    if (isBettingRoundComplete(state)) {
      state = dealNextStreet(state);
      actions.push("deal");
    } else {
      const legal = legalActions(state);
      const others = legal.filter((action) => action.type !== "fold");
      const action = random() < 0.1 || others.length === 0 ? legal[0]! : others[Math.floor(random() * others.length)]!;
      state = applyAction(state, action);
      actions.push(action.type);
    }
    digests.push(stateDigest(state));
  }
  const contributions = state.players.map((player) => ({ amount: player.committed, folded: player.folded }));
  const pots = buildSidePots(contributions);
  const winners = pots.map((pot) => showdown(state, pot.eligiblePlayers));
  const { payouts } = settleSidePots(contributions, winners, state.button);
  return { seed, seats, stack, bigBlind, actions, digests, pots, winners, payouts };
}

const SPECIAL_HANDS: readonly string[] = [
  "14c 2d 3h 4s 5c", // wheel straight
  "14c 2c 3c 4c 5c", // steel wheel
  "10s 11s 12s 13s 14s 2d 2h", // royal flush with a pair beside it
  "9h 9d 9s 9c 14d 13d 2c", // quads, best kicker
  "8h 8d 8s 5c 5d 5h 2c", // two trips make a full house
  "7h 7d 6s 6c 5d 5h 14c", // three pairs
  "2h 4h 6h 8h 10h 12h 3c", // six to a flush
  "13c 12d 11h 10s 9c 8d 7h", // seven-card straight
  "14h 14d 13s 13c 12d 12h 11c"
];

function parseCard(text: string): Card {
  const suit = ({ c: "clubs", d: "diamonds", h: "hearts", s: "spades" } as const)[text.slice(-1) as "c" | "d" | "h" | "s"];
  return { rank: Number(text.slice(0, -1)) as Card["rank"], suit };
}

export function buildEngineFixtures() {
  const seeds = [0, 1, 42, 4_294_967_295, 4_294_967_296, -1, 9_007_199_254_740_991];
  const hashes = seeds.flatMap((seed) => ["deck", "actions", "daily/2026-12-06"].map((path) => ({ seed, path, hash: hashSeed(seed, path) })));
  const streams = [0, 1, 123_456_789, 4_294_967_295].map((seed) => {
    const random = mulberry32(seed);
    return { seed, values: Array.from({ length: 8 }, () => random()) };
  });
  const shuffles = [0, 1, 2, 77, 4_000_000_000].map((seed) => ({ seed, deck: shuffleDeck(createDeck(), seed).map(cardIndex) }));

  const hands: { cards: number[]; score: number; tiebreakers: readonly number[] }[] = [];
  for (const text of SPECIAL_HANDS) {
    const cards = text.split(" ").map(parseCard);
    const value = evaluateHand(cards);
    hands.push({ cards: cards.map(cardIndex), score: value.score, tiebreakers: value.tiebreakers });
  }
  for (let seed = 1; seed <= 600; seed += 1) {
    const size = 5 + (seed % 3);
    const cards = shuffleDeck(createDeck(), hashSeed(seed, "hand")).slice(0, size);
    const value = evaluateHand(cards);
    hands.push({ cards: cards.map(cardIndex), score: value.score, tiebreakers: value.tiebreakers });
  }

  const games = [];
  for (let seats = 2; seats <= 8; seats += 1) {
    for (const [stack, bigBlind] of [[200, 2], [13, 2], [5, 2], [31, 4]] as const) {
      for (let seed = 1; seed <= 4; seed += 1) games.push(playScriptedHand(seed * 1_000 + seats, seats, stack, bigBlind));
    }
  }
  return { version: 1, hashes, streams, shuffles, hands, games };
}
