import { describe, expect, it } from "vitest";
import { cityFill, corners, FILL_RIVER_CLEAR, OPEN, overlaps, riverDistance, WEST_BLOCK_HOUSES } from "./fill.js";
import { MAP } from "./layout.js";

describe("the city fill", () => {
  const houses = cityFill();

  it("fills the map with a city", () => {
    expect(houses.length).toBeGreaterThan(800);
    // The generated houses and the courtyard blocks of west Grossbasel together; the designed
    // quarters (Klybeck, Stücki, Novartis, Dreispitz, the parks) hold their own buildings.
    const area = houses.reduce((sum, h) => sum + h.w * h.d, 0) + WEST_BLOCK_HOUSES.reduce((sum, h) => sum + (h.maxX - h.minX) * (h.maxZ - h.minZ), 0);
    expect(area / ((MAP.maxX - MAP.minX) * (MAP.maxZ - MAP.minZ))).toBeGreaterThan(0.17);
  });

  it("is the same every time for a seed", () => {
    expect(cityFill()).toEqual(houses);
  });

  it("runs its streets in several directions, quarter by quarter", () => {
    const angles = new Set(houses.filter((h) => !h.riverfront).map((h) => h.angle.toFixed(2)));
    expect(angles.size).toBeGreaterThanOrEqual(5);
  });

  it("lines both banks with riverfront houses that follow the river", () => {
    const front = houses.filter((h) => h.riverfront);
    // St. Alban's riverfront row is laid out by hand, not by the fill.
    expect(front.length).toBeGreaterThan(30);
    expect(new Set(front.map((h) => h.angle.toFixed(2))).size).toBeGreaterThanOrEqual(4);
  });

  it("keeps the promenade, the streets, the squares and the landmarks clear", () => {
    // Collect what is wrong and check once: an expect per pair is slow over thousands of houses.
    const wrong: string[] = [];
    for (const h of houses) {
      for (const [x, z] of corners(h)) if (riverDistance(x, z) < FILL_RIVER_CLEAR - 1e-6) wrong.push(`by the river: ${h.cx}, ${h.cz}`);
      for (const o of OPEN) if (h.minX < o.maxX && o.minX < h.maxX && h.minZ < o.maxZ && o.minZ < h.maxZ) wrong.push(`in ${JSON.stringify(o)}: ${h.cx}, ${h.cz}`);
    }
    expect(wrong).toEqual([]);
  });

  it("never stacks two houses on one spot", () => {
    const sorted = [...houses].sort((a, b) => a.minX - b.minX);
    for (let i = 0; i < sorted.length; i++) for (let j = i + 1; j < sorted.length && sorted[j]!.minX < sorted[i]!.maxX; j++) {
      const a = sorted[i]!, b = sorted[j]!;
      if (a.minZ < b.maxZ && b.minZ < a.maxZ) expect(overlaps(a, b)).toBe(false);
    }
  });
});
