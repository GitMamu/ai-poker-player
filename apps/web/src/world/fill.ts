/**
 * The rest of Basel, generated: every house the hand-placed plan leaves out, so the overview reads
 * as a whole city with no empty ground. Pure data, seeded.
 *
 * - Along both banks of the Rhine, behind the promenade, a row of tall, narrow, colourful
 *   riverfront houses with steep tiled roofs, following the curve of the river and facing it.
 * - Behind them, each quarter has its own street grid, turned to its own angle and with its own
 *   block size, so streets run in different directions as they do in Basel: the old town, St.
 *   Johann, Kleinbasel, Gundeli beyond the railway, the east.
 * - Old-town houses (tiled gables, plaster colours) near the centre, taller flat-roofed blocks
 *   further out. Every house keeps clear of the streets, squares, river, promenade, railway,
 *   landmarks and trees, and of every other house.
 */
import {
  ALTSTADT, SPORTS, ST_ALBAN, BIRSKOEPFLI, KLYBECK_CAMPUS, DREIROSEN, AVENUES, avenueRect, perimeterBlock, type RowHouse, POCKET_PARKS, BADISCHER, DREISPITZ, INDUSTRY, JOHANNITER, UNI, MUENSTERPLATZ, PFALZ, ST_JOHANN, BRIDGES, GUNDELI, GUNDELI_BLOCKS, GUNDELI_STREETS, RAIL_NS, SBB_YARD, ZOO_BOUNDS, zooFrame, onZolliPlaza, KLYBECK, STUECKI, NOVARTIS, KLYBECK_QUARTER, WIESE, wieseDistance, BARFI, CENTRALBAHNPLATZ, SBB_LADDERS, STEINENBERG, CASINO, COLLIDERS, FHMM, KASERNE, MAP, MESSE, ROADS, ROUNDABOUT, ROUNDABOUTS, STADIUM, roadPath, MARKTPLATZ, MUENSTER, PARK, PROMENADE, RAILWAY, RHINE, ROCHE, STATION, TREES, riverBank, type Box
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
  SPORTS.area,
  { minX: SPORTS.area.minX, maxX: SPORTS.area.maxX, minZ: -106, maxZ: -86 },
  ST_ALBAN.area,
  { minX: BIRSKOEPFLI.minX - 4, maxX: BIRSKOEPFLI.maxX + 2, minZ: -90, maxZ: 6 },
  { minX: BIRSKOEPFLI.birs.minX - 3, maxX: BIRSKOEPFLI.birs.maxX + 3, minZ: -90, maxZ: BIRSKOEPFLI.birs.maxZ },
  KLYBECK_CAMPUS.area,
  { minX: all.min, maxX: all.max, minZ: -12, maxZ: 12 },
  ...BRIDGES.map((b) => ({ minX: b.x - 8, maxX: b.x + 8, minZ: all.min, maxZ: -9 })),
  { minX: all.min, maxX: all.max, minZ: -114, maxZ: -102 },
  { minX: 54, maxX: 66, minZ: 9, maxZ: STATION.minZ },
  { minX: STATION.minX - 6, maxX: STATION.maxX + 6, minZ: STATION.minZ - 12, maxZ: STATION.maxZ + 16 },
  { minX: all.min, maxX: all.max, minZ: RAILWAY.minZ - 4, maxZ: RAILWAY.maxZ + 4 },
  grow(MARKTPLATZ, 2),
  grow(MUENSTERPLATZ, 2), grow(PFALZ, 2),
  ST_JOHANN.area,
  ...Object.values(INDUSTRY).map((r) => grow(r, 2)),
  grow(UNI.area, 2),
  { minX: DREIROSEN.minX - 4, maxX: DREIROSEN.approachX, minZ: DREIROSEN.z - DREIROSEN.halfWidth - 3, maxZ: DREIROSEN.z + DREIROSEN.halfWidth + 3 },
  ...AVENUES.map((a) => grow(avenueRect(a), 1)),
  ...POCKET_PARKS.map((r) => grow(r, 1.5)),
  { minX: JOHANNITER.minX - 30, maxX: JOHANNITER.approachX + 2, minZ: JOHANNITER.z - JOHANNITER.halfWidth - 3, maxZ: JOHANNITER.z + JOHANNITER.halfWidth + 3 },
  { minX: DREISPITZ.link.minX, maxX: DREISPITZ.link.maxX, minZ: 318, maxZ: 336 },
  { minX: DREISPITZ.link.minX, maxX: DREISPITZ.link.maxX, minZ: DREISPITZ.link.z - 8, maxZ: DREISPITZ.link.z + 6 },
  grow(DREISPITZ.verge, 1),
  { minX: MUENSTER.minX - 6, maxX: MUENSTER.maxX + 4, minZ: MUENSTER.minZ - 4, maxZ: -9 },
  grow(PARK, 2),
  grow({ minX: FHMM.plaza.minX, maxX: FHMM.plaza.maxX, minZ: FHMM.plaza.minZ, maxZ: FHMM.low.maxZ }, 6),
  grow(CASINO.forecourt, 3),
  { minX: CASINO.road.x - CASINO.road.halfWidth - 2, maxX: CASINO.road.x + CASINO.road.halfWidth + 2, minZ: MAP.minZ, maxZ: -186 },
  // The casino's avenue on to Voltastrasse.
  { minX: ST_JOHANN.avenue.x - 6, maxX: ST_JOHANN.avenue.x + 6, minZ: ST_JOHANN.area.maxZ - 2, maxZ: -388 },
  grow(DREISPITZ.area, 2),
  grow(ROCHE.area, 4),
  grow(MESSE.plaza, 4),
  grow(KASERNE, 2),
  // Gundeli's streets and its courtyards; the zoo.
  ...GUNDELI_STREETS,
  ...GUNDELI_BLOCKS.map((b) => grow(b, -GUNDELI.depth - 0.3)),
  grow(SBB_YARD, 3),
  // Barfüsserplatz and its church, Steinenberg, and the station street.
  grow(BARFI.plaza, 1), grow(BARFI.church, 2),
  { minX: STEINENBERG.minX, maxX: STEINENBERG.maxX, minZ: STEINENBERG.z - STEINENBERG.halfWidth - STEINENBERG.pavement - 1, maxZ: STEINENBERG.z + STEINENBERG.halfWidth + STEINENBERG.pavement + 1 },
  grow(CENTRALBAHNPLATZ, 1),
  // Klybeck: the harbour and its quays, Klybeckquai; Stücki Park and its square; the Technologiepark.
  { minX: -100, maxX: KLYBECK.eastQuay.maxX, minZ: MAP.minZ - 10, maxZ: KLYBECK.quay.maxZ + 2 },
  { minX: KLYBECK.khaus.minX - 19, maxX: KLYBECK.eastQuay.maxX, minZ: KLYBECK.quay.maxZ, maxZ: -302 },
  { minX: KLYBECK.khaus.minX - 19, maxX: KLYBECK.eastQuay.maxX, minZ: -302, maxZ: -291 },
  // The Novartis Campus.
  grow(NOVARTIS.area, 3),
  // Claraplatz: the department stores and the pavement before them.
  { minX: -54, maxX: 14, minZ: -164, maxZ: -112 }, { minX: -58, maxX: -27, minZ: -102, maxZ: -84 },
  grow(KLYBECK.basin2, 2), grow(KLYBECK.suedquai, 2), grow(STUECKI.campus, 2), grow(KLYBECK_QUARTER.area, 1),
  // The SBB's switch ladders, and the junction where the north–south line joins the main line.
  { minX: SBB_LADDERS.west.x - 4, maxX: SBB_YARD.minX, minZ: RAILWAY.minZ, maxZ: SBB_YARD.maxZ + 3 },
  { minX: SBB_YARD.maxX, maxX: SBB_LADDERS.east.x + 4, minZ: RAILWAY.minZ, maxZ: SBB_YARD.maxZ + 3 },
  { minX: RAIL_NS.junction.x - 4, maxX: RAIL_NS.maxX + 3, minZ: RAIL_NS.junction.z - 4, maxZ: RAILWAY.maxZ },
  { minX: SBB_YARD.passerelle.x - 8, maxX: SBB_YARD.passerelle.x + 8, minZ: SBB_YARD.minZ, maxZ: SBB_YARD.passerelle.maxZ + 4 },
  // The Badischer Bahnhof, its forecourt and tracks, and tram 15's last stretch to it.
  { minX: BADISCHER.forecourt.minX - 2, maxX: RAIL_NS.maxX + 3, minZ: BADISCHER.forecourt.minZ - 8, maxZ: BADISCHER.forecourt.maxZ + 8 },
  { minX: RAIL_NS.minX - 2, maxX: RAIL_NS.maxX + 3, minZ: RAIL_NS.minZ, maxZ: RAIL_NS.maxZ },
  { minX: BADISCHER.street.x - BADISCHER.street.halfWidth - BADISCHER.street.pavement - 1, maxX: BADISCHER.street.x + BADISCHER.street.halfWidth + BADISCHER.street.pavement + 1, minZ: BADISCHER.street.minZ, maxZ: BADISCHER.street.maxZ },
  { minX: 54, maxX: BADISCHER.forecourt.minX, minZ: -353, maxZ: -341 },
  ALTSTADT,
  grow(STADIUM, 10),
  ...COLLIDERS.filter((b: Box) => b.maxX - b.minX > 2).map((b) => grow(b, 3)),
  ...TREES.map(([x, z]) => grow({ minX: x, maxX: x, minZ: z, maxZ: z }, 2.6))
];

