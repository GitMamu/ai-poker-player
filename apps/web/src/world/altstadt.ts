/**
 * Basel's Old Town (Altstadt), south-west of the Marktplatz where Spalenberg and Heuberg climb from
 * the centre and Spalenvorstadt runs out west to the Spalentor, Nadelberg coming down past the
 * Peterskirche: narrow winding cobbled lanes, tall old houses crowding both sides of them, small
 * squares with cafés, and fountains. Pure data, built once from a seed; tested like the rest.
 *
 * Every house is an oriented rectangle, like the city fill's: (cx, cz) centre, w along the lane,
 * d across it, angle as in fill.ts (local x runs along (cos, sin)).
 */
import { ALTSTADT, BARFI, COLLIDERS, PETERSPLATZ, roadPath, type Box } from "./layout.js";
import { corners, overlaps, type FillHouse } from "./fill.js";

export { ALTSTADT };

export type Lane = Readonly<{ name: string; points: readonly (readonly [number, number])[]; half: number }>;
export type Square = Readonly<{ name: string; x: number; z: number; r: number; fountain: "spire" | "basilisk" }>;

export const SQUARES: readonly Square[] = [
  { name: "Andreasplatz", x: -38, z: 37, r: 6, fountain: "basilisk" },
  { name: "Gemsberg", x: -62, z: 62, r: 7.5, fountain: "spire" },
  { name: "Holbeinbrunnen", x: -124, z: 64, r: 6.5, fountain: "spire" },
  { name: "Lohnhof", x: -80, z: 88, r: 6, fountain: "basilisk" }
];

/** Lanes up from the main street through the squares, and back down to the park. */
export const LANES: readonly Lane[] = [
  { name: "Spalenberg", half: 2.4, points: [[-29, 10], [-31, 22], [-38, 37], [-46, 47], [-55, 55], [-62, 62]] },
  { name: "Heuberg", half: 2.2, points: [[-62, 62], [-50, 66], [-36, 66], [-25, 58], [-20, 46], [-19, 34], [-15, 24]] },
  { name: "Spalenvorstadt", half: 3, points: [[-73, 60.5], [-80, 60], [-100, 58], [-124, 57], [-142, 56], [-152, 55.5], [-166, 55]] },
  { name: "Nadelberg", half: 2.4, points: [[-84, 10], [-86, 24], [-90, 38], [-98, 50], [-106, 57]] },
  { name: "Leonhardsberg", half: 2.4, points: [[-60.5, 72], [-60, 75], [-66, 82], [-58, 90], [-42, 94]] },
  { name: "Kohlenberg", half: 2.6, points: [[-104, 58], [-102, 70], [-96, 82], [-90, 95]] }
];

/** Open ground inside the old town that no house may take. */
export const ALTSTADT_OPEN: readonly { minX: number; maxX: number; minZ: number; maxZ: number }[] = [
  { minX: PETERSPLATZ.minX - 1, maxX: PETERSPLATZ.maxX + 1, minZ: PETERSPLATZ.minZ - 1, maxZ: PETERSPLATZ.maxZ + 1 },
  { minX: BARFI.plaza.minX - 2, maxX: BARFI.plaza.maxX, minZ: BARFI.plaza.minZ - 2, maxZ: BARFI.plaza.maxZ + 10 }
];

export const lanePath = (lane: Lane) => roadPath(lane.points, 1);

/** The plaster colours of Basel's old houses, and their roof tiles. */
export const PLASTER = ["#e8c77a", "#d98f6e", "#c9d6b0", "#efe2c8", "#b8cbe0", "#d8a5a0", "#c4563f", "#a7b89a", "#f0d9a0", "#e3b9a3"] as const;
export const TILES = ["#8f3b2e", "#9c4a32", "#7e3a30", "#a4573c"] as const;

export type OldHouse = FillHouse & Readonly<{
  /** Which way (±1 along local z) the house faces its lane; 0 for a house in a back courtyard. */
  front: 1 | -1 | 0;
  plaster: string;
  tile: string;
  /** A café or shop on the ground floor. */
  cafe: boolean;
}>;

function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lanePoints = LANES.flatMap((l) => lanePath(l).map((p) => ({ x: p[0], z: p[1], half: l.half })));
const solid = COLLIDERS.filter((b: Box) => b.maxX - b.minX > 1.5 || b.height > 2);

/** Whether an oriented rectangle stays off every lane, square and building, inside the quarter. */
export function clearSpot(h: Pick<FillHouse, "cx" | "cz" | "w" | "d" | "angle">, margin = 0.4) {
  const cs = corners(h);
  for (const [x, z] of cs) if (x < ALTSTADT.minX || x > ALTSTADT.maxX || z < ALTSTADT.minZ || z > ALTSTADT.maxZ) return false;
  const c = Math.cos(h.angle), s = Math.sin(h.angle);
  const inside = (x: number, z: number, grow: number) => {
    const lx = (x - h.cx) * c + (z - h.cz) * s, lz = -(x - h.cx) * s + (z - h.cz) * c;
    return Math.abs(lx) < h.w / 2 + grow && Math.abs(lz) < h.d / 2 + grow;
  };
  for (const p of lanePoints) if (Math.abs(p.x - h.cx) < 20 && Math.abs(p.z - h.cz) < 20 && inside(p.x, p.z, p.half + margin)) return false;
  for (const q of SQUARES) {
    // Nearest point of the rectangle to the square's centre.
    const lx = (q.x - h.cx) * c + (q.z - h.cz) * s, lz = -(q.x - h.cx) * s + (q.z - h.cz) * c;
    const dx = Math.max(Math.abs(lx) - h.w / 2, 0), dz = Math.max(Math.abs(lz) - h.d / 2, 0);
    if (Math.hypot(dx, dz) < q.r + margin) return false;
  }
  const xs = cs.map((p) => p[0]), zs = cs.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  for (const b of ALTSTADT_OPEN) if (minX < b.maxX && b.minX < maxX && minZ < b.maxZ && b.minZ < maxZ) return false;
  for (const b of solid) if (minX < b.maxX + 0.5 && b.minX - 0.5 < maxX && minZ < b.maxZ + 0.5 && b.minZ - 0.5 < maxZ) return false;
  return true;
}

