import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { evaluateHand } from "./cards.js";
import { settleSidePots } from "./settlement.js";

type Fixtures = {
  fixtureSchemaVersion: number;
  handEvaluations: Array<{ cards: Parameters<typeof evaluateHand>[0]; expected: ReturnType<typeof evaluateHand> }>;
  settlements: Array<{
    button: number;
    contributions: Parameters<typeof settleSidePots>[0];
    winnersByPot: Parameters<typeof settleSidePots>[1];
    expectedPots: ReturnType<typeof settleSidePots>["pots"];
    expectedPayouts: number[];
  }>;
};

const fixtures = JSON.parse(
  readFileSync(resolve("fixtures/poker-engine-fixtures.json"), "utf8")
) as Fixtures;

describe("reference fixtures", () => {
  it("uses the committed fixture schema", () => {
    expect(fixtures.fixtureSchemaVersion).toBe(1);
    expect(fixtures.handEvaluations.length).toBeGreaterThan(0);
    expect(fixtures.settlements.length).toBeGreaterThan(0);
  });

  it.each(fixtures.handEvaluations)("$name matches the expected hand value", (fixture) => {
    expect(evaluateHand(fixture.cards)).toEqual(fixture.expected);
  });

  it.each(fixtures.settlements)("$name matches the expected settlement", (fixture) => {
    const result = settleSidePots(fixture.contributions, fixture.winnersByPot, fixture.button);
    expect(result.pots).toEqual(fixture.expectedPots);
    expect(result.payouts).toEqual(fixture.expectedPayouts);
  });
});
