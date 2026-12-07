import { describe, expect, it } from "vitest";
import { BADISCHER, BAHNHOFSTRASSE, BARFI, MARKTPLATZ, STEINENBERG, ALTSTADT, CLARA_ROWS, SBB_YARD, GUNDELI, GUNDELI_BLOCKS, GUNDELI_STREETS, ZOO, STATION, MAP, RAIL_NS, RAILWAY, TRAINS, TRAM_LINES, railHeight, riverZ, COLLIDERS, KASERNE, PROMENADE, RHINE, ROADS, ROUNDABOUT, ROUNDABOUTS, STADIUM, roadPath, type Box } from "./layout.js";
import { cityFill, riverDistance } from "./fill.js";
import { routeLength, tramPose } from "./trams.js";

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
    for (const h of cityFill()) expect(h.maxX <= BADISCHER.forecourt.minX - 2 || h.minX >= RAIL_NS.maxX + 3 || h.maxZ <= BADISCHER.forecourt.minZ - 8 || h.minZ >= BADISCHER.forecourt.maxZ + 8).toBe(true);
  });

  it("run two tracks the length of the map, over a bridge across the Rhine, clear of every building and house", () => {
    expect(RAIL_NS.tracks.length).toBe(2);
    expect(RAIL_NS.minZ).toBe(MAP.minZ);
    expect(RAIL_NS.maxZ).toBe(RAILWAY.minZ);
    // Up on the bridge over the water, down on the ground far from it.
    const x = (RAIL_NS.minX + RAIL_NS.maxX) / 2;
    expect(railHeight(riverZ(x))).toBeCloseTo(RAIL_NS.deck);
    expect(railHeight(RAIL_NS.minZ + 10)).toBe(0);
    for (const b of solid) expect(b.maxX <= RAIL_NS.minX || b.minX >= RAIL_NS.maxX || b.maxZ <= RAIL_NS.minZ || b.minZ >= RAIL_NS.maxZ, JSON.stringify(b)).toBe(true);
    for (const h of cityFill()) expect(h.maxX <= RAIL_NS.minX || h.minX >= RAIL_NS.maxX || h.minZ >= RAIL_NS.maxZ).toBe(true);
  });

  it("run the trains up and down, stopping at the Badischer Bahnhof", () => {
    for (const t of TRAINS) {
      const len = routeLength(t.route);
      for (const s of t.stops) { expect(s.at).toBeGreaterThan(30); expect(s.at).toBeLessThan(len - 30); }
      const seen = new Set<string>();
      for (let time = 0; time < 600; time += 0.5) { const p = tramPose(t, time); if (p.stop) seen.add(p.stop.name); expect(Math.abs(p.x - t.route[0]![0])).toBeLessThan(1e-6); }
      expect(seen.has("Basel Badischer Bahnhof")).toBe(true);
      const station = t.stops.find((s) => s.name === "Basel Badischer Bahnhof")!;
      const z = t.route[0]![1] + Math.sign(t.route[1]![1] - t.route[0]![1]) * station.at;
      expect(z).toBeGreaterThan(BADISCHER.forecourt.minZ);
      expect(z).toBeLessThan(BADISCHER.forecourt.maxZ);
    }
  });

  it("lay Gundeli out behind the SBB station as a grid of closed blocks round courtyards", () => {
    expect(GUNDELI.z[0]! - GUNDELI.half).toBeGreaterThan(SBB_YARD.maxZ + 6);
    expect(GUNDELI.x[0]!).toBeLessThan(STATION.maxX);
    expect(GUNDELI_BLOCKS.length).toBe(16);
    const houses = cityFill();
    for (const st of GUNDELI_STREETS) {
      for (const b of solid) expect(b.maxX <= st.minX || b.minX >= st.maxX || b.maxZ <= st.minZ || b.minZ >= st.maxZ, JSON.stringify(b)).toBe(true);
      for (const h of houses) expect(h.maxX <= st.minX || h.minX >= st.maxX || h.maxZ <= st.minZ || h.minZ >= st.maxZ).toBe(true);
    }
    for (const b of GUNDELI_BLOCKS) {
      const ring = houses.filter((h) => h.cx > b.minX && h.cx < b.maxX && h.cz > b.minZ && h.cz < b.maxZ);
      expect(ring.length).toBeGreaterThanOrEqual(7);
      const yard = { minX: b.minX + GUNDELI.depth, maxX: b.maxX - GUNDELI.depth, minZ: b.minZ + GUNDELI.depth, maxZ: b.maxZ - GUNDELI.depth };
      for (const h of ring) expect(h.maxX <= yard.minX + 0.5 || h.minX >= yard.maxX - 0.5 || h.maxZ <= yard.minZ + 0.5 || h.minZ >= yard.maxZ - 0.5).toBe(true);
    }
  });

  it("put the zoo south-west of the SBB, bottom left, with houses and a street between it and the city", () => {
    const west = GUNDELI.x[0]! - GUNDELI.half;
    expect(ZOO.maxX).toBeLessThan(west - 12);
    expect(ZOO.minZ).toBeGreaterThan(SBB_YARD.maxZ + 12);
    expect(ZOO.maxZ).toBeLessThanOrEqual(MAP.maxZ - 4);
    const houses = cityFill();
    expect(houses.filter((h) => h.minX > ZOO.maxX && h.maxX < west && h.cz > ZOO.minZ).length).toBeGreaterThan(3);
    for (const h of houses) expect(h.maxX <= ZOO.minX || h.minX >= ZOO.maxX || h.maxZ <= ZOO.minZ || h.minZ >= ZOO.maxZ).toBe(true);
  });

  it("keep the SBB's track field clear of houses, behind a grand station", () => {
    expect(STATION.maxX - STATION.minX).toBeGreaterThanOrEqual(70);
    for (const h of cityFill()) expect(h.maxX <= SBB_YARD.minX || h.minX >= SBB_YARD.maxX || h.maxZ <= SBB_YARD.minZ || h.minZ >= SBB_YARD.maxZ).toBe(true);
    for (const b of solid) expect(b.maxX <= SBB_YARD.minX || b.minX >= SBB_YARD.maxX || b.maxZ <= SBB_YARD.minZ || b.minZ >= SBB_YARD.maxZ, JSON.stringify(b)).toBe(true);
  });
