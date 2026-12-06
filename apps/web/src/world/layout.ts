/**
 * The city plan, in metres, seen from above: x runs east, z runs south, y is up.
 * One source of truth for where things stand, so the meshes, the colliders and the
 * interaction spots can never drift apart. Pure data: no three.js here.
 *
 * One street, running west → east. The overview camera looks at it from the south-west, so on
 * screen the street runs from the bottom-left to the top-right:
 *
 *        north row (brick, fire escapes, water towers)          ┌──────────┐
 *   ═══════════════════ the street ═══════════════════════════ │ AI CASINO│  ← closes the street
 *   FHMM tower │ south row, an empty lot behind a fence          └──────────┘
 */

export type Box = Readonly<{ minX: number; maxX: number; minZ: number; maxZ: number; height: number }>;
export type Spot = Readonly<{ x: number; z: number; radius: number }>;

export const box = (cx: number, cz: number, width: number, depth: number, height: number): Box => ({
  minX: cx - width / 2, maxX: cx + width / 2, minZ: cz - depth / 2, maxZ: cz + depth / 2, height
});

/** The diorama slab and the part of it you may walk on. */
export const ISLAND = { minX: -60, maxX: 60, minZ: -36, maxZ: 36, depth: 3 } as const;
export const WALKABLE = { minX: -56, maxX: 56, minZ: -9.3, maxZ: 10.6 } as const;

/** Road from the west edge to the casino forecourt; pavements either side. */
export const STREET = { minX: ISLAND.minX, maxX: 30, halfWidth: 5, pavement: 4 } as const;

/**
 * FHMM, after the new FHNW Campus Dreispitz: one long bar. A wide five-storey base, and on top of it a
 * thinner four-storey block that runs the full length, flush with the back, so a long roof terrace
 * faces the street. Dark slatted bands alternate with ribbon windows. `length` runs along the street (x).
 */
export const FHMM = {
  center: [-39, 19] as const,
  length: 30,
  depth: 15,
  /** Depth of the upper block, measured from the back (south) face. */
  topDepth: 8,
  /** Storey heights, ground floor first. */
  baseStoreys: [4.4, 3.3, 3.3, 3.3, 3.3] as const,
  topStoreys: [3.3, 3.3, 3.3, 3.6] as const,
  /** The entrance: on the street side, near the plaza at the east end. */
  door: [-29, 11.5] as const,
  plaza: { minX: -24, maxX: -18.2, minZ: 10.6, maxZ: 26.5 }
} as const;
export const FHMM_BASE_HEIGHT = FHMM.baseStoreys.reduce((sum, h) => sum + h, 0);
export const FHMM_HEIGHT = FHMM_BASE_HEIGHT + FHMM.topStoreys.reduce((sum, h) => sum + h, 0);

/**
 * AI CASINO: the red, finned box of the casino near Basel's airport, with a deep entrance canopy.
 * It stands across the end of the street and faces west, back down it. `width` runs along the
 * facade (north–south), `depth` away from it (east).
 */
export const CASINO = {
  center: [45, 0] as const,
  width: 28,
  depth: 18,
  height: 10.5,
  /** The canopy reaches out over the forecourt, towards the street. */
  canopy: { minX: 30.2, maxX: 36, minZ: -7, maxZ: 7, height: 4.6 },
  door: [36, 0] as const
} as const;

export type Facing = "north" | "south";
export type Building = Readonly<{
  x: number; z: number; w: number; d: number; h: number;
  /** The face that looks onto the street. */
  front: Facing;
  /** 0 red brick · 1 dark brick · 2 painted render · 3 grey concrete */
  style: 0 | 1 | 2 | 3;
  waterTower?: boolean;
  fireEscape?: boolean;
  shop?: string;
}>;

const north = (x: number, w: number, h: number, style: Building["style"], extra: Partial<Building> = {}): Building =>
  ({ x, z: -9.6 - 6, w, d: 12, h, front: "south", style, ...extra });