/**
 * West Grossbasel, St. Johann to the Spalen quarter, laid out as closed blocks of houses round
 * green courtyards, on a grid that lines up with the Spalenring and the St. Johanns-Ring, rather
 * than loose houses: every block that fits clear of the plan, the river and the open ground.
 */
const WEST_COLUMNS: [number, number][] = [[-446, -420], [-414, -380], [-372, -340], [-320, -288], [-280, -248], [-240, -208], [-200, -168], [-160, -128]];
const WEST_ROWS: [number, number][] = [[-402, -376], [-368, -342], [-334, -308], [-300, -274], [-266, -240], [-232, -206], [-177, -151], [-143, -117], [-100, -74], [-66, -40]];
const westFree = (b: Rect) => !OPEN.some((o) => b.minX - 2 < o.maxX && o.minX < b.maxX + 2 && b.minZ - 2 < o.maxZ && o.minZ < b.maxZ + 2)
  && [[b.minX, b.minZ], [b.maxX, b.minZ], [b.minX, b.maxZ], [b.maxX, b.maxZ]].every(([x, z]) => riverDistance(x!, z!) > RHINE.width / 2 + PROMENADE + 18);
/** Every grid cell that's free takes a full block; one that isn't tries its halves, then its quarters. */
function gridBlocks(columns: [number, number][], rows: [number, number][]): (Rect & { depth: number })[] {
  return columns.flatMap(([minX, maxX]) => rows.flatMap(([minZ, maxZ]) => {
    const full = { minX, maxX, minZ, maxZ };
    if (westFree(full)) return [{ ...full, depth: 10 }];
    const mx = (minX + maxX) / 2, mz = (minZ + maxZ) / 2;
    const halves = [{ minX, maxX: mx - 2, minZ, maxZ }, { minX: mx + 2, maxX, minZ, maxZ }].filter(westFree);
    if (halves.length) return halves.map((h) => ({ ...h, depth: 6.5 }));
    return [{ minX, maxX: mx - 2, minZ, maxZ: mz - 2 }, { minX: mx + 2, maxX, minZ, maxZ: mz - 2 }, { minX, maxX: mx - 2, minZ: mz + 2, maxZ }, { minX: mx + 2, maxX, minZ: mz + 2, maxZ }]
      .filter(westFree).map((q) => ({ ...q, depth: 5.5 }));
  }));
}
/** Spans of `block` metres with `street`-wide gaps, from `from` until `to`. */
const spans = (from: number, to: number, block: number, street: number): [number, number][] => {
  const out: [number, number][] = [];
  for (let a = from; a + block <= to; a += block + street) out.push([a, a + block]);
  return out;
};
/**
 * The same closed blocks in the other big housing quarters: Kleinbasel's north and east round the
 * Erlenmatt and Horburg, and the St. Alban quarter in the east of Grossbasel.
 */
