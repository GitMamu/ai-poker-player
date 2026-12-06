import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BOT_FIXTURE_PATH, buildBotFixtures } from "./bot-py-fixtures.js";

describe("Python bot fixtures", () => {
  it("are what the current TypeScript bots write (run npm run bots:py-fixtures after a deliberate change)", () => {
    expect(buildBotFixtures()).toEqual(JSON.parse(readFileSync(BOT_FIXTURE_PATH, "utf8")));
  });
});