const south = (x: number, w: number, h: number, style: Building["style"], extra: Partial<Building> = {}): Building =>
  ({ x, z: 9.6 + 6, w, d: 12, h, front: "north", style, ...extra });

/** The two rows of houses that make the street. */
export const STREET_ROWS: readonly Building[] = [
  north(-50, 9.5, 13, 0, { fireEscape: true, shop: "PFANDLEIHE" }),
  north(-40, 10, 10, 2, { waterTower: true }),
  north(-29.5, 10.5, 17, 1, { fireEscape: true, shop: "SPÄTI 24" }),
  north(-19, 10, 12, 0, { waterTower: true }),
  // An alley with a fence and the bins: x −14 … −9.
  north(-4.5, 9, 9.5, 3, { shop: "RECORDS 4056" }),
  north(5.5, 10.5, 15, 0, { fireEscape: true, waterTower: true }),
  north(16.5, 11, 11, 1, { shop: "BLUFF BURGER" }),
  north(26.5, 8.5, 13.5, 0, { fireEscape: true }),
  // FHMM's plaza with the red planters: x −24 … −18.
  south(-12.5, 11, 16, 0, { waterTower: true }),
  // The empty lot behind its chain-link fence: x −7 … 4.
  south(9, 9.5, 12.5, 2, { fireEscape: true, shop: "COPY SHOP" }),
  south(19.5, 11, 10, 0, { waterTower: true }),
  south(29, 7.5, 14, 1, { fireEscape: true })
];

/** Taller blocks behind the rows: they give the street a skyline and close off the diorama. */
export const BACK_ROWS: readonly Building[] = [
  { x: -44, z: -29, w: 14, d: 11, h: 21, front: "south", style: 1, waterTower: true },
  { x: -24, z: -29, w: 13, d: 11, h: 26, front: "south", style: 3 },
  { x: -6, z: -29, w: 12, d: 11, h: 18, front: "south", style: 0, waterTower: true },
  { x: 12, z: -29, w: 14, d: 11, h: 24, front: "south", style: 1 },
  { x: 29, z: -29, w: 12, d: 11, h: 19, front: "south", style: 0, waterTower: true },
  { x: -15, z: 29, w: 13, d: 11, h: 22, front: "north", style: 3, waterTower: true },
  { x: 6, z: 29, w: 14, d: 11, h: 19, front: "north", style: 1 },
  { x: 25, z: 29, w: 12, d: 11, h: 24, front: "north", style: 0, waterTower: true }
];

export const ALLEY = { minX: -14.25, maxX: -9.5 } as const;
export const EMPTY_LOT = { minX: -7, maxX: 4.25, minZ: 9.6, maxZ: 21.6 } as const;

/** Sodium streetlights: [x, z, rotation]. The arm points over the road. */
export const STREETLIGHTS: readonly (readonly [number, number, number])[] = [
  [-46, 8.2, 0], [-30, 8.2, 0], [-16, 8.2, 0], [0, 8.2, 0], [16, 8.2, 0],
  [-38, -8.2, Math.PI], [-22, -8.2, Math.PI], [-6, -8.2, Math.PI], [10, -8.2, Math.PI], [24, -8.2, Math.PI]
];
/** Manholes that steam: [x, z]. */
export const MANHOLES: readonly (readonly [number, number])[] = [[-34, 1.8], [-8, -2.2], [14, 2.4]];
export const HYDRANTS: readonly (readonly [number, number])[] = [[-26, 8.4], [20, -8.4]];
export const DUMPSTERS: readonly (readonly [number, number, number])[] = [[-12.6, -12.5, Math.PI / 2], [-1, 17.5, 0]];

const rowBox = (b: Building) => box(b.x, b.z, b.w, b.d, b.h);