let cache: OldHouse[] | null = null;

/** The Old Town's houses: first a continuous row along each side of every lane, then the courtyards behind. */
export function altstadt(seed = 1501): OldHouse[] {
  if (cache && seed === 1501) return cache;
  const rand = mulberry32(seed);
  const houses: OldHouse[] = [];
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)]!;
  const tryPlace = (cx: number, cz: number, w: number, d: number, angle: number, front: OldHouse["front"], h: number, cafe: boolean) => {
    const shape = { cx, cz, w, d, angle };
    if (!clearSpot(shape)) return false;
    for (const o of houses) if (Math.abs(o.cx - cx) < 16 && Math.abs(o.cz - cz) < 16 && overlaps(shape, o)) return false;
    const cs = corners(shape), xs = cs.map((p) => p[0]), zs = cs.map((p) => p[1]);
    houses.push({
      ...shape, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs),
      h, roof: "gable", tint: 0, riverfront: false, front, plaster: pick(PLASTER), tile: pick(TILES), cafe
    });
    return true;
  };

  // 1. Along the lanes: narrow houses shoulder to shoulder, eaves to the lane, a few cafés near the squares.
  for (const lane of LANES) {
    const path = lanePath(lane);
    for (const side of [1, -1] as const) {
      let i = 0;
      while (i < path.length - 2) {
        const w = 5.5 + rand() * 3.5, d = 8 + rand() * 2.5;
        const j = Math.min(path.length - 1, i + Math.max(2, Math.round(w)));
        const [ax, az] = path[i]!, [bx, bz] = path[j]!;
        const len = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / len, uz = (bz - az) / len;
        // The lane's left normal (−uz, ux); the house sits `side` of it.
        const nx = -uz * side, nz = ux * side, off = lane.half + 1.1 + d / 2;
        const mx = (ax + bx) / 2 + nx * off, mz = (az + bz) / 2 + nz * off;
        const angle = Math.atan2(uz, ux);
        // Local +z of the house is (−sin, cos) = (−uz, ux): it faces the lane when that points back across.
        const front = (side > 0 ? -1 : 1) as 1 | -1;
        const nearSquare = SQUARES.some((q) => Math.hypot(q.x - mx, q.z - mz) < q.r + 9);
        const h = 10 + rand() * 6, cafe = nearSquare && rand() < 0.7;
        // On a bend the lane bulges towards the inside: try a smaller house before moving on.
        const placed = tryPlace(mx, mz, Math.min(w, len + 0.2), d, angle, front, h, cafe)
          || tryPlace(mx + nx * 0.8, mz + nz * 0.8, Math.min(w, len + 0.2) * 0.75, d * 0.8, angle, front, h, cafe);
        i = placed ? j : i + 1;
      }
    }
  }
  // 2. Round each square: houses facing in, so the square feels enclosed.
  for (const q of SQUARES) {
    for (let a = 0; a < Math.PI * 2; a += 0.05) {
      const w = 6 + rand() * 2.5, d = 8 + rand() * 2, rr = q.r + 1 + d / 2;
      const cx = q.x + Math.cos(a) * rr, cz = q.z + Math.sin(a) * rr;
      // Local x along the rim (tangent), local −z towards the centre.
      if (tryPlace(cx, cz, w, d, a + Math.PI / 2, -1, 11 + rand() * 5, rand() < 0.5)) a += (w / rr) * 0.9;
    }
  }
  // 3. The courtyards behind: smaller houses set at the angle of the nearest lane.
  for (let x = ALTSTADT.minX + 4; x < ALTSTADT.maxX - 3; x += 3.5) for (let z = ALTSTADT.minZ + 4; z < ALTSTADT.maxZ - 3; z += 3.5) {
    let best = Infinity, angle = 0;
    for (const lane of LANES) {
      const p = lane.points;
      for (let k = 0; k < p.length - 1; k++) {
        const dd = Math.hypot((p[k]![0] + p[k + 1]![0]) / 2 - x, (p[k]![1] + p[k + 1]![1]) / 2 - z);
        if (dd < best) { best = dd; angle = Math.atan2(p[k + 1]![1] - p[k]![1], p[k + 1]![0] - p[k]![0]); }
      }
    }
    const px = x + rand() * 1.5, pz = z + rand() * 1.5, w = 5.5 + rand() * 3, d = 6 + rand() * 3, h = 8 + rand() * 5;
    // Where a full house will not fit, a smaller one squeezed in, as in a real old town.
    void (tryPlace(px, pz, w, d, angle, 0, h, false) || tryPlace(px, pz, w * 0.7, d * 0.75, angle, 0, h - 1.5, false));
  }
  if (seed === 1501) cache = houses;
  return houses;
}

/** Café tables round the squares: [x, z] each, kept off the lanes' middle and the fountains. */
export function cafeTables(): [number, number][] {
  const out: [number, number][] = [];
  for (const q of SQUARES) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.3, r = q.r - 1.4;
      const x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r;
      if (lanePoints.some((p) => Math.hypot(p.x - x, p.z - z) < p.half + 0.9)) continue;
      out.push([x, z]);
    }
  }
  return out;
}
