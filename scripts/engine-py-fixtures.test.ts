import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildEngineFixtures, ENGINE_FIXTURE_PATH } from "./engine-py-fixtures.js";

describe("Python engine fixtures", () => {
  it("are what the current TypeScript engine writes (run npm run engine:py-fixtures after a deliberate change)", () => {
    expect(buildEngineFixtures()).toEqual(JSON.parse(readFileSync(ENGINE_FIXTURE_PATH, "utf8")));
  });
});
