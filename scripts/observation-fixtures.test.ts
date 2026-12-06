import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildObservationFixtures, OBSERVATION_FIXTURE_PATH } from "./observation-fixtures.js";

describe("observation fixtures", () => {
  it("are what the current TypeScript encoder writes (run npm run observation:fixtures after a deliberate change)", () => {
    const committed = JSON.parse(readFileSync(OBSERVATION_FIXTURE_PATH, "utf8"));
    expect(buildObservationFixtures()).toEqual(committed);
  });
});
