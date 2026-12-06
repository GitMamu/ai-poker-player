import { describe, expect, it } from "vitest";
import { angleDelta, easeInOut, move, resolveCircle, segmentHit, spotAt, type Bounds } from "./collision.js";
import type { Box } from "./layout.js";
import {
  BACK_ROWS, CASINO, CITY_SPOTS, COLLIDERS, FHMM, FHMM_BLOCKS, FHMM_HEIGHT, FHMM_LOW_HEIGHT, HALL_COLLIDERS, HALL_SPAWN, HALL_SPOTS, HALL_WALK, SEAT, SPAWN, STREET, STREET_ROWS, WALKABLE, box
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
      expect(free(spot.x, spot.z), name).toBe(true);
    }
  });

  it("has both doors on the street: FHMM's north face, the casino's west face closing the street", () => {
    expect(FHMM.door[1]).toBeCloseTo(FHMM.tall.minZ);
    expect(FHMM.door[0]).toBeGreaterThan(FHMM.wing.maxX);
    expect(CASINO.door[0]).toBeCloseTo(CASINO.center[0] - CASINO.depth / 2);
    expect(Math.abs(CASINO.door[1])).toBeLessThan(STREET.halfWidth);
  });

  it("shapes FHMM as the sketch: a long tall bar, a low bar along one side, a short low wing on the other", () => {
    const length = FHMM.maxX - FHMM.minX;
    expect(length).toBeGreaterThan(50);
    expect(FHMM.low.minZ).toBe(FHMM.tall.maxZ);
    expect(FHMM.wing.maxZ).toBe(FHMM.tall.minZ);
    expect(FHMM.wing.maxX - FHMM.wing.minX).toBeLessThan(length / 4);
    expect(FHMM_HEIGHT).toBeGreaterThan(FHMM_LOW_HEIGHT * 1.6);
  });

  it("puts FHMM at the start of the street and the casino at its end", () => {
    expect((FHMM.minX + FHMM.maxX) / 2).toBeLessThan(-30);
    expect(CASINO.center[0] - CASINO.depth / 2).toBeGreaterThanOrEqual(STREET.maxX);
  });

  it("keeps every street house clear of the others and of both landmarks", () => {
    const boxes = [
      ...FHMM_BLOCKS.slice(0, 2), // the wing sits against the tall bar
      box(CASINO.center[0], CASINO.center[1], CASINO.depth, CASINO.width, 1),
      ...[...STREET_ROWS, ...BACK_ROWS].map((b) => box(b.x, b.z, b.w, b.d, 1))
    ];
    const overlap = (a: (typeof boxes)[number], b: (typeof boxes)[number]) =>
      a.minX < b.maxX - 0.01 && b.minX < a.maxX - 0.01 && a.minZ < b.maxZ - 0.01 && b.minZ < a.maxZ - 0.01;
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b, j) => expect(overlap(a, b), `${i} and ${i + j + 1}`).toBe(false)));
  });

  it("lets you walk from the start to the casino door along the street", () => {
    const route: [number, number][] = [[SPAWN.x, SPAWN.z], [-30, 3], [20, 3], [CITY_SPOTS.casino.x, CITY_SPOTS.casino.z]];
    for (const [x, z] of route) expect(free(x, z), `${x},${z}`).toBe(true);
    let p: { x: number; z: number } = { x: SPAWN.x, z: SPAWN.z };
    for (const [x, z] of route.slice(1)) {
      for (let i = 0; i < 400 && Math.hypot(x - p.x, z - p.z) > 0.05; i++) {
        const d = Math.hypot(x - p.x, z - p.z);
        const step = Math.min(0.2, d);
        p = move(p, ((x - p.x) / d) * step, ((z - p.z) / d) * step, 0.45, COLLIDERS, WALKABLE);
      }
      expect(Math.hypot(x - p.x, z - p.z), `blocked before ${x},${z}`).toBeLessThan(0.1);
    }
    expect(spotAt(p, CITY_SPOTS)).toBe("casino");
  });

  it("opens the casino hall on free floor, away from the exit, with the table spot and seat reachable", () => {
    expect(free(HALL_SPAWN.x, HALL_SPAWN.z, HALL_COLLIDERS, HALL_WALK)).toBe(true);
    expect(spotAt(HALL_SPAWN, HALL_SPOTS)).toBe(null);
    expect(free(HALL_SPOTS.table.x, HALL_SPOTS.table.z, HALL_COLLIDERS, HALL_WALK)).toBe(true);
    expect(free(SEAT.x, SEAT.z, HALL_COLLIDERS, HALL_WALK)).toBe(true);
  });
});
