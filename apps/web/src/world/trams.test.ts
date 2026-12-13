import { describe, expect, it } from "vitest";
import { STREET, TRAM_LINES } from "./layout.js";
import { routeLength, TRAM_HALF, tramPose } from "./trams.js";

describe("the trams", () => {
  const main = TRAM_LINES.find((l) => l.name === "3")!;

  it("keep every stop on the route and in order", () => {
    for (const line of TRAM_LINES) {
      const len = routeLength(line.route);
      line.stops.forEach((s, i) => {
        expect(s.at).toBeGreaterThanOrEqual(TRAM_HALF.length);
        expect(s.at).toBeLessThanOrEqual(len);
        if (i) expect(s.at).toBeGreaterThan(line.stops[i - 1]!.at);
      });
    }
  });

  it("run the main street past the Marktplatz, every stop on the street", () => {
    const x = (at: number) => main.route[0]![0] + at;
    expect(main.stops.map((s) => s.name)).toContain("Marktplatz");
    for (const s of main.stops) {
      expect(x(s.at) - TRAM_HALF.length).toBeGreaterThan(STREET.minX);
      expect(x(s.at) + TRAM_HALF.length).toBeLessThan(STREET.maxX);
    }
  });

  it("wait at every stop and visit them all, there and back", () => {
    const seen = new Set<string>();
    for (let t = 0; t < 400; t += 0.5) { const p = tramPose(main, t); if (p.stop) seen.add(p.stop.name); }
    expect([...seen].sort()).toEqual(main.stops.map((s) => s.name).sort());
  });

  it("move smoothly: never more than a few metres between frames", () => {
    for (const line of TRAM_LINES) {
      let prev = tramPose(line, 0);
      for (let t = 1 / 30; t < 300; t += 1 / 30) {
        const p = tramPose(line, t);
        expect(Math.hypot(p.x - prev.x, p.z - prev.z)).toBeLessThan(1.5);
        prev = p;
      }
    }
  });
});
