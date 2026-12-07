import { describe, expect, it } from "vitest";
import { cityFill, OPEN, riverDistance } from "./fill.js";
import { MAP, RHINE } from "./layout.js";

describe("the city fill", () => {
  const houses = cityFill();

  it("fills the map with a city", () => {
    expect(houses.length).toBeGreaterThan(800);
    const area = houses.reduce((sum, h) => sum + (h.maxX - h.minX) * (h.maxZ - h.minZ), 0);
    expect(area / ((MAP.maxX - MAP.minX) * (MAP.maxZ - MAP.minZ))).toBeGreaterThan(0.3);
  });

  it("is the same every time for a seed", () => {
    expect(cityFill()).toEqual(houses);
  });

  it("keeps out of the river, the streets, the squares and the landmarks", () => {
    for (const h of houses) {
      expect(riverDistance((h.minX + h.maxX) / 2, (h.minZ + h.maxZ) / 2)).toBeGreaterThan(RHINE.width / 2);
      for (const o of OPEN) expect(h.minX < o.maxX && o.minX < h.maxX && h.minZ < o.maxZ && o.minZ < h.maxZ).toBe(false);
    }
  });

  it("never stacks two houses on one spot", () => {
    const sorted = [...houses].sort((a, b) => a.minX - b.minX);
    for (let i = 0; i < sorted.length; i++) for (let j = i + 1; j < sorted.length && sorted[j]!.minX < sorted[i]!.maxX; j++) {
      const a = sorted[i]!, b = sorted[j]!;
      expect(a.minX < b.maxX - 0.01 && b.minX < a.maxX - 0.01 && a.minZ < b.maxZ - 0.01 && b.minZ < a.maxZ - 0.01).toBe(false);
    }
  });
});
