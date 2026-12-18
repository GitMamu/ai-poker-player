import { describe, expect, it } from "vitest";
import { DREIROSEN, AVENUES, avenueRect, POCKET_PARKS, FLUGHAFEN_ROW, DREISPITZ, DREISPITZ_ROW, JOHANNITER, INDUSTRY, INDUSTRY_HALLS, UNI, UNI_BUILDINGS, UNI_HOF, BADISCHER, NOVARTIS, NOVARTIS_BUILDINGS, CLARA_RIVER_ROW, CLARA_STORES, claraWorld, KHAUS_ROW, KLYBECK_QUARTER, KLYBECK_ROWS, TRAM_TERMINUS, MESSE, KLYBECK, STUECKI, TECHPARK, WIESE, wieseDistance, TREES, ZOLLI_PLAZA_TREES, onZolliPlaza, ZOO_BOUNDS, ZOO_ENCLOSURES, ZOO_LENGTH, ZOO_TREES, zooFrame, zooPoint, BUSES, CENTRALBAHNPLATZ, RAIL_PATHS, RAIL_STREET_BRIDGE, TRAM_ISLANDS, roadHeight, BARFI, MARKTPLATZ, STEINENBERG, ALTSTADT, CLARA_ROWS, SBB_YARD, GUNDELI, GUNDELI_BLOCKS, GUNDELI_STREETS, ZOO, STATION, MAP, RAIL_NS, RAILWAY, TRAINS, TRAM_LINES, railHeight, riverZ, COLLIDERS, KASERNE, PROMENADE, RHINE, ROADS, ROUNDABOUT, ROUNDABOUTS, STADIUM, roadPath, type Box } from "./layout.js";
import { cityFill, riverDistance, WEST_BLOCK_HOUSES } from "./fill.js";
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
    expect(CLARA_ROWS.filter((b) => b.z < 0).length).toBeGreaterThan(6);
    expect(CLARA_ROWS.filter((b) => b.z > 0).length).toBeGreaterThan(6);
    // Old houses along the promenade before Claraplatz, clear of the promenade and the street.
    expect(CLARA_RIVER_ROW.length).toBeGreaterThan(4);
    for (const h of CLARA_RIVER_ROW) {
      for (const x of [h.minX, h.maxX]) expect(riverDistance(x, h.maxZ)).toBeGreaterThanOrEqual(RHINE.width / 2 + PROMENADE);
      expect(h.minZ).toBeGreaterThan(-108 + 4 + 2.2);
    }
    // Department stores open it at Claraplatz, two either side, clear of the street and the roundabout.
    expect(CLARA_STORES.length).toBe(4);
    for (const s of CLARA_STORES) {
      expect(s.maxX <= -20 - 6.2 || s.minX >= -20 + 6.2).toBe(true);
      expect(s.maxZ).toBeLessThan(-108 - ROUNDABOUT.r - ROUNDABOUT.pavement + 3);
      for (const b of CLARA_ROWS.map(claraWorld)) expect(s.maxX <= b.minX || b.maxX <= s.minX || s.maxZ <= b.minZ || b.maxZ <= s.minZ).toBe(true);
    }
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

  it("join every track to another or to the map's edge: no dead ends, and the north–south line merges into the main line", () => {
    const paths = [...RAIL_PATHS, ...RAIL_NS.tracks.map((x) => [[x, RAIL_NS.minZ], [x, RAIL_NS.maxZ]] as const)];
    const near = (x: number, z: number, path: readonly (readonly [number, number])[]) => {
      for (let i = 0; i < path.length - 1; i++) {
        const [ax, az] = path[i]!, [bx, bz] = path[i + 1]!, dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l));
        if (Math.hypot(ax + dx * t - x, az + dz * t - z) < 0.6) return true;
      }
      return false;
    };
    for (const path of paths) for (const [x, z] of [path[0]!, path.at(-1)!]) {
      const edge = x <= MAP.minX || x >= MAP.maxX || z <= MAP.minZ;
      expect(edge || paths.some((other) => other !== path && near(x, z, other)), `dead end at ${x}, ${z}`).toBe(true);
    }
    expect(RAIL_NS.tracks.length).toBe(2);
    expect(RAILWAY.tracks.length).toBe(2);
  });

  it("keep the rails off the streets: over the Kleinbasel street and under St. Jakobs-Strasse on bridges", () => {
    expect(railHeight(RAIL_STREET_BRIDGE.z)).toBeGreaterThanOrEqual(5);
    const x = (RAIL_NS.minX + RAIL_NS.maxX) / 2;
    expect(railHeight(riverZ(x))).toBeGreaterThanOrEqual(RAIL_NS.deck - 1e-9);
    expect(railHeight(RAIL_NS.minZ + 10)).toBe(0);
    // Ground-level rails, sampled every metre.
    const rails: [number, number][] = [];
    for (const path of RAIL_PATHS) for (let i = 0; i < path.length - 1; i++) {
      const [ax, az] = path[i]!, [bx, bz] = path[i + 1]!, n = Math.ceil(Math.hypot(bx - ax, bz - az));
      for (let k = 0; k <= n; k++) rails.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
    }
    const streets = [...GUNDELI_STREETS, CENTRALBAHNPLATZ,
      { minX: STEINENBERG.minX, maxX: STEINENBERG.maxX, minZ: STEINENBERG.z - 7, maxZ: STEINENBERG.z + 7 },
      { minX: BADISCHER.street.x - 7, maxX: BADISCHER.street.x + 7, minZ: BADISCHER.street.minZ, maxZ: BADISCHER.street.maxZ }];
    // Collect every clash, then assert once per rule: an expect per sample is too slow on CI.
    const on = (x: number, z: number, b: { minX: number; maxX: number; minZ: number; maxZ: number }, m: number) => x > b.minX - m && x < b.maxX + m && z > b.minZ - m && z < b.maxZ + m;
    expect(rails.flatMap(([x, z]) => streets.filter((st) => on(x, z, st, 0)).map(() => `rail at ${x}, ${z} on a street`))).toEqual([]);
    // Rails in 10 m cells, so each lookup checks only the rails nearby.
    const grid = new Map<string, [number, number][]>();
    for (const r of rails) { const key = `${Math.floor(r[0] / 10)},${Math.floor(r[1] / 10)}`; (grid.get(key) ?? grid.set(key, []).get(key)!).push(r); }
    const near = (minX: number, maxX: number, minZ: number, maxZ: number) => {
      const out: [number, number][] = [];
      for (let gx = Math.floor(minX / 10); gx <= Math.floor(maxX / 10); gx++) for (let gz = Math.floor(minZ / 10); gz <= Math.floor(maxZ / 10); gz++) out.push(...(grid.get(`${gx},${gz}`) ?? []));
      return out;
    };
    const road = ROADS.find((r) => r.name === "St. Jakobs-Strasse")!;
    const reach = road.halfWidth + road.pavement + 1.6;
    const atGrade: string[] = [];
    for (const [x, z] of roadPath(road.points)) {
      const close = near(x - reach, x + reach, z - reach, z + reach).some(([rx, rz]) => Math.hypot(rx - x, rz - z) < reach);
      if (close && !(roadHeight(z) > 5)) atGrade.push(`road at ${x.toFixed(1)}, ${z.toFixed(1)} crosses the rails at grade`);
    }
    expect(atGrade).toEqual([]);
    // And nothing built on the rails: buildings, then houses.
    expect(solid.flatMap((b) => near(b.minX - 2, b.maxX + 2, b.minZ - 2, b.maxZ + 2).filter(([x, z]) => on(x, z, b, 1.6)).map(([x, z]) => `${x}, ${z} in ${JSON.stringify(b)}`))).toEqual([]);
    expect(cityFill().flatMap((h) => near(h.minX - 2, h.maxX + 2, h.minZ - 2, h.maxZ + 2).filter(([x, z]) => on(x, z, h, 1.6)).map(([x, z]) => `house on the rails at ${x}, ${z}`))).toEqual([]);
    expect(solid.filter((b) => !(b.maxX <= RAIL_NS.minX || b.minX >= RAIL_NS.maxX || b.maxZ <= RAIL_NS.minZ || b.minZ >= RAIL_NS.maxZ)).map((b) => JSON.stringify(b))).toEqual([]);
  }, 30000);

  it("run the trains through: from the north past the Badischer Bahnhof, round the junction, into Basel SBB", () => {
    for (const t of TRAINS) {
      const len = routeLength(t.route);
      for (const s of t.stops) { expect(s.at).toBeGreaterThan(30); expect(s.at).toBeLessThan(len - 30); }
      const seen = new Set<string>();
      let last = tramPose(t, 0);
      for (let time = 0.5; time < 900; time += 0.5) {
        const p = tramPose(t, time);
        expect(Math.hypot(p.x - last.x, p.z - last.z)).toBeLessThan(12);
        last = p;
        if (!p.stop) continue;
        seen.add(p.stop.name);
        if (p.stop.name === "Basel Badischer Bahnhof") {
          expect(p.z).toBeGreaterThan(BADISCHER.forecourt.minZ);
          expect(p.z).toBeLessThan(BADISCHER.forecourt.maxZ);
          expect(RAIL_NS.tracks).toContain(Math.round(p.x));
        }
        if (p.stop.name === "Basel SBB") {
          expect(p.x).toBeGreaterThan(STATION.minX);
          expect(p.x).toBeLessThan(STATION.maxX);
          expect(RAILWAY.tracks).toContain(Math.round(p.z));
        }
      }
      expect(seen.has("Basel Badischer Bahnhof")).toBe(true);
      expect(seen.has("Basel SBB")).toBe(true);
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

  it("lay the zoo out like the Zolli: a long, narrow valley running south-west from near the SBB, houses kept out", () => {
    const west = GUNDELI.x[0]! - GUNDELI.half;
    const gate = zooPoint(0), end = zooPoint(ZOO_LENGTH);
    // Long and narrow, running from near the station south-west.
    expect(ZOO_LENGTH).toBeGreaterThan(ZOO.half * 2 * 5);
    expect(end.x).toBeLessThan(gate.x - 200);
    expect(end.z).toBeGreaterThan(gate.z + 100);
    expect(gate.x).toBeGreaterThan(STATION.minX - 120);
    expect(ZOO_BOUNDS.minZ).toBeGreaterThan(SBB_YARD.maxZ);
    expect(ZOO_BOUNDS.maxZ).toBeLessThanOrEqual(MAP.maxZ - 4);
    expect(ZOO_BOUNDS.minX).toBeGreaterThanOrEqual(MAP.minX);
    // A row of houses between the zoo and Gundeli's west street; none inside the zoo.
    const houses = cityFill();
    expect(houses.filter((h) => h.minX > ZOO_BOUNDS.maxX && h.maxX < west && h.cz > ZOO_BOUNDS.minZ).length).toBeGreaterThan(2);
    for (const h of houses) for (const [x, z] of [[h.minX, h.minZ], [h.maxX, h.minZ], [h.maxX, h.maxZ], [h.minX, h.maxZ], [h.cx, h.cz]] as const) expect(zooFrame(x, z).outside).toBeGreaterThan(0);
    // Every enclosure inside, clear of the path and the stream; lots of trees.
    for (const e of ZOO_ENCLOSURES) {
      const f = zooFrame(e.x, e.z);
      expect(Math.abs(f.off) + e.b).toBeLessThan(ZOO.half);
      expect(Math.abs(f.off - ZOO.path.off)).toBeGreaterThan(e.b + 1.4);
      if (e.key !== "ducks") expect(Math.abs(f.off - ZOO.stream.off)).toBeGreaterThan(e.b + 1.4);
    }
    expect(ZOO_TREES.length).toBeGreaterThan(150);
  });
;

  it("keep the SBB's track field clear of houses, behind a grand station", () => {
    expect(STATION.maxX - STATION.minX).toBeGreaterThanOrEqual(70);
    for (const h of cityFill()) expect(h.maxX <= SBB_YARD.minX || h.minX >= SBB_YARD.maxX || h.maxZ <= SBB_YARD.minZ || h.minZ >= SBB_YARD.maxZ).toBe(true);
    for (const b of solid) expect(b.maxX <= SBB_YARD.minX || b.minX >= SBB_YARD.maxX || b.maxZ <= SBB_YARD.minZ || b.minZ >= SBB_YARD.maxZ, JSON.stringify(b)).toBe(true);
  });
;

  it("run from the river to the station in Basel's order: Marktplatz, Old Town, Barfüsserplatz, Steinenberg, the Centralbahnplatz, SBB, Gundeli", () => {
    expect(MARKTPLATZ.maxZ).toBeLessThan(ALTSTADT.minZ);
    // The Old Town comes down beside the Barfüsserplatz (Leonhardsberg, Kohlenberg) to Steinenberg.
    expect(ALTSTADT.maxZ).toBeLessThan(STEINENBERG.z - STEINENBERG.halfWidth - STEINENBERG.pavement);
    expect(BARFI.plaza.maxZ).toBeLessThanOrEqual(STEINENBERG.z - STEINENBERG.halfWidth);
    expect(STATION.minZ - ALTSTADT.maxZ).toBeGreaterThan(60);
    expect(GUNDELI.z[0]!).toBeGreaterThan(SBB_YARD.maxZ);
  });

  it("open the Centralbahnplatz from the station all the way to Steinenberg, tram stops running straight at the station", () => {
    const P = CENTRALBAHNPLATZ;
    expect(P.minZ).toBeCloseTo(STEINENBERG.z + STEINENBERG.halfWidth + STEINENBERG.pavement);
    expect(P.maxZ).toBe(STATION.minZ);
    expect(P.minX).toBeLessThan(STATION.minX);
    expect(P.maxX).toBeGreaterThan(STATION.maxX);
    for (const h of cityFill()) expect(h.maxX <= P.minX || h.minX >= P.maxX || h.maxZ <= P.minZ || h.minZ >= P.maxZ).toBe(true);
    // Only the waiting buses stand on the square.
    for (const b of solid) if (b.height > 3.3) expect(b.maxX <= P.minX || b.minX >= P.maxX || b.maxZ <= P.minZ || b.minZ >= P.maxZ, JSON.stringify(b)).toBe(true);
    // The terminus: tracks side by side between the two lines, an island between each pair.
    const all = [18.8, ...TRAM_TERMINUS.tracks, 61.2];
    for (let i = 0; i < all.length - 1; i++) expect(TRAM_TERMINUS.islands.some((x) => x - 1.5 > all[i]! + 1.2 && x + 1.5 < all[i + 1]! - 1.2)).toBe(true);
    for (const w of TRAM_TERMINUS.waiting) expect(TRAM_TERMINUS.tracks).toContain(w.x);
    for (const isl of TRAM_ISLANDS) {
      expect(isl.maxZ - isl.minZ).toBeGreaterThan(20);
      const line = TRAM_LINES.find((l) => l.name === isl.line)!;
      let stopped: { x: number; z: number } | null = null;
      for (let time = 0; time < 400 && !stopped; time += 0.25) { const p = tramPose(line, time); if (p.stop?.name === "Bahnhof SBB") stopped = p; }
      expect(stopped).not.toBeNull();
      expect(Math.abs(stopped!.x - isl.x)).toBeCloseTo(3.6, 0);
      expect(stopped!.z).toBeGreaterThan(isl.minZ);
      expect(stopped!.z).toBeLessThan(isl.maxZ);
    }
  });

  it("park buses in front of the Badischer Bahnhof, on its forecourt", () => {
    const here = BUSES.filter((b) => b.alongZ);
    expect(here.length).toBeGreaterThanOrEqual(3);
    for (const b of here) {
      expect(b.x).toBeGreaterThan(BADISCHER.forecourt.minX);
      expect(b.x).toBeLessThan(BADISCHER.forecourt.maxX);
      expect(b.z).toBeGreaterThan(BADISCHER.forecourt.minZ);
      expect(b.z).toBeLessThan(BADISCHER.forecourt.maxZ);
    }
  });

  it("keep every tree off the rails, and give the zoo a forecourt between the railway and its entrance", () => {
    const rails: [number, number][] = [];
    for (const path of RAIL_PATHS) for (let i = 0; i < path.length - 1; i++) {
      const [ax, az] = path[i]!, [bx, bz] = path[i + 1]!, n = Math.ceil(Math.hypot(bx - ax, bz - az));
      for (let k = 0; k <= n; k++) rails.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
    }
    for (const [tx, tz] of [...TREES, ...ZOO_TREES, ...ZOLLI_PLAZA_TREES]) expect(rails.some(([x, z]) => Math.hypot(x - tx, z - tz) < 3), `tree at ${tx}, ${tz} on the rails`).toBe(false);
    // The forecourt: a real square in front of the gate, clear of the rails and houses.
    const gate = zooPoint(ZOO.gate, -ZOO.half - 4);
    expect(onZolliPlaza(gate.x, gate.z)).toBe(true);
    for (const [x, z] of rails) expect(onZolliPlaza(x, z)).toBe(false);
    for (const h of cityFill()) expect(onZolliPlaza(h.cx, h.cz)).toBe(false);
    expect(ZOLLI_PLAZA_TREES.length).toBeGreaterThan(8);
  });

  it("lay out Klybeck after the map: the Wiese mouth, the harbour basins, the Nordstern on the Rhine, Stücki Park and the Technologiepark", () => {
    const K = KLYBECK, S = K.ship;
    // The Wiese meets the Rhine; the ship lies in the water beside the Westquai.
    expect(riverDistance(WIESE.path[0]![0], WIESE.path[0]![1])).toBeLessThan(RHINE.width / 2);
    for (const z of [S.minZ, S.maxZ]) for (const x of [S.x - S.half, S.x + S.half]) expect(riverDistance(x, z)).toBeLessThan(RHINE.width / 2 - 0.5);
    // The basin lies between the Westquai and the east quay; the Westquai's buildings stand on it.
    expect(K.peninsula.maxX).toBe(K.basin1.minX);
    expect(K.basin1.maxX).toBe(K.eastQuay.minX);
    for (const r of [K.museum, K.silo, K.sandoase]) expect(r.minX >= K.peninsula.minX && r.maxX <= K.peninsula.maxX && r.minZ >= K.peninsula.minZ && r.maxZ <= K.peninsula.maxZ).toBe(true);
    // Nothing built in the water, on the quays, Stücki's square or the Technologiepark's campus.
    const inside = (h: { minX: number; maxX: number; minZ: number; maxZ: number }, r: { minX: number; maxX: number; minZ: number; maxZ: number }) => h.minX < r.maxX && r.minX < h.maxX && h.minZ < r.maxZ && r.minZ < h.maxZ;
    for (const h of cityFill()) {
      for (const r of [K.basin1, K.basin2, K.peninsula, K.eastQuay, K.quay, STUECKI.campus]) expect(inside(h, r), `${h.cx}, ${h.cz}`).toBe(false);
      expect(wieseDistance(h.cx, h.cz)).toBeGreaterThan(WIESE.half);
    }
    // The kHaus on the quay; the swimming steps between the Wiese mouth and the marina, going down into the water.
    expect(K.khaus.minX >= K.quay.minX && K.khaus.maxX <= K.quay.maxX && K.khaus.minZ >= K.quay.minZ && K.khaus.maxZ <= K.quay.maxZ).toBe(true);
    expect(K.steps.minZ).toBeGreaterThan(WIESE.path[0]![1] + WIESE.half);
    expect(K.steps.maxZ).toBeLessThan(K.marina.minZ);
    expect(0.15 - (K.steps.count - 1) * 0.42).toBeLessThan(RHINE.water);
    // The kHaus stands in a closed row: neighbours touch it at both ends, and the row turns the corner.
    expect(KHAUS_ROW.some((b) => b.maxZ === K.khaus.minZ)).toBe(true);
    expect(KHAUS_ROW.some((b) => b.minZ === K.khaus.maxZ)).toBe(true);
    expect(KHAUS_ROW.filter((b) => b.alongX).length).toBeGreaterThan(1);
    for (let i = 0; i < KHAUS_ROW.length; i++) for (let j = i + 1; j < KHAUS_ROW.length; j++) {
      const a = KHAUS_ROW[i]!, b = KHAUS_ROW[j]!;
      expect(a.minX < b.maxX - 0.7 && b.minX < a.maxX - 0.7 && a.minZ < b.maxZ - 0.7 && b.minZ < a.maxZ - 0.7, `${i} ${j}`).toBe(false);
    }
    // The Klybeck quarter: its blocks and park clear of the Wiese, the streets and each other; no fill houses in it.
    const Qa = KLYBECK_QUARTER;
    for (const b of [...Qa.blocks, Qa.park]) for (const [x, z] of [[b.minX, b.minZ], [b.maxX, b.minZ]] as const) expect(wieseDistance(x, z)).toBeGreaterThan(WIESE.half + 2.5);
    for (const h of KLYBECK_ROWS) {
      expect(h.minX).toBeGreaterThanOrEqual(Qa.area.minX); expect(h.maxX).toBeLessThanOrEqual(Qa.area.maxX);
      expect(h.maxZ <= Qa.street.z - Qa.street.halfWidth || h.minZ >= Qa.street.z + Qa.street.halfWidth).toBe(true);
      expect(h.maxX <= Qa.lane.x - Qa.lane.halfWidth || h.minX >= Qa.lane.x + Qa.lane.halfWidth).toBe(true);
      expect(h.maxX <= Qa.park.minX || h.minX >= Qa.park.maxX || h.maxZ <= Qa.park.minZ || h.minZ >= Qa.park.maxZ).toBe(true);
    }
    for (let i = 0; i < KLYBECK_ROWS.length; i++) for (let j = i + 1; j < KLYBECK_ROWS.length; j++) {
      const a = KLYBECK_ROWS[i]!, b = KLYBECK_ROWS[j]!;
      expect(a.minX < b.maxX - 0.01 && b.minX < a.maxX - 0.01 && a.minZ < b.maxZ - 0.01 && b.minZ < a.maxZ - 0.01, `${i} ${j}`).toBe(false);
    }
    for (const h of cityFill()) expect(h.maxX <= Qa.area.minX || h.minX >= Qa.area.maxX || h.maxZ <= Qa.area.minZ || h.minZ >= Qa.area.maxZ).toBe(true);
    expect(KLYBECK_ROWS.length).toBeGreaterThan(30);
    // Stücki past the Wiese along Hochbergerstrasse, with housing between it and the Messe.
    for (const [x, z] of [[STUECKI.campus.minX, STUECKI.campus.minZ], [STUECKI.campus.minX, STUECKI.campus.maxZ]] as const) expect(wieseDistance(x, z)).toBeGreaterThan(WIESE.half + 2);
    expect(STUECKI.campus.maxZ).toBeLessThan(MESSE.hall1.minZ - 80);
    // Housing between Stücki and the Messe: generated houses, or the closed blocks that replace them.
    const between = (x: number, z: number) => x > 70 && x < 200 && z < MESSE.hall1.minZ - 10 && z > STUECKI.campus.maxZ + 4;
    expect(cityFill().filter((h) => between(h.cx, h.cz)).length + WEST_BLOCK_HOUSES.filter((h) => between((h.minX + h.maxX) / 2, (h.minZ + h.maxZ) / 2)).length).toBeGreaterThan(15);
    // One entrance tower, at the front by the forecourt.
    expect(STUECKI.towers).toHaveLength(1);
    expect(STUECKI.towers[0]!.maxZ).toBeGreaterThan(STUECKI.mall.maxZ - 20);
    // The four labs over one street from the mall, the Technologiepark beyond, all clear of Schwarzwaldallee.
    expect(TECHPARK.labs).toHaveLength(4);
    expect(TECHPARK.lab.minX - STUECKI.mall.maxX).toBeLessThan(20);
    expect(TECHPARK.building.minX).toBeGreaterThan(TECHPARK.lab.maxX + 6);
    expect(TECHPARK.building.maxX + 1).toBeLessThan(226 - 6.2);
    expect(BUSES.some((b) => b.sign.includes("Stücki") && b.z > STUECKI.square.minZ && b.z < STUECKI.square.maxZ)).toBe(true);
  });

  it("put the university and the hospital south of Novartis, the Hof open, nothing on Spitalstrasse", () => {
    expect(UNI.area.maxZ).toBeLessThan(0);
    // Not right against Novartis: a strip of housing between them.
    expect(UNI.area.minZ - NOVARTIS.area.maxZ).toBeGreaterThan(50);
    expect(UNI_HOF.maxX - UNI_HOF.minX).toBeGreaterThan(40);
    expect(UNI.biozentrum.height).toBeGreaterThan(50);
    for (const b of UNI_BUILDINGS) {
      expect(b.minX >= UNI.area.minX && b.maxX <= UNI.area.maxX && b.minZ >= UNI.area.minZ && b.maxZ <= UNI.area.maxZ).toBe(true);
      expect(b.maxZ <= UNI.street.z - UNI.street.halfWidth || b.minZ >= UNI.street.z + UNI.street.halfWidth).toBe(true);
      expect(b.minX >= UNI_HOF.maxX || b.maxX <= UNI_HOF.minX || b.minZ >= UNI_HOF.maxZ || b.maxZ <= UNI_HOF.minZ).toBe(true);
    }
    // Clear of the Rhine's promenade.
    expect(UNI.area.maxX).toBeLessThan(RHINE.path.at(-1)![0] - RHINE.width / 2 - PROMENADE);
  });

  it("bridge the Rhine from the University Hospital, on Spitalstrasse, clear of every building", () => {
    expect(JOHANNITER.z).toBe(UNI.street.z);
    expect(JOHANNITER.minX).toBeLessThanOrEqual(UNI.area.maxX);
    const riverX = RHINE.path.at(-1)![0];
    expect(JOHANNITER.minX).toBeLessThan(riverX - RHINE.width / 2 - PROMENADE + 0.5);
    expect(JOHANNITER.maxX).toBeGreaterThan(riverX + RHINE.width / 2);
    for (const b of COLLIDERS) expect(b.maxX <= JOHANNITER.minX || b.minX >= JOHANNITER.approachX || b.maxZ <= JOHANNITER.z - JOHANNITER.halfWidth || b.minZ >= JOHANNITER.z + JOHANNITER.halfWidth, JSON.stringify(b)).toBe(true);
  });

  it("bridge the Rhine at the Novartis Campus's south edge to the kHaus: the Dreirosenbrücke", () => {
    expect(DREIROSEN.z + DREIROSEN.halfWidth).toBeLessThan(UNI.area.minZ);
    expect(DREIROSEN.z - DREIROSEN.halfWidth).toBeGreaterThan(NOVARTIS.area.maxZ);
    for (const b of COLLIDERS) expect(b.maxX <= DREIROSEN.minX || b.minX >= DREIROSEN.approachX || b.maxZ <= DREIROSEN.z - DREIROSEN.halfWidth || b.minZ >= DREIROSEN.z + DREIROSEN.halfWidth, JSON.stringify(b)).toBe(true);
  });

  it("put a row of buildings between the stadium's street and the Dreispitz railway, off Oslo-Strasse", () => {
    expect(DREISPITZ_ROW.length).toBeGreaterThan(8);
    for (const b of DREISPITZ_ROW) {
      expect(b.minZ).toBeGreaterThan(DREISPITZ.link.z + DREISPITZ.link.halfWidth + 3);
      expect(b.maxZ).toBeLessThan(DREISPITZ.rail.tracks[0] - 3);
      expect(b.maxX <= DREISPITZ.oslo.x - DREISPITZ.oslo.halfWidth || b.minX >= DREISPITZ.oslo.x + DREISPITZ.oslo.halfWidth).toBe(true);
    }
  });

  it("lay avenues and neighbourhood parks through the housing quarters, clear of every building, the river and the zoo", () => {
    const solid = COLLIDERS.filter((b) => !FLUGHAFEN_ROW.some((r) => r.minX === b.minX && r.minZ === b.minZ));
    for (const r of [...AVENUES.map(avenueRect), ...POCKET_PARKS]) {
      for (const b of solid) expect(b.maxX <= r.minX || b.minX >= r.maxX || b.maxZ <= r.minZ || b.minZ >= r.maxZ, JSON.stringify(r) + " " + JSON.stringify(b)).toBe(true);
      for (let x = r.minX; x <= r.maxX; x += 4) for (let z = r.minZ; z <= r.maxZ; z += 4) expect(riverDistance(x, z)).toBeGreaterThan(RHINE.width / 2 + PROMENADE - 0.5);
      expect(r.maxX <= ZOO_BOUNDS.minX || r.minX >= ZOO_BOUNDS.maxX || r.maxZ <= ZOO_BOUNDS.minZ || r.minZ >= ZOO_BOUNDS.maxZ).toBe(true);
    }
    expect(FLUGHAFEN_ROW.length).toBeGreaterThan(10);
  });

  it("fill the industrial zones with halls that keep apart, off the roads and the railways", () => {
    expect(Object.keys(INDUSTRY).length).toBe(3);
    for (const z of [INDUSTRY.flughafen, INDUSTRY.wolf]) expect(INDUSTRY_HALLS.filter((h) => h.minX >= z.minX && h.maxX <= z.maxX && h.minZ >= z.minZ && h.maxZ <= z.maxZ).length).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < INDUSTRY_HALLS.length; i++) for (let j = i + 1; j < INDUSTRY_HALLS.length; j++) {
      const a = INDUSTRY_HALLS[i]!, b = INDUSTRY_HALLS[j]!;
      expect(a.maxX <= b.minX || b.maxX <= a.minX || a.maxZ <= b.minZ || b.maxZ <= a.minZ).toBe(true);
    }
    for (const h of INDUSTRY_HALLS) {
      for (const path of RAIL_PATHS) for (const [x, z] of path) expect(x < h.minX - 3 || x > h.maxX + 3 || z < h.minZ - 3 || z > h.maxZ + 3).toBe(true);
      for (const road of ROADS) for (const [x, z] of roadPath(road.points)) expect(x < h.minX - road.halfWidth || x > h.maxX + road.halfWidth || z < h.minZ - road.halfWidth || z > h.maxZ + road.halfWidth).toBe(true);
      expect(h.minX < STADIUM.maxX && STADIUM.minX < h.maxX && h.minZ < STADIUM.maxZ && STADIUM.minZ < h.maxZ).toBe(false);
    }
  });

  it("put the Novartis Campus up the Grossbasel bank opposite Klybeck, along Fabrikstrasse, its park on the Rhine", () => {
    const N = NOVARTIS;
    // On the Grossbasel side of the river, opposite the harbour, clear of the promenade.
    expect(N.area.maxX).toBeLessThanOrEqual(RHINE.path.at(-1)![0] - RHINE.width / 2 - PROMENADE);
    expect(N.area.minZ).toBeLessThan(KLYBECK.peninsula.maxZ);
    // Its buildings either side of Fabrikstrasse, none on it, none overlapping another.
    for (const b of NOVARTIS_BUILDINGS) {
      expect(b.maxX <= N.spine.x - N.spine.halfWidth || b.minX >= N.spine.x + N.spine.halfWidth).toBe(true);
      expect(b.minX >= N.area.minX && b.maxX <= N.park.minX && b.minZ >= N.area.minZ && b.maxZ <= N.gate.z).toBe(true);
    }
    for (let i = 0; i < NOVARTIS_BUILDINGS.length; i++) for (let j = i + 1; j < NOVARTIS_BUILDINGS.length; j++) {
      const a = NOVARTIS_BUILDINGS[i]!, b = NOVARTIS_BUILDINGS[j]!;
      expect(a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ, `${i} ${j}`).toBe(false);
    }
    for (const h of cityFill()) expect(h.maxX <= N.area.minX || h.minX >= N.area.maxX || h.maxZ <= N.area.minZ || h.minZ >= N.area.maxZ).toBe(true);
  });
});
