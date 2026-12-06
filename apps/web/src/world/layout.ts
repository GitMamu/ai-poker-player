/**
 * The city plan, in metres, seen from above: x runs east, z runs south, y is up.
 * One source of truth for where things stand, so the meshes, the colliders and the
 * interaction spots can never drift apart. Pure data: no three.js here.
 *
 * One street, running west → east. The overview camera looks at it from the south-west, so on
 * screen the street runs from the bottom-left to the top-right:
 *
 *   Rhine  north rows (old-town houses, city blocks, a side street)  ┌──────────┐
 *   ═══════════════════ the street ═══════════════════════════ │ AI CASINO│  ← closes the street
 *   FHMM campus │ south row, a small park with a fountain        └──────────┘
 */

export type Box = Readonly<{ minX: number; maxX: number; minZ: number; maxZ: number; height: number }>;
export type Spot = Readonly<{ x: number; z: number; radius: number }>;

export const box = (cx: number, cz: number, width: number, depth: number, height: number): Box => ({
  minX: cx - width / 2, maxX: cx + width / 2, minZ: cz - depth / 2, maxZ: cz + depth / 2, height
});

/** The diorama slab and the part of it you may walk on. */
export const ISLAND = { minX: -126, maxX: 62, minZ: -64, maxZ: 50, depth: 3 } as const;

/**
 * West of FHMM the street crosses the Rhine on the Mittlere Brücke: stone arches, a tram on the
 * deck, and the little chapel (the Käppelijoch) on its parapet. `water` is the river's surface height.
 */
export const RHINE = { minX: -104, maxX: -68, water: -2.2, bed: -2.95 } as const;
export const BRIDGE = { halfWidth: 9.6, arches: 8 } as const;
export const WALKABLE = { minX: -64, maxX: 56, minZ: -9.3, maxZ: 19 } as const;

/** Road from the west edge to the casino forecourt; pavements either side. */
export const STREET = { minX: ISLAND.minX, maxX: 30, halfWidth: 5, pavement: 4 } as const;
/** A side street running north from the main street to the back of the diorama. */
export const SIDE_STREET = { minX: -16, maxX: -8, minZ: ISLAND.minZ, maxZ: -9.6 } as const;

const STOREY = [4.4, 3.3, 3.3, 3.3, 3.3, 3.3, 3.3, 3.3, 3.3, 3.6] as const;
const storeys = (n: number) => STOREY.slice(0, n);
const height = (list: readonly number[]) => list.reduce((sum, h) => sum + h, 0);

/**
 * FHMM, after the new FHNW Campus Dreispitz, drawn from the sketch: a long, tall ten-storey bar in
 * the middle; along its whole south side a low five-storey bar with a roof terrace; and on its street
 * side, at the west end only, a short five-storey wing reaching forward. In front of the tall bar, a
 * wide plaza with red planters. Every part runs along the street (x) for the given span.
 */
export const FHMM = {
  minX: -65,
  maxX: -5,
  tall: { minZ: 19.5, maxZ: 28.5, storeys: storeys(10) },
  low: { minZ: 28.5, maxZ: 37.5, storeys: storeys(5) },
  wing: { minX: -65, maxX: -54, minZ: 13.5, maxZ: 19.5, storeys: storeys(5) },
  /** The entrance, in the tall bar's street facade. */
  door: [-38, 19.5] as const,
  plaza: { minX: -54, maxX: -5, minZ: 9.6, maxZ: 19.5 }
} as const;
export const FHMM_LOW_HEIGHT = height(FHMM.low.storeys);
export const FHMM_HEIGHT = height(FHMM.tall.storeys);
/** The three blocks, as boxes. */
export const FHMM_BLOCKS: readonly Box[] = [
  { minX: FHMM.minX, maxX: FHMM.maxX, minZ: FHMM.tall.minZ, maxZ: FHMM.tall.maxZ, height: FHMM_HEIGHT },
  { minX: FHMM.minX, maxX: FHMM.maxX, minZ: FHMM.low.minZ, maxZ: FHMM.low.maxZ, height: FHMM_LOW_HEIGHT },
  { minX: FHMM.wing.minX, maxX: FHMM.wing.maxX, minZ: FHMM.wing.minZ, maxZ: FHMM.wing.maxZ, height: height(FHMM.wing.storeys) }
];

/**
 * AI CASINO, after Grand Casino Basel: a tall, nearly cubic block whose facades are a grid of red
 * glass panels that glow at night, an LED band wrapped round it a third of the way up, and a flat
 * canopy over the entrance. It stands across the end of the street and faces west, back down it.
 * `width` runs along the facade (north–south), `depth` away from it (east).
 */
export const CASINO = {
  center: [47, 0] as const,
  width: 26,
  depth: 22,
  height: 21,
  storeys: 6,
  /** The LED band: its bottom edge and height. */
  band: { y: 6.6, height: 1.3 },
  /** The canopy reaches out over the forecourt, towards the street. */
  canopy: { minX: 31.5, maxX: 36, minZ: -4, maxZ: 4, height: 4.2 },
  door: [36, 0] as const
} as const;

export type Facing = "north" | "south";
export type Building = Readonly<{
  x: number; z: number; w: number; d: number; h: number;
  /** The face that looks onto the street. */
  front: Facing;
  /** 0 old-town house (plaster, shutters, tiled roof) · 1 modern block with balconies · 2 plain city block */
  style: 0 | 1 | 2;
  shop?: string;
}>;

const north = (x: number, w: number, h: number, style: Building["style"], extra: Partial<Building> = {}): Building =>
  ({ x, z: -9.6 - 6, w, d: 12, h, front: "south", style, ...extra });
