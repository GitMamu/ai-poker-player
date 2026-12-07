import { describe, expect, it } from "vitest";
import { BADISCHER, CLARA_ROWS, TRAM_LINES, COLLIDERS, KASERNE, PROMENADE, RHINE, ROADS, ROUNDABOUT, ROUNDABOUTS, STADIUM, roadPath, type Box } from "./layout.js";
import { cityFill, riverDistance } from "./fill.js";

const dist = (b: { minX: number; maxX: number; minZ: number; maxZ: number }, x: number, z: number) =>
  Math.hypot(Math.max(b.minX - x, 0, x - b.maxX), Math.max(b.minZ - z, 0, z - b.maxZ));
const solid = COLLIDERS.filter((b: Box) => b.maxX - b.minX > 2 && b.maxZ - b.minZ > 2);

describe("roundabouts and curving streets", () => {
  it("leave room for the ring and its pavement round every roundabout", () => {
    for (const o of ROUNDABOUTS) for (const b of solid) expect(dist(b, o.x, o.z), `${o.name} vs ${JSON.stringify(b)}`).toBeGreaterThan(ROUNDABOUT.r + ROUNDABOUT.pavement);
  });

  it("run St. Jakobs-Strasse from Aeschenplatz to the stadium's forecourt, clear of every building", () => {
    const road = ROADS.find((r) => r.name === "St. Jakobs-Strasse")!;
    const path = roadPath(road.points);
    const aeschen = ROUNDABOUTS.find((o) => o.name === "Aeschenplatz")!;
    expect(Math.hypot(path[0]![0] - aeschen.x, path[0]![1] - aeschen.z)).toBeLessThan(1);
    expect(dist(STADIUM, path.at(-1)![0], path.at(-1)![1])).toBeLessThan(10);
    for (const [x, z] of path) for (const b of solid) {
      if (b === solid.find((s) => s.minX === STADIUM.minX && s.minZ === STADIUM.minZ)) continue;
      expect(dist(b, x, z), `(${x.toFixed(1)}, ${z.toFixed(1)}) vs ${JSON.stringify(b)}`).toBeGreaterThan(road.halfWidth + road.pavement);
    }
  });

  it("curve gently: no sharp kinks along the road", () => {
    for (const road of ROADS) {
      const p = roadPath(road.points);
      for (let i = 1; i < p.length - 1; i++) {
        const a = Math.atan2(p[i]![1] - p[i - 1]![1], p[i]![0] - p[i - 1]![0]), b = Math.atan2(p[i + 1]![1] - p[i]![1], p[i + 1]![0] - p[i]![0]);
        expect(Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)))).toBeLessThan(0.2);
      }
    }
  });

  it("keep the generated houses off the roads and the roundabouts", () => {
    const houses = cityFill();
    const samples = ROADS.flatMap((r) => roadPath(r.points, 1));
    for (const h of houses) {
      for (const o of ROUNDABOUTS) expect(dist(h, o.x, o.z)).toBeGreaterThan(ROUNDABOUT.r + ROUNDABOUT.pavement);
      for (const [x, z] of samples) if (Math.abs(x - h.cx) < 30 && Math.abs(z - h.cz) < 30) expect(dist(h, x, z)).toBeGreaterThan(4 + 2.2);
    }
  });

  it("put the Kaserne park where the Kleinbasel street ends, clear of the Rhine promenade", () => {
    for (const [x, z] of [[KASERNE.minX, KASERNE.minZ], [KASERNE.maxX, KASERNE.minZ], [KASERNE.maxX, KASERNE.maxZ], [KASERNE.minX, KASERNE.maxZ]] as const)
      expect(riverDistance(x, z)).toBeGreaterThan(RHINE.width / 2 + PROMENADE);
    for (const b of solid) expect(b.maxX <= KASERNE.minX || b.minX >= KASERNE.maxX || b.maxZ <= KASERNE.minZ || b.minZ >= KASERNE.maxZ).toBe(true);
  });

  it("line Clarastrasse with shops on both sides", () => {
    expect(CLARA_ROWS.filter((b) => b.z < 0).length).toBeGreaterThan(8);
    expect(CLARA_ROWS.filter((b) => b.z > 0).length).toBeGreaterThan(8);
    expect(CLARA_ROWS.every((b) => b.shop)).toBe(true);
  });

  it("put the Badischer Bahnhof east of Messeplatz, with tram 15 ending at its forecourt", () => {
    // A block of the city and Schwarzwaldallee between the Messe and the station; the forecourt on the street.
    const messeEast = Math.max(...solid.filter((b) => b.minZ < -260 && b.maxZ > -340 && b.maxX < 210 && b.minX > 60).map((b) => b.maxX));
    const st = BADISCHER.street;
    expect(st.x - st.halfWidth - st.pavement - messeEast).toBeGreaterThan(14);
    expect(BADISCHER.forecourt.minX).toBeCloseTo(st.x + st.halfWidth + st.pavement, 1);
    const between = cityFill().filter((h) => h.minX > messeEast && h.maxX < st.x - st.halfWidth && h.maxZ > -340 && h.minZ < -260);
    expect(between.length).toBeGreaterThan(2);
    const line = TRAM_LINES.find((l) => l.name === "15")!;
    const last = line.stops.at(-1)!;
    expect(last.name).toBe("Badischer Bahnhof");
    const end = line.route.at(-1)!;
    expect(Math.abs(end[0] - BADISCHER.forecourt.minX)).toBeLessThan(2);
    for (const h of cityFill()) expect(h.maxX <= BADISCHER.forecourt.minX - 2 || h.minX >= BADISCHER.tracks.maxX + 3 || h.maxZ <= BADISCHER.tracks.minZ || h.minZ >= BADISCHER.tracks.maxZ).toBe(true);
  });
});
