import { describe, expect, it } from "vitest";
import { ALTSTADT, altstadt, cafeTables, clearSpot, LANES, lanePath, SQUARES } from "./altstadt.js";
import { cityFill, overlaps } from "./fill.js";

describe("the Old Town", () => {
  const houses = altstadt();

  it("crowds old houses along its lanes and round its courtyards", () => {
    expect(houses.length).toBeGreaterThan(26);
    expect(houses.filter((h) => h.front !== 0).length).toBeGreaterThan(18);
    expect(new Set(houses.map((h) => h.plaster)).size).toBeGreaterThan(6);
    expect(houses.some((h) => h.cafe)).toBe(true);
  });

  it("keeps every house off the lanes and squares, and apart", () => {
    for (const h of houses) expect(clearSpot(h, 0)).toBe(true);
    for (let i = 0; i < houses.length; i++) for (let j = i + 1; j < houses.length; j++) {
      const a = houses[i]!, b = houses[j]!;
      if (a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ) expect(overlaps(a, b)).toBe(false);
    }
  });

  it("leaves the quarter to the Old Town: no generated city houses inside it", () => {
    for (const h of cityFill()) expect(h.maxX <= ALTSTADT.minX || h.minX >= ALTSTADT.maxX || h.maxZ <= ALTSTADT.minZ || h.minZ >= ALTSTADT.maxZ).toBe(true);
  });

  it("has its squares, each with a fountain and café tables", () => {
    expect(new Set(SQUARES.map((q) => q.fountain))).toEqual(new Set(["basilisk", "spire"]));
    const tables = cafeTables();
    for (const q of SQUARES) expect(tables.filter(([x, z]) => Math.hypot(x - q.x, z - q.z) < q.r).length).toBeGreaterThan(3);
  });
});
