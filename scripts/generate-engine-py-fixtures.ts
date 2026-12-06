import { writeFileSync } from "node:fs";
import { buildEngineFixtures, ENGINE_FIXTURE_PATH } from "./engine-py-fixtures.js";

const fixtures = buildEngineFixtures();
writeFileSync(ENGINE_FIXTURE_PATH, JSON.stringify(fixtures) + "\n");
console.log(`Wrote ${fixtures.hands.length} hands and ${fixtures.games.length} games to ${ENGINE_FIXTURE_PATH}`);
