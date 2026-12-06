import { hashSeed, mulberry32 } from "@ai-poker/poker-engine";
import { resolveBot } from "../apps/web/src/bots.js";
import { buildObservationFixtures } from "./observation-fixtures.js";

/**
 * Fixtures for the Python port of the built-in bots (roadmap 3.4): each bot's move in every decision of the
 * observation fixtures, from a seeded RNG state, with the first draw of that state (the only randomness the
 * bots use). Rebuilt by npm run bots:py-fixtures.
 */
export const BOT_FIXTURE_PATH = "ml/fixtures/bots-v1.json";
export const PORTED_BOTS = ["random", "conservative", "check-call", "aggressive", "probability", "champion"] as const;

export function buildBotFixtures() {
  const cases = buildObservationFixtures().cases.map((item, index) => {
    const rngState = hashSeed(index, "bots");
    const roll = mulberry32(rngState)();
    const moves = Object.fromEntries(PORTED_BOTS.map((id) =>
      [id, resolveBot({ id }).agent({ state: item.state, playerIndex: item.playerIndex, rngState }).action.type]));
    return { case: index, roll, moves };
  });
  return { version: 1, observationFixture: "observation-v1.json", cases };
}