export const WEST_BLOCKS: readonly (Rect & { depth: number })[] = [
  ...gridBlocks(WEST_COLUMNS, WEST_ROWS),
  ...gridBlocks(spans(100, MAP.maxX - 4, 30, 8), [...spans(-604, -527, 26, 8), ...spans(-511, -289, 26, 8), ...spans(-271, -146, 26, 8)]),
  // Between the main street and the railway, west of the old town.
  ...gridBlocks(WEST_COLUMNS, spans(18, 178, 26, 8)),
  ...gridBlocks(spans(140, MAP.maxX - 4, 30, 8), [[-46, -20], ...spans(18, 114, 26, 8), ...spans(131, 178, 24, 8)])
];
const ALL_BLOCK_HOUSES: readonly RowHouse[] = WEST_BLOCKS.flatMap((b, i) => perimeterBlock(b, b.depth, 2 + i * 3));
/** East Kleinbasel's blocks get gaps in their rings: some of the houses there are gardens. */
const thinBlock = (h: RowHouse, i: number) => (h.minX + h.maxX) / 2 > 290 && (h.minZ + h.maxZ) / 2 < -118 && (i * 5) % 7 < 2;
export const WEST_BLOCK_HOUSES: readonly RowHouse[] = ALL_BLOCK_HOUSES.filter((h, i) => !thinBlock(h, i));
export const WEST_BLOCK_GARDENS: readonly RowHouse[] = ALL_BLOCK_HOUSES.filter(thinBlock);

