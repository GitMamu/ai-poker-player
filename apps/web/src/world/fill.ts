/**
 * The rest of Basel, generated: every house the hand-placed plan leaves out, so the overview reads
 * as a whole city with no empty ground. Pure data, seeded.
 *
 * - Along both banks of the Rhine, behind the promenade, a row of tall, narrow, colourful
 *   riverfront houses with steep tiled roofs, following the curve of the river and facing it.
 * - Then houses line every street of the network in streets.ts (the rings, the Vorstädte, the
 *   winding old-town lanes, Kleinbasel, the curving streets of the newer quarters), each facing
 *   its street, so the blocks take the streets' shapes as they do in a real old city. A second,
 *   lower row stands behind the first where there is room, round a courtyard.
 * - Old-town houses (tiled gables, plaster colours) in the old towns and along the Vorstädte;
 *   taller flat-roofed blocks in the newer quarters. Every house keeps clear of the streets,
 *   squares, river, promenade, railway, landmarks, trees, and every other house.
 */
import { basel, zoneAt, type Street } from "./streets.js";
import {
  BRIDGES, CASINO, COLLIDERS, FHMM, MAP, MARKTPLATZ, MUENSTER, PARK, PROMENADE, RAILWAY, RHINE, ROCHE, STATION, TREES, riverBank, type Box
} from "./layout.js";

export type FillHouse = Readonly<{
  /** Centre, size along its own axes, and turn about y (radians): local x is the street front. */
  cx: number; cz: number; w: number; d: number; angle: number;
  /** Bounding box in plan, for quick tests. */
  minX: number; maxX: number; minZ: number; maxZ: number;
  /** Eaves height. */
  h: number;
  roof: "gable" | "flat";
  /** Index into the wall colours. */
  tint: number;
  /** Faces the river: a riverfront house. */
  riverfront: boolean;
}>;

type Rect = Readonly<{ minX: number; maxX: number; minZ: number; maxZ: number }>;

function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export { riverDistance } from "./streets.js";
import { riverDistance } from "./streets.js";

const grow = (b: Rect, m: number): Rect => ({ minX: b.minX - m, maxX: b.maxX + m, minZ: b.minZ - m, maxZ: b.maxZ + m });
const all = { min: -1e4, max: 1e4 };

/** Ground that must stay open: streets, squares, the railway, and room round every landmark. */
export const OPEN: readonly Rect[] = [
  { minX: all.min, maxX: all.max, minZ: -12, maxZ: 12 },
  ...BRIDGES.map((b) => ({ minX: b.x - 8, maxX: b.x + 8, minZ: all.min, maxZ: -9 })),
  { minX: all.min, maxX: all.max, minZ: -114, maxZ: -102 },
  { minX: 54, maxX: 66, minZ: 9, maxZ: STATION.minZ },
  { minX: STATION.minX - 6, maxX: STATION.maxX + 6, minZ: STATION.minZ - 12, maxZ: STATION.maxZ + 16 },
  { minX: all.min, maxX: all.max, minZ: RAILWAY.minZ - 4, maxZ: RAILWAY.maxZ + 4 },
  grow(MARKTPLATZ, 2),
  { minX: MUENSTER.minX - 6, maxX: MUENSTER.maxX + 4, minZ: MUENSTER.minZ - 4, maxZ: -9 },
  grow(PARK, 2),
  grow({ minX: FHMM.plaza.minX, maxX: FHMM.plaza.maxX, minZ: FHMM.plaza.minZ, maxZ: FHMM.low.maxZ }, 6),
  { minX: 110, maxX: CASINO.center[0] + CASINO.depth / 2 + 8, minZ: -20, maxZ: 20 },
  grow(ROCHE.area, 4),
  ...COLLIDERS.filter((b: Box) => b.maxX - b.minX > 2).map((b) => grow(b, 3)),
  ...TREES.map(([x, z]) => grow({ minX: x, maxX: x, minZ: z, maxZ: z }, 2.6))
];

/** Houses stand back from the river by the quay, the promenade, and a little more. */
const RIVER_CLEAR = RHINE.width / 2 + PROMENADE + 1;

