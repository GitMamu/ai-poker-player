import { writeFileSync } from "node:fs";
import { BOT_FIXTURE_PATH, buildBotFixtures } from "./bot-py-fixtures.js";

const fixtures = buildBotFixtures();
writeFileSync(BOT_FIXTURE_PATH, JSON.stringify(fixtures) + "\n");
console.log(`Wrote ${fixtures.cases.length} cases to ${BOT_FIXTURE_PATH}`);