/** How far from a point an axis-aligned box is (0 inside). */
const boxDistance = (b: Rect, x: number, z: number) => Math.hypot(Math.max(b.minX - x, 0, x - b.maxX), Math.max(b.minZ - z, 0, z - b.maxZ));
/** Houses keep clear of the curving roads and their pavements. */
const ROAD_CLEAR = 4 + 2.2 + 1.2;
const roadSamples: [number, number][] = ROADS.flatMap((r) => roadPath(r.points, 1.5));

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

/** Where the quarters lie, each with its own grid: angle, block size, and old town or not. */
type Quarter = { name: string; angle: number; pitch: [number, number]; block: [number, number]; old: number; origin: [number, number] };
const QUARTERS: Record<string, Quarter> = {
  altstadt: { name: "Altstadt", angle: 0, pitch: [34, 30], block: [26, 22], old: 1, origin: [-14, 12] },
  stJohann: { name: "St. Johann", angle: 0.38, pitch: [40, 34], block: [31, 26], old: 0.25, origin: [0, 0] },
  iselin: { name: "Iselin", angle: -0.22, pitch: [38, 32], block: [29, 24], old: 0.3, origin: [0, 0] },
  kleinbasel: { name: "Kleinbasel", angle: -0.3, pitch: [32, 28], block: [24, 20], old: 0.7, origin: [0, 0] },
  wettstein: { name: "Wettstein", angle: 0.2, pitch: [36, 30], block: [28, 22], old: 0.4, origin: [0, 0] },
  gundeli: { name: "Gundeli", angle: 0.12, pitch: [42, 30], block: [34, 22], old: 0.15, origin: [0, 0] },
  east: { name: "Breite", angle: -0.1, pitch: [40, 34], block: [31, 26], old: 0.1, origin: [0, 0] }
};

/** Which quarter a point belongs to. */
function quarterAt(x: number, z: number): Quarter {
  const kleinbasel = z < -60 && x > -100;
  if (z > RAILWAY.maxZ) return QUARTERS.gundeli!;
  if (kleinbasel) return x > 40 ? QUARTERS.wettstein! : QUARTERS.kleinbasel!;
  if (x < -100) return z < 0 ? QUARTERS.stJohann! : QUARTERS.iselin!;
  if (x > 150) return QUARTERS.east!;
  return QUARTERS.altstadt!;
}

/** The old town: around the Marktplatz and the Münster, on both banks. */
const OLD_TOWN = { x: -10, z: -50, radius: 140 } as const;

const cache = new Map<number, FillHouse[]>();

/** The generated houses for a seed; built once and shared by the renderer and the walker. */
/**
 * St. Alban's old houses: set along its crooked lanes at the lanes' own angles, a little askew,
 * close and uneven like an old town, never on a lane.
 */
