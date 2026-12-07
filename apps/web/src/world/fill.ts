/**
 * The rest of Basel: a street grid of perimeter blocks filling the map round the hand-placed
 * street, so the overview reads as a whole city with no empty ground. Old-town houses with red
 * gabled roofs near the river and the centre; taller, flat-roofed blocks further out. Every house
 * keeps clear of the streets, squares, river, railway, landmarks and trees. Pure data, seeded.
 */
import {
  BRIDGES, CASINO, COLLIDERS, FHMM, MAP, MARKTPLATZ, MUENSTER, PARK, RAILWAY, RHINE, STATION, TOWER, TREES, type Box
} from "./layout.js";

export type FillHouse = Readonly<{
  minX: number; maxX: number; minZ: number; maxZ: number;
  /** Eaves height. */
  h: number;
  /** "gable": red tiled roof; "flat": a flat roof. */
  roof: "gable" | "flat";
  /** Index into the wall colours. */
  tint: number;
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

/** Shortest distance from a point to the Rhine's centre line. */
export function riverDistance(x: number, z: number) {
  let best = Infinity;
  for (let i = 0; i < RHINE.path.length - 1; i++) {
    const [ax, az] = RHINE.path[i]!, [bx, bz] = RHINE.path[i + 1]!;
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - (ax + t * dx), z - (az + t * dz)));
  }
  return best;
}

const grow = (b: Rect, m: number): Rect => ({ minX: b.minX - m, maxX: b.maxX + m, minZ: b.minZ - m, maxZ: b.maxZ + m });
const all = { min: -1e4, max: 1e4 };

/** Ground that must stay open: streets, squares, the railway, and room round every landmark. */
export const OPEN: readonly Rect[] = [
  // The main street and its pavements.
  { minX: all.min, maxX: all.max, minZ: -12, maxZ: 12 },
  // Streets to the bridges and through Kleinbasel.
  ...BRIDGES.map((b) => ({ minX: b.x - 8, maxX: b.x + 8, minZ: all.min, maxZ: -9 })),
  // Kleinbasel's street along the river.
  { minX: all.min, maxX: all.max, minZ: -114, maxZ: -102 },
  // The station road, forecourt and track shed; the railway.
  { minX: 48, maxX: 60, minZ: 9, maxZ: STATION.minZ },
  { minX: STATION.minX - 6, maxX: STATION.maxX + 6, minZ: STATION.minZ - 12, maxZ: STATION.maxZ + 16 },
  { minX: all.min, maxX: all.max, minZ: RAILWAY.minZ - 4, maxZ: RAILWAY.maxZ + 4 },
  // Squares, the park, FHMM's plaza and the casino's forecourt.
  grow(MARKTPLATZ, 2),
  { minX: MUENSTER.minX - 6, maxX: MUENSTER.maxX + 4, minZ: MUENSTER.minZ - 4, maxZ: -9 },
  grow(PARK, 2),
  grow({ minX: FHMM.plaza.minX, maxX: FHMM.plaza.maxX, minZ: FHMM.plaza.minZ, maxZ: FHMM.low.maxZ }, 6),
  { minX: 110, maxX: CASINO.center[0] + CASINO.depth / 2 + 8, minZ: -20, maxZ: 20 },
  grow({ minX: TOWER.x - TOWER.w / 2, maxX: TOWER.x + TOWER.w / 2, minZ: TOWER.z - TOWER.d / 2, maxZ: TOWER.z + TOWER.d / 2 }, 6),
  // Every hand-placed building, with a lane round it.
  ...COLLIDERS.filter((b: Box) => b.maxX - b.minX > 2).map((b) => grow(b, 3)),
  // Street trees.
  ...TREES.map(([x, z]) => grow({ minX: x, maxX: x, minZ: z, maxZ: z }, 2.6))
];

const hits = (a: Rect, b: Rect) => a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;

/** Whether a house may stand on this footprint. */
export function buildable(r: Rect) {
  if (r.minX < MAP.minX + 2 || r.maxX > MAP.maxX - 2 || r.minZ < MAP.minZ + 2 || r.maxZ > MAP.maxZ - 2) return false;
  for (const [x, z] of [[r.minX, r.minZ], [r.maxX, r.minZ], [r.minX, r.maxZ], [r.maxX, r.maxZ], [(r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2]] as const) {
    if (riverDistance(x, z) < RHINE.width / 2 + 5) return false;
  }
  return !OPEN.some((o) => hits(r, o));
}

/** The old town: around the Marktplatz and the Münster, on both banks. */
const OLD_TOWN = { x: -10, z: -50, radius: 150 } as const;

/** Block grid: 28 × 24 m blocks with 8 m streets, aligned so the main street (z = 0) is a street. */
const PITCH_X = 36, PITCH_Z = 32, BLOCK_X = 28, BLOCK_Z = 24;

export function cityFill(seed = 4051): FillHouse[] {
  const random = mulberry32(seed);
  const houses: FillHouse[] = [];
  const x0 = Math.floor(MAP.minX / PITCH_X) * PITCH_X - 14;
  for (let bx = x0; bx < MAP.maxX; bx += PITCH_X) {
    for (let k = -20; k <= 20; k++) {
      // Blocks start 12 m either side of the main street's centre line.
      const minZ = k >= 0 ? 12 + k * PITCH_Z : -12 - (-k) * PITCH_Z;
      const block = { minX: bx, maxX: bx + BLOCK_X, minZ, maxZ: minZ + BLOCK_Z };
      if (block.maxZ < MAP.minZ || block.minZ > MAP.maxZ) continue;
      const cx = (block.minX + block.maxX) / 2, cz = (block.minZ + block.maxZ) / 2;
      const old = Math.hypot(cx - OLD_TOWN.x, cz - OLD_TOWN.z) < OLD_TOWN.radius + random() * 40;
      // A perimeter block: a row of narrow houses along each long side, a courtyard between.
      const depth = old ? 10 : 11;
      for (const [rz0, rz1] of [[block.minZ, block.minZ + depth], [block.maxZ - depth, block.maxZ]] as const) {
        let x = block.minX;
        while (x < block.maxX - 4) {
          const w = Math.min(block.maxX - x, old ? 6 + random() * 5 : 9 + random() * 8);
          const r = { minX: x, maxX: x + w, minZ: rz0, maxZ: rz1 };
          if (buildable(r)) {
            const h = old ? 9 + Math.floor(random() * 3) * 3 : 13 + Math.floor(random() * 5) * 3.2;
            houses.push({ ...r, h, roof: old || random() < 0.25 ? "gable" : "flat", tint: Math.floor(random() * 1000) });
          }
          x += w;
        }
      }
      // Short end houses close the courtyard's sides.
      for (const [ex0, ex1] of [[block.minX, block.minX + 8], [block.maxX - 8, block.maxX]] as const) {
        const r = { minX: ex0, maxX: ex1, minZ: block.minZ + depth, maxZ: block.maxZ - depth };
        if (r.maxZ - r.minZ > 2 && buildable(r)) {
          houses.push({ ...r, h: old ? 9 : 13 + Math.floor(random() * 3) * 3.2, roof: old ? "gable" : "flat", tint: Math.floor(random() * 1000) });
        }
      }
    }
  }
  return houses;
}
