import { describe, expect, it } from "vitest";
import { angleDelta, easeInOut, move, resolveCircle, segmentHit, spotAt, type Bounds } from "./collision.js";
import type { Box } from "./layout.js";
import {
  BACK_ROWS, BRIDGES, CASINO, DREISPITZ, DREISPITZ_BUILDINGS, NOVARTIS, HIGHRISES, CITY_SPOTS, COLLIDERS, FHMM, FHMM_BLOCKS, FHMM_HEIGHT, FHMM_LOW_HEIGHT, HALL_COLLIDERS, HALL_SPAWN, HALL_SPOTS, HALL_WALK, MAP, MUENSTER, PROMENADE, RATHAUS, RHINE, ROCHE, ROCHE_HEIGHTS, SEAT, SPAWN, STATION, STREET, STREET_ROWS, WALKABLE, box, riverZ
} from "./layout.js";

const open = { minX: -100, maxX: 100, minZ: -100, maxZ: 100 };
const wall = box(0, 0, 4, 4, 3); // x and z from -2 to 2

describe("walking into things", () => {
  it("pushes a walker out of a wall it touches", () => {
    const p = resolveCircle({ x: 2.2, z: 0 }, 0.5, [wall], open);
    expect(p.x).toBeCloseTo(2.5);
    expect(p.z).toBeCloseTo(0);
  });

  it("leaves by the nearest face when the centre ended up inside", () => {
    const p = resolveCircle({ x: 0, z: 1.8 }, 0.5, [wall], open);
    expect(p.z).toBeCloseTo(2.5);
  });

  it("cannot tunnel through a thin wall in one big step", () => {
    const thin = box(0, 0, 0.3, 20, 3);
    const p = move({ x: -1, z: 0 }, 5, 0, 0.45, [thin], open);
    expect(p.x).toBeLessThan(0);
  });

  it("slides along a wall instead of stopping dead", () => {
    const p = move({ x: -2.6, z: 0 }, 1, 1, 0.5, [wall], open);
    expect(p.x).toBeCloseTo(-2.5);
    expect(p.z).toBeCloseTo(1);
  });

  it("keeps a walker inside the bounds", () => {
    const p = resolveCircle({ x: 500, z: -500 }, 0.5, [], WALKABLE);
    expect(p).toEqual({ x: WALKABLE.maxX, z: WALKABLE.minZ });
  });
});

describe("camera sight lines", () => {
  it("finds the first wall between the player and the camera", () => {
    const t = segmentHit({ x: -5, y: 1, z: 0 }, { x: 5, y: 1, z: 0 }, [wall]);
    expect(t).toBeCloseTo(0.3);
  });

  it("sees over a box lower than the line", () => {
    expect(segmentHit({ x: -5, y: 4, z: 0 }, { x: 5, y: 4, z: 0 }, [wall])).toBe(1);
  });

  it("reports a clear line as 1", () => {
    expect(segmentHit({ x: -5, y: 1, z: 5 }, { x: 5, y: 1, z: 5 }, [wall])).toBe(1);
  });
});

describe("helpers", () => {
  it("turns the short way round", () => {
    expect(angleDelta(0.1, Math.PI * 2 - 0.1)).toBeCloseTo(-0.2);
    expect(angleDelta(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2);
  });

  it("eases from 0 to 1", () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(0.5)).toBeCloseTo(0.5);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(3)).toBe(1);
  });
});

