import { describe, expect, it } from "vitest";
import { BRIDGES, CITY_SPOTS, FHMM, RHINE, SPAWN, riverZ } from "./layout.js";
import { onBridge, onGround, walkWorld } from "./walk.js";

describe("walking round the city", () => {
  const world = walkWorld();
  const walk = (from: { x: number; z: number }, to: { x: number; z: number }, max = 4000) => {
    let p = from;
    for (let i = 0; i < max && Math.hypot(to.x - p.x, to.z - p.z) > 0.2; i++) {
      const d = Math.hypot(to.x - p.x, to.z - p.z), s = Math.min(0.3, d);
      p = world.step(p, ((to.x - p.x) / d) * s, ((to.z - p.z) / d) * s);
    }
    return p;
  };

  it("starts on free ground by FHMM", () => {
    expect(world.free(SPAWN)).toBe(true);
  });

  it("walks from FHMM down the street to the casino door", () => {
    const route = [{ x: SPAWN.x, z: 3 }, { x: 0, z: 3 }, { x: CITY_SPOTS.casino.x, z: CITY_SPOTS.casino.z }];
    let p: { x: number; z: number } = { x: SPAWN.x, z: SPAWN.z };
    for (const target of route) {
      p = walk(p, target);
      expect(Math.hypot(target.x - p.x, target.z - p.z)).toBeLessThan(0.3);
    }
  });

  it("goes anywhere, not just the main street: over the Mittlere Brücke into Kleinbasel", () => {
    const b = BRIDGES[0]!;
    let p = walk({ x: b.x, z: 3 }, { x: b.x, z: riverZ(b.x) - RHINE.width / 2 - 12 });
    expect(p.z).toBeLessThan(riverZ(b.x) - RHINE.width / 2 - 11);
    p = walk(p, { x: b.x, z: 3 });
    expect(p.z).toBeGreaterThan(2);
  });

  it("stops at the water's edge instead of walking into the Rhine", () => {
    const x = -60, start = { x, z: riverZ(x) + RHINE.width / 2 + 3 };
    expect(onGround(start.x, start.z)).toBe(true);
    const p = walk(start, { x, z: riverZ(x) }, 200);
    expect(onGround(p.x, p.z)).toBe(true);
    expect(p.z).toBeGreaterThan(riverZ(x) + RHINE.width / 2);
  });

  it("knows the bridge decks", () => {
    for (const b of BRIDGES) expect(onBridge(b.x, riverZ(b.x))).toBe(true);
    expect(onBridge(BRIDGES[0]!.x + 40, riverZ(BRIDGES[0]!.x + 40))).toBe(false);
  });

  it("cannot walk through a building", () => {
    const start = { x: (FHMM.minX + FHMM.maxX) / 2, z: FHMM.wing.minZ - 1.5 };
    const p = walk(start, { x: start.x, z: FHMM.low.maxZ + 5 }, 300);
    expect(p.z).toBeLessThan(FHMM.wing.minZ);
  });

  it("keeps the camera out of walls", () => {
    const head = { x: (FHMM.minX + FHMM.maxX) / 2, y: 1.6, z: FHMM.wing.minZ - 2 };
    expect(world.sightLine(head, { ...head, z: FHMM.wing.minZ + 10 })).toBeLessThan(0.3);
    expect(world.sightLine(head, { ...head, z: head.z - 8 })).toBe(1);
  });
});