let stAlbanCache: FillHouse[] | undefined;
export function stAlbanFill(): FillHouse[] {
  if (stAlbanCache) return stAlbanCache;
  const random = mulberry32(977), Q = ST_ALBAN.quarter, out: FillHouse[] = [];
  const segs = ST_ALBAN.lanes.flatMap((l) => l.slice(1).map((b, i) => [l[i]!, b] as const));
  const laneDist = (x: number, z: number) => Math.min(...segs.map(([[ax, az], [bx, bz]]) => {
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - ax - dx * t, z - az - dz * t);
  }));
  for (const [[ax, az], [bx, bz]] of segs) {
    const len = Math.hypot(bx - ax, bz - az), a = Math.atan2(bz - az, bx - ax), nx = -Math.sin(a), nz = Math.cos(a);
    for (const side of [-1, 1]) for (let t = 1.5; t < len - 2; ) {
      const w = 5.5 + random() * 3.5, d = 7.5 + random() * 3, skew = (random() - 0.5) * 0.22;
      const off = ST_ALBAN.laneHalf + 0.4 + random() * 0.8 + d / 2;
      const cx = ax + (bx - ax) * ((t + w / 2) / len) + nx * side * off, cz = az + (bz - az) * ((t + w / 2) / len) + nz * side * off;
      const cand = { cx, cz, w, d, angle: a + skew }, cs = corners(cand);
      const xs = cs.map((p) => p[0]), zs = cs.map((p) => p[1]);
      const box = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
      const inside = box.minX >= Q.minX && box.maxX <= Q.maxX && box.minZ >= Q.minZ && box.maxZ <= Q.maxZ;
      const clear = cs.every(([x, z]) => laneDist(x, z) > ST_ALBAN.laneHalf - 0.2) && laneDist(cx, cz) > ST_ALBAN.laneHalf + 2;
      const free = out.every((o) => !overlaps(o, cand));
      if (inside && clear && free) out.push({ ...cand, ...box, h: 11 + Math.floor(random() * 3) * 2, roof: "gable", tint: Math.floor(random() * 1000), riverfront: false });
      t += w + (random() < 0.15 ? 2.5 : 0.2);
    }
  }
  // Then the gaps between the lanes: more houses squeezed in at odd angles, the way old towns grow.
  for (let n = 0; n < 900; n++) {
    const cx = Q.minX + random() * (Q.maxX - Q.minX), cz = Q.minZ + random() * (Q.maxZ - Q.minZ);
    const w = 5 + random() * 3.5, d = 6.5 + random() * 3, near = segs[Math.floor(random() * segs.length)]!;
    const cand = { cx, cz, w, d, angle: Math.atan2(near[1][1] - near[0][1], near[1][0] - near[0][0]) + (random() - 0.5) * 0.5 }, cs = corners(cand);
    const xs = cs.map((p) => p[0]), zs = cs.map((p) => p[1]);
    const box = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
    if (box.minX < Q.minX || box.maxX > Q.maxX || box.minZ < Q.minZ || box.maxZ > Q.maxZ) continue;
    if (!cs.every(([x, z]) => laneDist(x, z) > ST_ALBAN.laneHalf - 0.2) || out.some((o) => overlaps(o, cand))) continue;
    out.push({ ...cand, ...box, h: 10 + Math.floor(random() * 3) * 2, roof: "gable", tint: Math.floor(random() * 1000), riverfront: false });
  }
  return (stAlbanCache = out);
}

const gardens: FillHouse[] = [];
/** Houses in east Kleinbasel that keep a garden of their own round them: about a third. */
export function gardenHouses(): readonly FillHouse[] {
  return cityFill().filter((h) => !h.riverfront && h.cx > 290 && h.cz < -118 && ((Math.floor(h.cx * 3.7) + Math.floor(h.cz * 5.3)) & 3) === 0);
}
/** Where houses were left out to thin the quarter: little gardens. */
export function fillGardens(): readonly FillHouse[] { cityFill(); return gardens; }

export function cityFill(seed = 4051): FillHouse[] {
  const hit = cache.get(seed);
  if (hit) return hit;
  const houses = buildFill(seed);
  cache.set(seed, houses);
  return houses;
}

