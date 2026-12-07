import { describe, expect, it } from "vitest";
import { CASINO, FHMM, TRAM_LINES } from "./layout.js";
import { besideTram, routeLength, TRAM_HALF, tramDoors, tramPose } from "./trams.js";
import { walkWorld } from "./walk.js";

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

  it("run the main street from FHMM's door to a stop well short of the casino", () => {
    const x = (at: number) => main.route[0]![0] + at;
    expect(Math.abs(x(main.stops[0]!.at) - FHMM.door[0])).toBeLessThan(6);
    const last = x(main.stops.at(-1)!.at) + TRAM_HALF.length;
    expect(CASINO.door[0] - last).toBeGreaterThan(25);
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

  it("let you step on beside a waiting tram and off onto free ground at every stop", () => {
    const world = walkWorld();
    for (const line of TRAM_LINES) for (let t = 0; t < 500; t += 1) {
      const p = tramPose(line, t);
      if (!p.stop) continue;
      const doors = tramDoors(p);
      expect(doors.some(([x, z]) => world.free({ x, z }))).toBe(true);
      for (const [x, z] of doors) expect(besideTram(p, x, z)).toBe(true);
    }
  });
});
