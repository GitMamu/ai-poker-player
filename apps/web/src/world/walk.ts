/**
 * Walking round the city: where you can stand, what stops you, and how the camera keeps out of
 * walls. Pure TypeScript (no three.js), so it is tested like the rest of the plan.
 *
 * You can walk anywhere on land (streets, squares, courtyards, the promenade) and over the
 * bridges, never into the Rhine. Every building stops you: the hand-placed ones as boxes, the
 * generated houses as rectangles turned to their own angle.
 */
import { BRIDGE, BRIDGES, COLLIDERS, MAP, RHINE, box, riverZ, type Box } from "./layout.js";
import { altstadt, SQUARES } from "./altstadt.js";
import { cityFill, riverDistance, type FillHouse } from "./fill.js";

export type Obstacle = Readonly<{ cx: number; cz: number; w: number; d: number; angle: number; height: number }>;
export type P = Readonly<{ x: number; z: number }>;

/** How close to the water you can go: the railing at the quay's edge. */
const WATER_EDGE = RHINE.width / 2 + 0.7;
/** Bridges: from bank to bank, a little onto each. */
const SPAN = RHINE.width + 4;
const CELL = 24;

const fromBox = (b: Box): Obstacle => ({ cx: (b.minX + b.maxX) / 2, cz: (b.minZ + b.maxZ) / 2, w: b.maxX - b.minX, d: b.maxZ - b.minZ, angle: 0, height: b.height });
const fromHouse = (h: FillHouse): Obstacle => ({ cx: h.cx, cz: h.cz, w: h.w, d: h.d, angle: h.angle, height: h.h + (h.roof === "gable" ? 5 : 0.5) });

/** Whether a point is on a bridge deck. */
export function onBridge(x: number, z: number) {
  return BRIDGES.some((b) => Math.abs(x - b.x) < BRIDGE.halfWidth - 0.5 && Math.abs(z - riverZ(b.x)) < SPAN / 2);
}

/** Whether you can stand here, ignoring buildings: on the map, and on land or a bridge. */
export function onGround(x: number, z: number) {
  if (x < MAP.minX + 3 || x > MAP.maxX - 3 || z < MAP.minZ + 3 || z > MAP.maxZ - 3) return false;
  return riverDistance(x, z) >= WATER_EDGE || onBridge(x, z);
}

/** The Old Town's fountains: you walk round them. */
const FOUNTAINS: Box[] = SQUARES.map((q) => box(q.x, q.z, q.fountain === "spire" ? 6.4 : 3, q.fountain === "spire" ? 6.4 : 2, 2));

export function walkWorld(houses: readonly FillHouse[] = [...cityFill(), ...altstadt()], boxes: readonly Box[] = [...COLLIDERS, ...FOUNTAINS]) {
  const obstacles: Obstacle[] = [...boxes.map(fromBox), ...houses.map(fromHouse)];
  const grid = new Map<string, number[]>();
  obstacles.forEach((o, i) => {
    const r = Math.hypot(o.w, o.d) / 2;
    for (let gx = Math.floor((o.cx - r) / CELL); gx <= Math.floor((o.cx + r) / CELL); gx++)
      for (let gz = Math.floor((o.cz - r) / CELL); gz <= Math.floor((o.cz + r) / CELL); gz++) {
        const k = `${gx},${gz}`;
        (grid.get(k) ?? grid.set(k, []).get(k)!).push(i);
      }
  });
  const near = (x: number, z: number, reach: number) => {
    const found = new Set<number>();
    for (let gx = Math.floor((x - reach) / CELL); gx <= Math.floor((x + reach) / CELL); gx++)
      for (let gz = Math.floor((z - reach) / CELL); gz <= Math.floor((z + reach) / CELL); gz++)
        for (const i of grid.get(`${gx},${gz}`) ?? []) found.add(i);
    return [...found].map((i) => obstacles[i]!);
  };

  /** Push a circle out of every obstacle it overlaps. */
  const pushOut = (p: P, radius: number): P => {
    let { x, z } = p;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const o of near(x, z, radius + 2)) {
        const c = Math.cos(o.angle), s = Math.sin(o.angle);
        const lx = (x - o.cx) * c + (z - o.cz) * s, lz = -(x - o.cx) * s + (z - o.cz) * c;
        const hx = o.w / 2, hz = o.d / 2;
        const qx = Math.max(-hx, Math.min(hx, lx)), qz = Math.max(-hz, Math.min(hz, lz));
        let ox = lx - qx, oz = lz - qz;
        const dist = Math.hypot(ox, oz);
        if (dist >= radius) continue;
        let nx: number, nz: number;
        if (dist > 1e-6) { ox /= dist; oz /= dist; nx = qx + ox * radius; nz = qz + oz * radius; }
        else {
          // Inside: leave by the nearest face.
          const gaps = [hx - lx, lx + hx, hz - lz, lz + hz];
          const m = gaps.indexOf(Math.min(...gaps));
          nx = m === 0 ? hx + radius : m === 1 ? -hx - radius : lx;
          nz = m === 2 ? hz + radius : m === 3 ? -hz - radius : lz;
        }
        x = o.cx + nx * c - nz * s;
        z = o.cz + nx * s + nz * c;
        moved = true;
      }
      if (!moved) break;
    }
    return { x, z };
  };

  /** Move by (dx, dz), sliding along walls and the water's edge, never through them. */
  const step = (p: P, dx: number, dz: number, radius = 0.45): P => {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (radius * 0.8)));
    let cur = p;
    for (let i = 0; i < n; i++) {
      const tries: P[] = [
        { x: cur.x + dx / n, z: cur.z + dz / n },
        { x: cur.x + dx / n, z: cur.z },
        { x: cur.x, z: cur.z + dz / n }
      ];
      let next: P | null = null;
      for (const t of tries) {
        const q = pushOut(t, radius);
        if (onGround(q.x, q.z)) { next = q; break; }
      }
      if (!next) break;
      cur = next;
    }
    return cur;
  };

  /** Whether a point in the air is inside a building. */
  const solid = (x: number, y: number, z: number) => near(x, z, 1).some((o) => {
    if (y > o.height) return false;
    const c = Math.cos(o.angle), s = Math.sin(o.angle);
    const lx = (x - o.cx) * c + (z - o.cz) * s, lz = -(x - o.cx) * s + (z - o.cz) * c;
    return Math.abs(lx) < o.w / 2 && Math.abs(lz) < o.d / 2;
  });

  /** How far along the line from `from` to `to` (0…1) the camera can go before it meets a building. */
  const sightLine = (from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }) => {
    const len = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    const n = Math.max(2, Math.ceil(len / 0.6));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (solid(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, from.z + (to.z - from.z) * t)) return Math.max(0, (i - 1) / n);
    }
    return 1;
  };

  /** Whether a circle could stand here. */
  const free = (p: P, radius = 0.45) => {
    const q = pushOut(p, radius);
    return Math.hypot(q.x - p.x, q.z - p.z) < 1e-6 && onGround(p.x, p.z);
  };

  return { step, sightLine, free, obstacles };
}
export type WalkWorld = ReturnType<typeof walkWorld>;