describe("city plan", () => {
  const free = (x: number, z: number, boxes: readonly Box[] = COLLIDERS, bounds: Bounds = WALKABLE) => {
    const p = resolveCircle({ x, z }, 0.45, boxes, bounds);
    return Math.hypot(p.x - x, p.z - z) < 1e-6;
  };

  it("starts the player on open ground", () => {
    expect(free(SPAWN.x, SPAWN.z)).toBe(true);
  });

  it("puts every outdoor interaction spot where you can stand", () => {
    for (const [name, spot] of Object.entries(CITY_SPOTS)) {
      expect(free(spot.x, spot.z, COLLIDERS, MAP), name).toBe(true);
    }
  });

  it("opens FHMM's door onto its plaza and the casino's onto its forecourt", () => {
    expect(FHMM.door[1]).toBeCloseTo(FHMM.wing.minZ);
    expect(FHMM.door[1]).toBeCloseTo(FHMM.plaza.maxZ);
    expect(CASINO.door[0]).toBeCloseTo(CASINO.center[0] - CASINO.depth / 2);
    expect(CASINO.door[0]).toBeGreaterThan(CASINO.forecourt.minX);
    expect(CASINO.door[1]).toBeGreaterThan(CASINO.forecourt.minZ);
    expect(CASINO.door[1]).toBeLessThan(CASINO.forecourt.maxZ);
  });

  it("shapes FHMM as the sketch: a long tall bar with a low bar of the same length on each side", () => {
    const length = FHMM.maxX - FHMM.minX;
    expect(length).toBeGreaterThan(50);
    expect(FHMM.low.minZ).toBe(FHMM.tall.maxZ);
    expect(FHMM.wing.maxZ).toBe(FHMM.tall.minZ);
    expect(FHMM.wing.maxX - FHMM.wing.minX).toBe(length);
    expect(FHMM_HEIGHT).toBeGreaterThan(FHMM_LOW_HEIGHT * 1.6);
  });

  it("puts FHMM in the Dreispitz and the casino west of the Novartis Campus", () => {
    const D = DREISPITZ.area;
    expect(FHMM.plaza.minX).toBeGreaterThanOrEqual(D.minX);
    expect(FHMM.plaza.maxX).toBeLessThan(DREISPITZ.oslo.x - DREISPITZ.oslo.halfWidth);
    expect(FHMM.plaza.minZ).toBeGreaterThan(DREISPITZ.rail.tracks[1]);
    expect(FHMM.low.maxZ).toBeLessThan(DREISPITZ.platz.minZ);
    expect(CASINO.forecourt.maxX).toBeLessThan(NOVARTIS.area.minX);
    expect(CASINO.center[1]).toBeGreaterThan(NOVARTIS.area.minZ);
    expect(CASINO.center[1]).toBeLessThan(NOVARTIS.area.maxZ);
    expect(CASINO.road.x - CASINO.road.halfWidth).toBeGreaterThan(MAP.minX);
  });

  it("keeps the Dreispitz buildings apart, off its streets and its railway", () => {
    const D = DREISPITZ, all = [...DREISPITZ_BUILDINGS, ...FHMM_BLOCKS];
    for (const b of all) {
      expect(b.minX >= D.area.minX && b.maxX <= D.area.maxX && b.minZ >= D.area.minZ && b.maxZ <= D.area.maxZ).toBe(true);
      expect(b.maxX <= D.oslo.x - D.oslo.halfWidth || b.minX >= D.oslo.x + D.oslo.halfWidth).toBe(true);
      expect(b.maxZ <= D.florenz.z - D.florenz.halfWidth || b.minZ >= D.florenz.z + D.florenz.halfWidth).toBe(true);
      expect(b.minZ > D.rail.tracks[1] + 3 || b.maxZ < D.rail.tracks[0] - 3).toBe(true);
    }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i]!, b = all[j]!;
      expect(a.maxX <= b.minX || b.maxX <= a.minX || a.maxZ <= b.minZ || b.maxZ <= a.minZ, `${i} ${j}`).toBe(true);
    }
  });

  it("keeps every street house clear of the others and of both landmarks", () => {
    const boxes = [
      ...FHMM_BLOCKS,
      box(CASINO.center[0], CASINO.center[1], CASINO.depth, CASINO.width, 1),
      ...[...STREET_ROWS, ...BACK_ROWS].map((b) => box(b.x, b.z, b.w, b.d, 1)),
      ...HIGHRISES, ...ROCHE.towers.map((t) => ({ ...t, height: 1 })), ...ROCHE.buildings.map((b) => ({ ...b, height: 1 }))
    ];
    const overlap = (a: (typeof boxes)[number], b: (typeof boxes)[number]) =>
      a.minX < b.maxX - 0.01 && b.minX < a.maxX - 0.01 && a.minZ < b.maxZ - 0.01 && b.minZ < a.maxZ - 0.01;
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b, j) => expect(overlap(a, b), `${i} and ${i + j + 1}`).toBe(false)));
  });

  it("keeps FHMM and the casino at opposite ends of the city", () => {
    expect(Math.hypot(CASINO.center[0] - (FHMM.minX + FHMM.maxX) / 2, CASINO.center[1] - FHMM.door[1])).toBeGreaterThan(600);
  });

  it("builds nothing in the Rhine and everything on the map", () => {
    const segDist = (x: number, z: number) => {
      let best = Infinity;
      for (let i = 0; i < RHINE.path.length - 1; i++) {
        const [ax, az] = RHINE.path[i]!, [bx, bz] = RHINE.path[i + 1]!;
        const dx = bx - ax, dz = bz - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
        best = Math.min(best, Math.hypot(x - (ax + t * dx), z - (az + t * dz)));
      }
      return best;
    };
    const boxes = [...FHMM_BLOCKS, ...[...STREET_ROWS, ...BACK_ROWS].map((b) => box(b.x, b.z, b.w, b.d, 1)), { ...MUENSTER }, { ...RATHAUS }, { ...STATION }, ...ROCHE.towers, ...ROCHE.buildings, ...HIGHRISES];
    for (const b of boxes) {
      for (const [x, z] of [[b.minX, b.minZ], [b.maxX, b.minZ], [b.minX, b.maxZ], [b.maxX, b.maxZ], [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2]] as const) {
        expect(segDist(x, z), `${b.minX},${b.minZ}`).toBeGreaterThan(RHINE.width / 2 + PROMENADE);
        expect(x > MAP.minX && x < MAP.maxX && z > MAP.minZ && z < MAP.maxZ).toBe(true);
      }
    }
  });

  it("gives Roche two white towers, Bau 2 the taller, with campus buildings round them", () => {
    expect(ROCHE.towers).toHaveLength(2);
    expect(ROCHE_HEIGHTS[1]).toBeGreaterThan(ROCHE_HEIGHTS[0]!);
    expect(ROCHE.buildings.length).toBeGreaterThanOrEqual(4);
    for (const t of ROCHE.towers) expect(t.maxX - (t.steps.length - 1) * t.setback - t.minX).toBeGreaterThan(5);
  });

  it("lands each bridge on the river's east–west stretch", () => {
    for (const b of BRIDGES) expect(riverZ(b.x)).toBeLessThan(-50);
  });

  it("opens the casino hall on free floor, away from the exit, with the table spot and seat reachable", () => {
    expect(free(HALL_SPAWN.x, HALL_SPAWN.z, HALL_COLLIDERS, HALL_WALK)).toBe(true);
    expect(spotAt(HALL_SPAWN, HALL_SPOTS)).toBe(null);
    expect(free(HALL_SPOTS.table.x, HALL_SPOTS.table.z, HALL_COLLIDERS, HALL_WALK)).toBe(true);
    expect(free(SEAT.x, SEAT.z, HALL_COLLIDERS, HALL_WALK)).toBe(true);
  });
});