const south = (x: number, w: number, h: number, style: Building["style"], extra: Partial<Building> = {}): Building =>
  ({ x, z: 9.6 + 6, w, d: 12, h, front: "north", style, ...extra });
const block = (x: number, z: number, w: number, d: number, h: number, style: Building["style"], front: Facing = "south"): Building =>
  ({ x, z, w, d, h, front, style });

/** The two rows of houses that make the street. */
export const STREET_ROWS: readonly Building[] = [
  // Kleinbasel, across the river.
  north(-118.5, 12, 14, 0),
  north(-109.5, 6, 12, 0, { shop: "RHYBAR" }),
  south(-118.5, 12, 11, 0, { shop: "FISCHMARKT" }),
  south(-109.5, 6, 10, 0),
  // Grossbasel, between the river and the casino.
  north(-61, 9, 12, 0, { shop: "APOTHEKE" }),
  north(-51, 10, 13, 0),
  north(-41, 10, 10, 0),
  north(-30.5, 10.5, 17, 1, { shop: "BÄCKEREI" }),
  north(-20.5, 9, 12, 0),
  // The side street: x −16 … −8.
  north(-3.5, 9, 9.5, 1, { shop: "BUCHHANDLUNG" }),
  north(6.5, 10.5, 15, 0),
  north(16.5, 9.5, 11, 2, { shop: "CAFÉ RHY" }),
  north(26.25, 9.5, 13.5, 0),
  // FHMM fills x −65 … −5; then the park with the fountain: x −2 … 9.
  south(15.5, 10, 8.5, 0, { shop: "COPY SHOP" }),
  south(25.75, 8.5, 9.5, 0)
];

/**
 * The city behind the street: two more rows of blocks to the north, rising towards the back so the
 * street has a skyline; on the south side (the camera looks over it) only low houses and gardens.
 */
export const BACK_ROWS: readonly Building[] = [
  // Second row north.
  block(-58, -29, 12, 11, 20, 2),
  block(-44, -29, 14, 11, 21, 1),
  block(-24, -29, 13, 11, 26, 2),
  block(-2, -29, 12, 11, 18, 0),
  block(12, -29, 14, 11, 24, 1),
  block(28.5, -29, 13, 11, 19, 2),
  // Third row north: taller city blocks.
  block(-60, -48, 14, 14, 30, 2),
  block(-43, -48, 16, 14, 24, 1),
  block(-25, -48, 14, 14, 34, 2),
  block(-1, -48, 14, 14, 28, 2),
  block(15, -48, 14, 14, 22, 1),
  block(31, -48, 14, 14, 31, 2),
  block(49, -40, 18, 14, 26, 2),
  // Kleinbasel behind the river.
  block(-115, -31, 18, 12, 18, 0),
  block(-115, -50, 18, 14, 24, 2),
  block(-115, 33, 18, 12, 9, 0, "north"),
  // Low houses behind the south row.
  block(6, 35, 14, 10, 8, 0, "north"),
  block(22, 35, 12, 10, 9.5, 2, "north")
];

export const PARK = { minX: -2, maxX: 10, minZ: 9.6, maxZ: 21.6 } as const;
/** The park's stone fountain, one of Basel's many drinking fountains. */
export const FOUNTAIN = { x: 4, z: 15.6, radius: 1.5 } as const;
export const PARK_TREES: readonly (readonly [number, number])[] = [[0.4, 12.2], [7.6, 12.2], [0.4, 19.2], [7.6, 19.2]];
export const BENCHES: readonly (readonly [number, number, number])[] = [[4, 19.8, Math.PI], [4, 11.5, 0]];

/** Streetlights: [x, z, rotation]. The arm points over the road. */
export const STREETLIGHTS: readonly (readonly [number, number, number])[] = [
  [-56, 8.2, 0], [-44, 8.2, 0], [-30, 8.2, 0], [-18, 8.2, 0], [0, 8.2, 0], [16, 8.2, 0],
  [-60, -8.2, Math.PI], [-38, -8.2, Math.PI], [-24, -8.2, Math.PI], [-5, -8.2, Math.PI], [10, -8.2, Math.PI], [24, -8.2, Math.PI],
  // On the bridge and across the river.
  [-99, 8.2, 0], [-89, 8.2, 0], [-79, 8.2, 0], [-94, -8.2, Math.PI], [-74, -8.2, Math.PI], [-112, 8.2, 0]
];

const rowBox = (b: Building) => box(b.x, b.z, b.w, b.d, b.h);

/** Everything you cannot walk through. */
export const COLLIDERS: readonly Box[] = [
  ...FHMM_BLOCKS,
  box(CASINO.center[0], CASINO.center[1], CASINO.depth, CASINO.width, CASINO.height),
  // The canopy's two front pillars.
  box(CASINO.canopy.minX + 0.6, CASINO.canopy.minZ + 0.6, 0.8, 0.8, CASINO.canopy.height),
  box(CASINO.canopy.minX + 0.6, CASINO.canopy.maxZ - 0.6, 0.8, 0.8, CASINO.canopy.height),
  ...STREET_ROWS.map(rowBox),
  ...BACK_ROWS.map(rowBox),
  ...STREETLIGHTS.map(([x, z]) => box(x, z, 0.4, 0.4, 6)),
  box(FOUNTAIN.x, FOUNTAIN.z, FOUNTAIN.radius * 2, FOUNTAIN.radius * 2, 1.4),
  ...PARK_TREES.map(([x, z]) => box(x, z, 0.7, 0.7, 6)),
  ...BENCHES.map(([x, z]) => box(x, z, 2, 0.7, 0.9))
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
