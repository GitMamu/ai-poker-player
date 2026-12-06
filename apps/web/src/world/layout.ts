/**
 * The city plan, in metres, seen from above: x runs east, z runs south, y is up.
 * One source of truth for where things stand, so the meshes, the colliders and the
 * interaction spots can never drift apart. Pure data: no three.js here.
 *
 *            north filler houses (z -48 … -38)
 *   FHMM tower        shops | cross | shop   alley   AI CASINO
 *   ───────────────── main street with tram tracks (z -5 … 5) ─────────────────
 *   tram stop · kiosk · vending      skate court + mural wall        shops
 *            quay wall, then the Rhine (z 37 … 50)
 */

export type Box = Readonly<{ minX: number; maxX: number; minZ: number; maxZ: number; height: number }>;
export type Spot = Readonly<{ x: number; z: number; radius: number }>;

export const box = (cx: number, cz: number, width: number, depth: number, height: number): Box => ({
  minX: cx - width / 2, maxX: cx + width / 2, minZ: cz - depth / 2, maxZ: cz + depth / 2, height
});

/** The diorama slab and the part of it you may walk on. */
export const ISLAND = { minX: -62, maxX: 62, minZ: -52, maxZ: 52, depth: 3 } as const;
export const WALKABLE = { minX: -57, maxX: 57, minZ: -36, maxZ: 35.5 } as const;

export const STREET = { z: 0, halfWidth: 5, sidewalk: 4, tracks: [-1.6, 1.6] } as const;
/** The side street that runs north between the shops. */
export const CROSS_STREET = { x: 0, halfWidth: 3.2, minZ: -37 } as const;
export const RIVER = { minZ: 38, maxZ: ISLAND.maxZ } as const;

/** FHMM: a stylised take on the nine-storey campus tower at Dreispitz (37 × 32 × 48 m, here at half size). */
export const FHMM = {
  center: [-34, -23] as const,
  width: 18.5,
  depth: 16,
  /** Storey heights, ground floor first. They vary on purpose, as the bands on the real facade do. */
  storeys: [4.2, 2.9, 2.9, 3.3, 2.9, 2.9, 3.3, 2.9, 2.6] as const,
  door: [-34, -15] as const
} as const;
export const FHMM_HEIGHT = FHMM.storeys.reduce((sum, h) => sum + h, 0) + 0.8;

/** AI CASINO: the red, finned box of the casino near Basel's airport, with a deep entrance canopy. */
export const CASINO = {
  center: [31, -22] as const,
  width: 28,
  depth: 18,
  height: 10.5,
  canopy: { minX: 24, maxX: 38, minZ: -13, maxZ: -7.2, height: 4.6 },
  door: [31, -13] as const
} as const;

/** Small houses along the street: [centre x, centre z, width, depth, height, colour index]. */
export const SHOPS: readonly (readonly [number, number, number, number, number, number])[] = [
  [-19.5, -17, 7, 12, 9.5, 0],
  [-11, -17.5, 9, 13, 12.5, 1],
  [7.5, -18, 9, 14, 8.5, 2],
  [-41, 30.5, 14, 9, 8, 3],
  [-25, 31, 10, 8, 10.5, 4],
  [24, 30.5, 12, 9, 9, 5],
  [40, 31, 12, 8, 11.5, 0],
  [52.5, 30.5, 9, 9, 8, 2]
];

/** Lower-detail houses that close the scene off to the north. */
export const FILLER: readonly (readonly [number, number, number, number, number, number])[] = [
  [-53, -43, 9, 10, 11, 4], [-44, -44, 8, 8, 8, 2], [-23, -43, 12, 9, 13, 1], [-12, -44, 9, 8, 9, 5],
  [10, -43, 11, 10, 12, 3], [20.5, -44, 9, 8, 9, 0], [44, -43, 12, 10, 12, 4], [55, -44, 7, 8, 9, 1],
  [-57, -20, 7, 12, 10, 3], [57, -20, 7, 12, 9, 5]
];