/** Everything you cannot walk through. */
export const COLLIDERS: readonly Box[] = [
  box(FHMM.center[0], FHMM.center[1], FHMM.length, FHMM.depth, FHMM_HEIGHT),
  box(CASINO.center[0], CASINO.center[1], CASINO.depth, CASINO.width, CASINO.height),
  // The canopy's two front pillars.
  box(CASINO.canopy.minX + 0.6, CASINO.canopy.minZ + 0.6, 0.8, 0.8, CASINO.canopy.height),
  box(CASINO.canopy.minX + 0.6, CASINO.canopy.maxZ - 0.6, 0.8, 0.8, CASINO.canopy.height),
  ...STREET_ROWS.map(rowBox),
  ...BACK_ROWS.map(rowBox),
  // The fences across the alley and the empty lot.
  box((ALLEY.minX + ALLEY.maxX) / 2, -9.7, ALLEY.maxX - ALLEY.minX, 0.2, 3),
  box((EMPTY_LOT.minX + EMPTY_LOT.maxX) / 2, 9.7, EMPTY_LOT.maxX - EMPTY_LOT.minX, 0.2, 3),
  ...STREETLIGHTS.map(([x, z]) => box(x, z, 0.4, 0.4, 6)),
  ...HYDRANTS.map(([x, z]) => box(x, z, 0.5, 0.5, 0.9))
];

export const SPAWN = { x: -38, z: 7.6, yaw: Math.PI / 2 } as const;

/** Places that answer to the interact key, outside. */
export const CITY_SPOTS = {
  casino: { x: CASINO.door[0] - 2.4, z: CASINO.door[1], radius: 3.4 },
  fhmm: { x: FHMM.door[0], z: FHMM.door[1] - 1.8, radius: 3.2 }
} as const satisfies Record<string, Spot>;
export type CitySpot = keyof typeof CITY_SPOTS;

/* ---------- The casino hall ----------
   Built far from the city (the fog hides it) and entered through a fade, so the two never draw together. */
export const HALL_ORIGIN = { x: 0, z: -420 } as const;
export const HALL = { minX: -14, maxX: 14, minZ: -12, maxZ: 12, height: 7.5 } as const;
export const HALL_WALK = { minX: -13.2, maxX: 13.2, minZ: -11.2, maxZ: 10.8 } as const;
export const POKER_TABLE = { x: 0, z: -3.5, halfX: 3.2, halfZ: 1.9 } as const;
export const HALL_SPAWN = { x: 0, z: 8.6, yaw: Math.PI } as const;
/** Where you sit: the near long side of the poker table, facing the dealer. */
export const SEAT = { x: 0, z: POKER_TABLE.z + POKER_TABLE.halfZ + 0.9, eye: 1.45 } as const;

export const HALL_COLLIDERS: readonly Box[] = [
  box(POKER_TABLE.x, POKER_TABLE.z, POKER_TABLE.halfX * 2 + 0.4, POKER_TABLE.halfZ * 2 + 0.4, 1),
  box(0, POKER_TABLE.z - POKER_TABLE.halfZ - 1.2, 1.2, 1.2, 2), // the dealer
  box(-8, 3.5, 4.4, 2.8, 1), // roulette
  box(8, 3.5, 4.4, 2.8, 1), // blackjack
  box(-7, -10.6, 12, 1.4, 1.2), // bar
  ...[-6, 6].flatMap((x) => [-7, 7].map((z) => box(x, z, 1.2, 1.2, HALL.height))), // columns
  ...[-1, 1].flatMap((side) => [-8, -4.5, -1, 2.5, 6].map((z) => box(side * 13, z, 1.6, 1.6, 2.2))) // slot machines
];

export const HALL_SPOTS = {
  table: { x: POKER_TABLE.x, z: POKER_TABLE.z + POKER_TABLE.halfZ + 1, radius: 2.6 },
  exit: { x: 0, z: 11, radius: 1.6 }
} as const satisfies Record<string, Spot>;
export type HallSpot = keyof typeof HALL_SPOTS;
