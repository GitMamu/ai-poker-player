import { describe, expect, it } from "vitest";
import { cityFill, corners, FILL_RIVER_CLEAR, OPEN, overlaps, riverDistance, segmentNear } from "./fill.js";
import { basel } from "./streets.js";
import { MAP } from "./layout.js";

describe("the city fill", () => {
  const houses = cityFill();

  it("fills the map with a city", () => {
    expect(houses.length).toBeGreaterThan(800);
    const area = houses.reduce((sum, h) => sum + h.w * h.d, 0);
    expect(area / ((MAP.maxX - MAP.minX) * (MAP.maxZ - MAP.minZ))).toBeGreaterThan(0.2);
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
    expect(front.length).toBeGreaterThan(40);
    expect(new Set(front.map((h) => h.angle.toFixed(2))).size).toBeGreaterThanOrEqual(4);
  });

  it("keeps the promenade, the streets, the squares and the landmarks clear", () => {
    for (const h of houses) {
      for (const [x, z] of corners(h)) expect(riverDistance(x, z)).toBeGreaterThanOrEqual(FILL_RIVER_CLEAR - 1e-6);
      for (const o of OPEN) expect(h.minX < o.maxX && o.minX < h.maxX && h.minZ < o.maxZ && o.minZ < h.maxZ).toBe(false);
    }
  });

  it("lays Basel's streets out in rings, Vorstädte, winding lanes and curving quarters", () => {
    const streets = basel();
    const kinds = new Set(streets.map((s) => s.kind));
    expect([...kinds].sort()).toEqual(["lane", "quarter", "ring", "vorstadt"]);
    expect(streets.filter((s) => s.kind === "ring").length).toBeGreaterThanOrEqual(3);
    expect(streets.filter((s) => s.kind === "vorstadt").map((s) => s.name)).toEqual(expect.arrayContaining(["Spalenvorstadt", "St. Alban-Vorstadt", "St. Johanns-Vorstadt"]));
  });

  it("builds no house on a street", () => {
    const streets = basel();
    for (const h of houses) for (const st of streets) for (let i = 0; i < st.points.length - 1; i++) {
      const a = st.points[i]!, b = st.points[i + 1]!;
      if (Math.max(a[0], b[0]) + 10 < h.minX || Math.min(a[0], b[0]) - 10 > h.maxX || Math.max(a[1], b[1]) + 10 < h.minZ || Math.min(a[1], b[1]) - 10 > h.maxZ) continue;
      expect(segmentNear(h, a, b, st.half)).toBe(false);
    }
  });

  it("never stacks two houses on one spot", () => {
    const sorted = [...houses].sort((a, b) => a.minX - b.minX);
    for (let i = 0; i < sorted.length; i++) for (let j = i + 1; j < sorted.length && sorted[j]!.minX < sorted[i]!.maxX; j++) {
      const a = sorted[i]!, b = sorted[j]!;
      if (a.minZ < b.maxZ && b.minZ < a.maxZ) expect(overlaps(a, b)).toBe(false);
    }
  });
});