function buildFill(seed: number): FillHouse[] {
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
  const roadCells = new Map<string, [number, number][]>();
  for (const pt of roadSamples) {
    const k = `${Math.floor(pt[0] / CELL)},${Math.floor(pt[1] / CELL)}`;
    (roadCells.get(k) ?? roadCells.set(k, []).get(k)!).push(pt);
  }

  const tryPlace = (cx: number, cz: number, w: number, d: number, angle: number, rest: Pick<FillHouse, "h" | "roof" | "tint" | "riverfront">) => {
    const shape = { cx, cz, w, d, angle };
    const cs = corners(shape);
    const xs = cs.map((c) => c[0]), zs = cs.map((c) => c[1]);
    const box = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
    if (box.minX < MAP.minX + 2 || box.maxX > MAP.maxX - 2 || box.minZ < MAP.minZ + 2 || box.maxZ > MAP.maxZ - 2) return false;
    for (const [x, z] of [...cs, [cx, cz]]) if (riverDistance(x!, z!) < RIVER_CLEAR) return false;
    if (OPEN.some((o) => hits(box, o)) || WEST_BLOCKS.some((o) => hits(box, { minX: o.minX - 2, maxX: o.maxX + 2, minZ: o.minZ - 2, maxZ: o.maxZ + 2 }))) return false;
    if ([...cs, [cx, cz]].some(([x, z]) => onZolliPlaza(x!, z!))) return false;
    if (cz < -380 && [...cs, [cx, cz]].some(([x, z]) => wieseDistance(x!, z!) < WIESE.half + 5)) return false;
    // The zoo is a long, bent valley: keep every corner and the middle out of it, with a margin.
    if (box.maxX > ZOO_BOUNDS.minX - 4 && box.minX < ZOO_BOUNDS.maxX + 4 && box.maxZ > ZOO_BOUNDS.minZ - 4 && box.minZ < ZOO_BOUNDS.maxZ + 4 && [...cs, [cx, cz]].some(([x, z]) => zooFrame(x!, z!).outside < 3)) return false;
    if (ROUNDABOUTS.some((o) => boxDistance(box, o.x, o.z) < ROUNDABOUT.r + ROUNDABOUT.pavement + 1.5)) return false;
    for (const k of cellsOf(grow(box, ROAD_CLEAR))) for (const [x, z] of roadCells.get(k) ?? []) if (boxDistance(box, x, z) < ROAD_CLEAR) return false;
    const keys = cellsOf(box);
    for (const k of keys) for (const other of grid.get(k) ?? []) if (hits(box, other) && overlaps(shape, other)) return false;
    const house: FillHouse = { ...shape, ...box, ...rest };
    houses.push(house);
    for (const k of keys) (grid.get(k) ?? grid.set(k, []).get(k)!).push(house);
    return true;
  };

  // 0. Gundeli: every block closed round its courtyard by a ring of four- and five-storey houses.
  for (const b of GUNDELI_BLOCKS) {
    const D = GUNDELI.depth;
    const row = (from: number, to: number, place: (c: number, len: number) => void) => {
      let t = from;
      while (to - t > 6) {
        const len = Math.min(to - t, 9 + random() * 5);
        place(t + len / 2, len - 0.3);
        t += len;
      }
    };
    const rest = () => ({ h: 14 + Math.floor(random() * 3) * 3, roof: (random() < 0.6 ? "gable" : "flat") as FillHouse["roof"], tint: Math.floor(random() * 1000), riverfront: false });
    row(b.minX, b.maxX, (c, len) => tryPlace(c, b.minZ + D / 2, len, D, 0, rest()));
    row(b.minX, b.maxX, (c, len) => tryPlace(c, b.maxZ - D / 2, len, D, 0, rest()));
    row(b.minZ + D, b.maxZ - D, (c, len) => tryPlace(b.minX + D / 2, c, D, len, 0, rest()));
    row(b.minZ + D, b.maxZ - D, (c, len) => tryPlace(b.maxX - D / 2, c, D, len, 0, rest()));
  }

  // 0. Steinenberg: tall shop-and-office houses shoulder to shoulder on its south side.
  {
    const sb = STEINENBERG, sedge = sb.halfWidth + sb.pavement + 1.2;
    let x = sb.minX + 2;
    while (x < sb.maxX - 6) {
      const len = 8 + random() * 4, depth = 12 + random() * 2;
      const placed = tryPlace(x + len / 2, sb.z + sedge + depth / 2, len - 0.4, depth, 0, { h: 11 + Math.floor(random() * 2) * 3, roof: random() < 0.7 ? "gable" : "flat", tint: Math.floor(random() * 1000), riverfront: false });
      x += placed ? len : 2;
    }
  }

  // 0. Schwarzwaldallee: a row of city blocks along both sides, so the street (and the station on
  // it) has a proper frontage, with the Messe one block behind.
  {
    const st = BADISCHER.street, edge = st.halfWidth + st.pavement + 1.2;
    for (const side of [-1, 1] as const) {
      let z = st.maxZ - 6;
      while (z > st.minZ + 8) {
        const len = 9 + random() * 5, depth = 13 + random() * 3;
        const placed = tryPlace(st.x + side * (edge + depth / 2), z - len / 2, depth, len - 0.6, 0, { h: 14 + Math.floor(random() * 3) * 3.2, roof: random() < 0.3 ? "gable" : "flat", tint: Math.floor(random() * 1000), riverfront: false });
        z -= placed ? len : 2;
      }
    }
  }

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

  // 2. Each quarter's perimeter blocks, on its own turned grid.
  for (const q of Object.values(QUARTERS)) {
    const c = Math.cos(q.angle), s = Math.sin(q.angle);
    const reach = 700;
    for (let u = -reach; u < reach; u += q.pitch[0]) for (let v = -reach; v < reach; v += q.pitch[1]) {
      // Block centre in the quarter's frame, then in the world.
      const bu = q.origin[0] + u + q.block[0] / 2, bv = q.origin[1] + v + q.block[1] / 2;
      const wx = bu * c - bv * s, wz = bu * s + bv * c;
      if (wx < MAP.minX || wx > MAP.maxX || wz < MAP.minZ || wz > MAP.maxZ) continue;
      if (quarterAt(wx, wz) !== q) continue;
      const old = Math.hypot(wx - OLD_TOWN.x, wz - OLD_TOWN.z) < OLD_TOWN.radius + random() * 40 || random() < q.old * 0.3;
      const depth = old ? 9.5 : 10.5;
      const at = (lu: number, lv: number) => [(bu + lu) * c - (bv + lv) * s, (bu + lu) * s + (bv + lv) * c] as const;
      const height = () => (old ? 9 + Math.floor(random() * 3) * 3 : 13 + Math.floor(random() * 5) * 3.2);
      // Rows along the two long sides of the block, a courtyard between.
      for (const sideV of [-1, 1]) {
        let lu = -q.block[0] / 2;
        while (lu < q.block[0] / 2 - 4) {
          const w = Math.min(q.block[0] / 2 - lu, old ? 6 + random() * 5 : 9 + random() * 8);
          const [x, z] = at(lu + w / 2, sideV * (q.block[1] / 2 - depth / 2));
          tryPlace(x, z, w, depth, q.angle, { h: height(), roof: old || random() < 0.25 ? "gable" : "flat", tint: Math.floor(random() * 1000), riverfront: false });
          lu += w;
        }
      }
      // End houses closing the courtyard.
      const inner = q.block[1] - 2 * depth;
      if (inner > 2) for (const sideU of [-1, 1]) {
        const [x, z] = at(sideU * (q.block[0] / 2 - 4), 0);
        tryPlace(x, z, 8, inner, q.angle, { h: old ? 9 : 13 + Math.floor(random() * 3) * 3.2, roof: old ? "gable" : "flat", tint: Math.floor(random() * 1000), riverfront: false });
      }
    }
  }
  // East Kleinbasel was packed wall to wall: about a third of its houses give way to small
  // gardens with trees, so the quarter breathes.
  const thin = (h: FillHouse) => !h.riverfront && h.cx > 290 && h.cz < -118 && ((Math.floor(h.cx * 7.3) ^ Math.floor(h.cz * 3.1)) & 7) < 4;
  gardens.push(...houses.filter(thin));
  return houses.filter((h) => !thin(h));
}

/** For tests: the margin every house keeps from the river's centre line. */
export const FILL_RIVER_CLEAR = RIVER_CLEAR;