/** The four corners of an oriented rectangle. */
export function corners(h: Pick<FillHouse, "cx" | "cz" | "w" | "d" | "angle">): [number, number][] {
  const c = Math.cos(h.angle), s = Math.sin(h.angle);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => {
    const lx = (u! * h.w) / 2, lz = (v! * h.d) / 2;
    return [h.cx + lx * c - lz * s, h.cz + lx * s + lz * c];
  });
}

/** Whether two oriented rectangles overlap (separating axis test), with a small tolerance. */
export function overlaps(a: Pick<FillHouse, "cx" | "cz" | "w" | "d" | "angle">, b: Pick<FillHouse, "cx" | "cz" | "w" | "d" | "angle">) {
  const ca = corners(a), cb = corners(b);
  for (const angle of [a.angle, a.angle + Math.PI / 2, b.angle, b.angle + Math.PI / 2]) {
    const ax = Math.cos(angle), az = Math.sin(angle);
    const project = (cs: [number, number][]) => cs.map(([x, z]) => x * ax + z * az);
    const pa = project(ca), pb = project(cb);
    if (Math.max(...pa) <= Math.min(...pb) + 0.05 || Math.max(...pb) <= Math.min(...pa) + 0.05) return false;
  }
  return true;
}

const hits = (a: Rect, b: Rect) => a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;

/** Whether segment a-b passes within `half` of an oriented rectangle (tested in the house's frame). */
export function segmentNear(h: Pick<FillHouse, "cx" | "cz" | "w" | "d" | "angle">, a: readonly [number, number], b: readonly [number, number], half: number) {
  const c = Math.cos(h.angle), s = Math.sin(h.angle);
  const local = ([x, z]: readonly [number, number]) => [(x - h.cx) * c + (z - h.cz) * s, -(x - h.cx) * s + (z - h.cz) * c] as const;
  const [ax, az] = local(a), [bx, bz] = local(b);
  const ex = h.w / 2 + half, ez = h.d / 2 + half;
  // Slab test of the segment against the grown box.
  let t0 = 0, t1 = 1;
  for (const [p, d, e] of [[ax, bx - ax, ex], [az, bz - az, ez]] as const) {
    if (Math.abs(d) < 1e-9) { if (p < -e || p > e) return false; continue; }
    let ta = (-e - p) / d, tb = (e - p) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return false;
  }
  return true;
}