;

  it("run from the river to the station in Basel's order: Marktplatz, Old Town, Barfüsserplatz, the station street, SBB, Gundeli", () => {
    expect(MARKTPLATZ.maxZ).toBeLessThan(ALTSTADT.minZ);
    expect(ALTSTADT.maxZ).toBeLessThan(BARFI.plaza.minZ);
    expect(BARFI.plaza.maxZ).toBeLessThanOrEqual(STEINENBERG.z - STEINENBERG.halfWidth);
    expect(BAHNHOFSTRASSE.minZ).toBeGreaterThanOrEqual(STEINENBERG.z);
    expect(BAHNHOFSTRASSE.maxZ).toBe(STATION.minZ - 10);
    expect(BAHNHOFSTRASSE.x).toBeGreaterThan(STATION.minX);
    expect(BAHNHOFSTRASSE.x).toBeLessThan(STATION.maxX);
    expect(STATION.minZ - ALTSTADT.maxZ).toBeGreaterThan(70);
    expect(RHINE.path.length).toBeGreaterThan(2);
    const houses = cityFill();
    const streets = [
      { minX: STEINENBERG.minX, maxX: STEINENBERG.maxX, minZ: STEINENBERG.z - STEINENBERG.halfWidth - STEINENBERG.pavement, maxZ: STEINENBERG.z + STEINENBERG.halfWidth + STEINENBERG.pavement },
      { minX: BAHNHOFSTRASSE.x - BAHNHOFSTRASSE.halfWidth - BAHNHOFSTRASSE.pavement, maxX: BAHNHOFSTRASSE.x + BAHNHOFSTRASSE.halfWidth + BAHNHOFSTRASSE.pavement, minZ: BAHNHOFSTRASSE.minZ, maxZ: BAHNHOFSTRASSE.maxZ },
      BARFI.plaza
    ];
    for (const st of streets) {
      for (const b of solid) expect(b.maxX <= st.minX || b.minX >= st.maxX || b.maxZ <= st.minZ || b.minZ >= st.maxZ, JSON.stringify(b)).toBe(true);
      for (const h of houses) expect(h.maxX <= st.minX || h.minX >= st.maxX || h.maxZ <= st.minZ || h.minZ >= st.maxZ).toBe(true);
    }
    // Shops shoulder to shoulder down both sides of the station street.
    const bs = BAHNHOFSTRASSE;
    for (const side of [-1, 1]) expect(houses.filter((h) => Math.sign(h.cx - bs.x) === side && Math.abs(h.cx - bs.x) < 20 && h.cz > bs.minZ && h.cz < bs.maxZ).length).toBeGreaterThan(2);
  });
});