export const TRAM = box(-46, STREET.tracks[0], 15, 2.6, 3.6);
export const TRAM_SHELTER = box(-21, 10.6, 6.5, 2, 2.8);
export const KIOSK = box(-40, 17, 4.2, 4.2, 3.4);
export const VENDING = [box(-8.7, 10.1, 1.2, 0.9, 2.1), box(-7.3, 10.1, 1.2, 0.9, 2.1)] as const;
/** The skate court's mural wall, painted on its north face. */
export const MURAL_WALL = box(4, 27.5, 19, 0.7, 5.2);
export const SKATE_RAMP = box(4, 21.5, 7, 3, 1.1);
export const AD_COLUMN = box(-20, -9.5, 1.3, 1.3, 3.2);

export const TREES: readonly (readonly [number, number])[] = [
  [-54, 7.4], [-30, 7.4], [-14, 7.4], [-2, 7.4], [14, 7.4], [30, 7.4], [46, 7.4],
  [-48, -7.4], [-26, -7.4], [-7, -7.4], [11, -7.4], [50, -7.4],
  [-48, 20], [-30, 24], [18, 18], [36, 20], [50, 22], [-12, 24]
];
export const BENCHES: readonly (readonly [number, number, number])[] = [
  [-26, -10.4, 0], [-30, 12, Math.PI], [16, 12, Math.PI], [-12, 19, Math.PI / 2], [30, 24, 0], [44, 12.5, Math.PI]
];
export const STREETLIGHTS: readonly (readonly [number, number, number])[] = [
  [-50, 6.4, 0], [-34, 6.4, 0], [-18, 6.4, 0], [-4, 6.4, 0], [10, 6.4, 0], [24, 6.4, 0], [40, 6.4, 0], [54, 6.4, 0],
  [-42, -6.4, Math.PI], [-18, -6.4, Math.PI], [3.8, -6.4, Math.PI], [22, -6.4, Math.PI], [44, -6.4, Math.PI]
];

const TREE_TRUNK = 0.35;

/** Everything you cannot walk through. */
export const COLLIDERS: readonly Box[] = [
  box(FHMM.center[0], FHMM.center[1], FHMM.width, FHMM.depth, FHMM_HEIGHT),
  box(CASINO.center[0], CASINO.center[1], CASINO.width, CASINO.depth, CASINO.height),
  // The canopy's two front pillars.
  box(CASINO.canopy.minX + 0.6, CASINO.canopy.maxZ - 0.6, 0.8, 0.8, CASINO.canopy.height),
  box(CASINO.canopy.maxX - 0.6, CASINO.canopy.maxZ - 0.6, 0.8, 0.8, CASINO.canopy.height),
  ...SHOPS.map(([x, z, w, d, h]) => box(x, z, w, d, h)),
  ...FILLER.map(([x, z, w, d, h]) => box(x, z, w, d, h)),
  TRAM, TRAM_SHELTER, KIOSK, ...VENDING, MURAL_WALL, SKATE_RAMP, AD_COLUMN,
  ...TREES.map(([x, z]) => box(x, z, TREE_TRUNK * 2, TREE_TRUNK * 2, 6)),
  ...BENCHES.map(([x, z, r]) => (Math.abs(Math.sin(r)) > 0.5 ? box(x, z, 0.7, 2, 0.9) : box(x, z, 2, 0.7, 0.9)))
];

export const SPAWN = { x: -40, z: 7.5, yaw: Math.PI / 2 } as const;

/** Places that answer to the interact key, outside. */
export const CITY_SPOTS = {
  casino: { x: CASINO.door[0], z: CASINO.door[1] + 2.2, radius: 3.4 },
  fhmm: { x: FHMM.door[0], z: FHMM.door[1] + 1.8, radius: 3.2 },
  vending: { x: -8, z: 11.5, radius: 2 },
  tram: { x: -46, z: 4.6, radius: 3.2 }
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