export function cityFill(seed = 4051): FillHouse[] {
  const random = mulberry32(seed);
  const houses: FillHouse[] = [];
  // A coarse spatial hash, so each new house is only checked against its neighbours.
  const CELL = 40;
  const grid = new Map<string, FillHouse[]>();
  const cellsOf = (r: Rect) => {
    const keys: string[] = [];
    for (let i = Math.floor(r.minX / CELL); i <= Math.floor(r.maxX / CELL); i++) for (let j = Math.floor(r.minZ / CELL); j <= Math.floor(r.maxZ / CELL); j++) keys.push(`${i},${j}`);
    return keys;
  };

  let streetCheck: ((shape: Pick<FillHouse, "cx" | "cz" | "w" | "d" | "angle">, box: Rect) => boolean) | null = null;
  const tryPlace = (cx: number, cz: number, w: number, d: number, angle: number, rest: Pick<FillHouse, "h" | "roof" | "tint" | "riverfront">) => {
    const shape = { cx, cz, w, d, angle };
    const cs = corners(shape);
    const xs = cs.map((c) => c[0]), zs = cs.map((c) => c[1]);
    const box = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
    if (box.minX < MAP.minX + 2 || box.maxX > MAP.maxX - 2 || box.minZ < MAP.minZ + 2 || box.maxZ > MAP.maxZ - 2) return false;
    for (const [x, z] of [...cs, [cx, cz]]) if (riverDistance(x!, z!) < RIVER_CLEAR) return false;
    if (OPEN.some((o) => hits(box, o))) return false;
    if (streetCheck && !streetCheck(shape, box)) return false;
    const keys = cellsOf(box);
    for (const k of keys) for (const other of grid.get(k) ?? []) if (hits(box, other) && overlaps(shape, other)) return false;
    const house: FillHouse = { ...shape, ...box, ...rest };
    houses.push(house);
    for (const k of keys) (grid.get(k) ?? grid.set(k, []).get(k)!).push(house);
    return true;
  };

  // 2. Houses along every street, facing it; then a second row behind where there is room.
  const streets = basel();
  const segments: { a: readonly [number, number]; b: readonly [number, number]; half: number }[] = [];
  const segGrid = new Map<string, number[]>();
  for (const st of streets) for (let i = 0; i < st.points.length - 1; i++) {
    const a = st.points[i]!, b = st.points[i + 1]!;
    const idx = segments.push({ a, b, half: st.half }) - 1;
    const r = { minX: Math.min(a[0], b[0]) - st.half, maxX: Math.max(a[0], b[0]) + st.half, minZ: Math.min(a[1], b[1]) - st.half, maxZ: Math.max(a[1], b[1]) + st.half };
    for (const k of cellsOf(r)) (segGrid.get(k) ?? segGrid.set(k, []).get(k)!).push(idx);
  }
  const clearOfStreets = (shape: Pick<FillHouse, "cx" | "cz" | "w" | "d" | "angle">, box: Rect) => {
    const seen = new Set<number>();
    for (const k of cellsOf(box)) for (const idx of segGrid.get(k) ?? []) {
      if (seen.has(idx)) continue;
      seen.add(idx);
      const sg = segments[idx]!;
      if (segmentNear(shape, sg.a, sg.b, sg.half + 0.6)) return false;
    }
    return true;
  };
  streetCheck = clearOfStreets;

  // 1. The riverfront rows: narrow, tall, colourful houses along both banks, facing the water.
  for (const side of [1, -1] as const) {
    const inner = riverBank(side, PROMENADE + 1.2);
    for (let i = 0; i < inner.length - 1; i++) {
      const [ax, az] = inner[i]!, [bx, bz] = inner[i + 1]!;
      const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
      // Inland is to the side's side of the flow direction.
      const nx = side * uz, nz = side * -ux;
      const angle = Math.atan2(uz, ux);
      let t = 2;
      while (t < len - 2) {
        const w = 6 + random() * 4.5, d = 11 + random() * 2;
        const along = t + w / 2;
        const cx = ax + ux * along + nx * (d / 2), cz = az + uz * along + nz * (d / 2);
        tryPlace(cx, cz, w, d, angle, { h: 13 + Math.floor(random() * 3) * 2.8, roof: "gable", tint: Math.floor(random() * 1000), riverfront: true });
        t += w;
      }
    }
  }


  const style = (st: Street, x: number, z: number) => {
    const zone = zoneAt(x, z);
    const old = st.old || zone === "altstadt" || zone === "kleinOld";
    return { old, zone };
  };
  for (const pass of [0, 1] as const) for (const st of streets) {
    for (const side of [1, -1] as const) {
      for (let i = 0; i < st.points.length - 1; i++) {
        const [ax, az] = st.points[i]!, [bx, bz] = st.points[i + 1]!;
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 1) continue;
        const ux = (bx - ax) / len, uz = (bz - az) / len, nx = -uz * side, nz = ux * side;
        const angle = Math.atan2(uz, ux);
        let t = random() * 2;
        while (t < len) {
          const { old } = style(st, ax, az);
          const w = st.kind === "lane" ? 5 + random() * 4 : old ? 6 + random() * 5 : 10 + random() * 8;
          const d = pass === 0 ? (old ? 9 + random() * 2 : 11 + random() * 3) : 8 + random() * 2;
          const set = st.half + 1.4 + (pass === 0 ? 0 : 14 + random() * 2);
          const along = t + w / 2;
          const cx = ax + ux * along + nx * (set + d / 2), cz = az + uz * along + nz * (set + d / 2);
          const h = old ? 9 + Math.floor(random() * 3) * 3 : 13 + Math.floor(random() * 5) * 3.2;
          tryPlace(cx, cz, w, d, angle, { h: pass === 0 ? h : Math.max(8, h - 4), roof: old || random() < 0.2 ? "gable" : "flat", tint: Math.floor(random() * 1000), riverfront: false });
          t += w + (random() < 0.12 ? 2 + random() * 3 : 0);
        }
      }
    }
  }
  return houses;
}

/** For tests: the margin every house keeps from the river's centre line. */
export const FILL_RIVER_CLEAR = RIVER_CLEAR;
