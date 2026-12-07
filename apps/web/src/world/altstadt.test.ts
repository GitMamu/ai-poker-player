import { describe, expect, it } from "vitest";
import { ALTSTADT, altstadt, cafeTables, clearSpot, LANES, lanePath, SQUARES } from "./altstadt.js";
import { cityFill, overlaps } from "./fill.js";
import { walkWorld } from "./walk.js";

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

  it("has two squares, each with a fountain and café tables", () => {
    expect(SQUARES.map((q) => q.fountain).sort()).toEqual(["basilisk", "spire"]);
    const tables = cafeTables();
    for (const q of SQUARES) expect(tables.filter(([x, z]) => Math.hypot(x - q.x, z - q.z) < q.r).length).toBeGreaterThan(3);
  });

  it("lets you walk up Spalenberg from the main street to Gemsberg, and down Heuberg to the park", () => {
    const world = walkWorld();
    for (const lane of LANES) {
      const path = lanePath(lane);
      let p = { x: path[0]![0], z: path[0]![1] };
      for (const [x, z] of path.slice(1)) {
        for (let k = 0; k < 40 && Math.hypot(x - p.x, z - p.z) > 0.2; k++) {
          const d = Math.hypot(x - p.x, z - p.z), s = Math.min(0.3, d);
          p = world.step(p, ((x - p.x) / d) * s, ((z - p.z) / d) * s);
        }
      }
      const end = path.at(-1)!;
      // The fountain stands in the middle of Gemsberg: you reach its rim.
      expect(Math.hypot(end[0] - p.x, end[1] - p.z), lane.name).toBeLessThan(5);
    }
  });
});
