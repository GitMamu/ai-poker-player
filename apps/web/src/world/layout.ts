import type { TramRoute } from "./trams.js";

/**
 * The city plan, in metres, seen from above: x runs east, z runs south, y is up.
 * One source of truth for where things stand, so the meshes, the colliders and the
 * interaction spots can never drift apart. Pure data: no three.js here.
 *
 * A simplified Basel, after the city's 3D model (3d.geo.bs.ch): the Rhine bending north at the
 * Rheinknie, Grossbasel's old town with the Münster and the Rathaus on its south bank, Kleinbasel
 * across two bridges, the station and the railway to the south, one long main street through the
 * middle. FHMM stands in the Dreispitz south-east of Gundeli, AI CASINO out in the west by the
 * French border, next to the Novartis Campus. Few buildings, big and simple, so the overview reads
 * like a map.
 */

export type Box = Readonly<{ minX: number; maxX: number; minZ: number; maxZ: number; height: number }>;
export type Spot = Readonly<{ x: number; z: number; radius: number }>;

export const box = (cx: number, cz: number, width: number, depth: number, height: number): Box => ({
  minX: cx - width / 2, maxX: cx + width / 2, minZ: cz - depth / 2, maxZ: cz + depth / 2, height
});

/** The ground the city stands on. The camera is kept inside it, so its edge (the void) never shows. */
export const MAP = { minX: -480, maxX: 560, minZ: -650, maxZ: 500, depth: 3 } as const;
/** The part the overview frames when it opens. */
export const ISLAND = { minX: -176, maxX: 214, minZ: -270, maxZ: 60, depth: MAP.depth } as const;

/**
 * The Rhine, simplified from Basel's map: it comes in from the east, runs west past the old town,
 * and turns north at the Rheinknie. A centre line from the east edge to the north edge, and a width;
 * the water sits below the quays. Left of the flow (south, then west) is Grossbasel; right of it,
 * Kleinbasel.
 */
export const RHINE = {
  path: [[560, -74], [200, -62], [110, -64], [40, -56], [-20, -58], [-60, -66], [-88, -84], [-102, -112], [-104, -650]] as const,
  width: 28,
  water: -1.7,
  bed: -3
} as const;

/** The Rhine promenade: a paved walk along both quays, this many metres wide, with trees and benches. */
export const PROMENADE = 7;

/** The river's bank as a polyline: +1 the Grossbasel bank, −1 Kleinbasel; inset moves it inland. */
export function riverBank(side: 1 | -1, inset = 0): [number, number][] {
  const p = RHINE.path;
  return p.map(([x, z], i) => {
    const [ax, az] = p[Math.max(0, i - 1)]!, [bx, bz] = p[Math.min(p.length - 1, i + 1)]!;
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    const off = side * (RHINE.width / 2 + inset);
    return [x + (dz / len) * off, z + (-dx / len) * off];
  });
}

/**
 * Evenly spaced spots along both banks of the promenade, `inset` metres in from the quay edge:
 * [x, z, angle of the river there]. Skips the bridge heads and the map's edges.
 */
export function promenadeSpots(inset: number, step: number, offset = 0): [number, number, number][] {
  const spots: [number, number, number][] = [];
  for (const side of [1, -1] as const) {
    const line = riverBank(side, inset);
    let carry = offset;
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, az] = line[i]!, [bx, bz] = line[i + 1]!;
      const len = Math.hypot(bx - ax, bz - az), angle = Math.atan2(bz - az, bx - ax);
      for (let t = carry; t < len; t += step) {
        const x = ax + ((bx - ax) * t) / len, z = az + ((bz - az) * t) / len;
        carry = t + step - len;
        if (x < MAP.minX + 8 || x > MAP.maxX - 8 || z < MAP.minZ + 8 || z > MAP.maxZ - 8) continue;
        if (BRIDGES.some((b) => Math.abs(x - b.x) < 12 && z > -100 && z < -30)) continue;
        if (Math.abs(z - JOHANNITER.z) < JOHANNITER.halfWidth + 5 && x < -60 && x > -140) continue;
        if (Math.abs(z - DREIROSEN.z) < DREIROSEN.halfWidth + 5 && x < -60 && x > -140) continue;
        if (x > 270 && x < 302) continue; // the railway bridge
        spots.push([x, z, angle]);
      }
    }
  }
  return spots;
}

/** The river's centre line at x, on its east–west stretch. */
export function riverZ(x: number) {
  const p = RHINE.path;
  for (let i = 0; i < 6; i++) {
    const [ax, az] = p[i]!, [bx, bz] = p[i + 1]!;
    if (x <= ax && x >= bx) return az + ((x - ax) / (bx - ax)) * (bz - az);
  }
  return p[5]![1];
}

/** Bridges into Kleinbasel: the Mittlere Brücke (stone arches, the chapel), the Wettsteinbrücke (steel). */
export const BRIDGES = [
  { name: "mittlere", x: -20, kind: "stone" },
  { name: "wettstein", x: 60, kind: "steel" }
] as const;
export const BRIDGE = { halfWidth: 7, arches: 5 } as const;
/**
 * The Johanniterbrücke, from Spitalstrasse by the University Hospital over the Rhine's
 * north–south stretch to Kleinbasel: a plain concrete deck on two piers, landing on the Unterer
 * Rheinweg, the street along the Kleinbasel bank.
 */
/** The Dreirosenbrücke at the Novartis Campus's south edge, from Voltastrasse to the kHaus on the Klybeckquai. */
export const DREIROSEN = { z: -435.5, halfWidth: 8, minX: -126, maxX: -82, approachX: -69 } as const;
export const JOHANNITER = { z: -298, halfWidth: 6, minX: -126, maxX: -82, approachX: -69 } as const;

/** The main street, from the west edge past the old town. */
export const STREET = { minX: MAP.minX, maxX: 112, halfWidth: 5, pavement: 4 } as const;
const NORTH_EDGE = -(STREET.halfWidth + STREET.pavement + 0.6); // −9.6
const SOUTH_EDGE = -NORTH_EDGE; // 9.6
/** Streets running north from the main street, over the bridges, through Kleinbasel. */
export const CROSS_STREETS = BRIDGES.map((b) => ({ x: b.x, halfWidth: 4, pavement: 2.2 }));
/** The railway along the south of the city, with the station in front of it. */
/** The main railway east–west behind the SBB: two tracks, at these z. */
export const RAILWAY = { minZ: 184, maxZ: 200, tracks: [190, 196] } as const;

const STOREY = [4.4, 3.3, 3.3, 3.3, 3.3, 3.3, 3.3, 3.3, 3.3, 3.6] as const;
const storeys = (n: number) => STOREY.slice(0, n);
const height = (list: readonly number[]) => list.reduce((sum, h) => sum + h, 0);

/**
 * The Dreispitz, south-east of Gundeli between it and St. Jakob: the old free-port and freight
 * yard turned into a quarter of art, schools and living. A freight railway runs through it east
 * to west; Oslo-Strasse crosses it north to south and Florenz-Strasse east to west. West of
 * Oslo-Strasse the FHNW campus round the Freilager-Platz; east of it the Schaulager (Herzog & de
 * Meuron, 2003), squat and earthen with its cut-in forecourt and two big screens, and the slim
 * white Helsinki Dreispitz. South of Florenz-Strasse BIG's Transitlager, an old warehouse with
 * zig-zag flats stacked on it, and Kunsthaus Baselland in a sheds-roofed hall; warehouses with
 * loading docks along the south edge.
 */
export const DREISPITZ = {
  area: { minX: 200, maxX: 414, minZ: 322, maxZ: 496 },
  rail: { tracks: [339, 344], minX: 200, maxX: 414 },
  oslo: { x: 304, halfWidth: 4.5 },
  florenz: { z: 424, halfWidth: 4.5 },
  /** Freilager-Platz, south of the campus. */
  platz: { minX: 226, maxX: 296, minZ: 394, maxZ: 416 },
  schaulager: { minX: 318, maxX: 352, minZ: 354, maxZ: 390, height: 16 },
  helsinki: { minX: 370, maxX: 382, minZ: 352, maxZ: 410, height: 30 },
  transitlager: { minX: 214, maxX: 296, minZ: 434, maxZ: 450, height: 11, top: 9 },
  kunsthaus: { minX: 318, maxX: 360, minZ: 434, maxZ: 456, height: 9, sheds: 3 },
  /** A slim new residential tower west of the campus, timber and glass, balconies all round. */
  tower: { minX: 204, maxX: 220, minZ: 356, maxZ: 374, height: 46 },
  /** Container bar between the Schaulager and Florenz-Strasse; an urban garden and a court east of Helsinki. */
  bar: { minX: 320, maxX: 356, minZ: 396, maxZ: 414 },
  garden: { minX: 388, maxX: 410, minZ: 352, maxZ: 380 },
  court: { minX: 389, maxX: 409, minZ: 386, maxZ: 412 },
  warehouses: [
    { minX: 214, maxX: 254, minZ: 466, maxZ: 490, height: 8 },
    { minX: 262, maxX: 296, minZ: 466, maxZ: 490, height: 9 },
    { minX: 318, maxX: 358, minZ: 468, maxZ: 490, height: 8 },
    { minX: 370, maxX: 404, minZ: 434, maxZ: 490, height: 10 }
  ],
  /** Between the stadium and the Dreispitz: a street with trees and lawn verges; a green strip along Gundeli. */
  link: { z: 313, halfWidth: 4.5, minX: 190, maxX: 558 },
  verge: { minX: 190, maxX: 199, minZ: 318, maxZ: 496 }
} as const;
/**
 * A row of buildings between the street by the stadium and the freight railway, so the stadium
 * and the FHNW campus don't stand face to face across an empty strip: old brick freight sheds
 * turned into studios, offices and a few flats, broken by Oslo-Strasse.
 */
export type DreispitzRow = Box & { color: string; kind: "brick" | "office" | "flats" | "warehouse" };
export const DREISPITZ_ROW: readonly DreispitzRow[] = (() => {
  const out: DreispitzRow[] = [], minZ = 323, maxZ = 334;
  const widths = [18, 14, 22, 16, 12, 20, 15], heights = [10, 14, 9, 17, 12, 11, 15];
  const kinds = ["brick", "office", "brick", "flats", "office", "brick", "flats"] as const;
  const colors = { brick: ["#9c5a42", "#a8644a", "#8a4f3c"], office: ["#c9ced6", "#aab4c0", "#d8d2c4"], flats: ["#e0c89a", "#c98f6a", "#b9a6c4"] };
  let i = 0;
  for (const [from, to] of [[202, DREISPITZ.oslo.x - DREISPITZ.oslo.halfWidth - 2], [DREISPITZ.oslo.x + DREISPITZ.oslo.halfWidth + 2, 412]] as const) {
    let x = from;
    while (x < to - 8) {
      const w = Math.min(widths[i % 7]!, to - x), kind = kinds[i % 7]!;
      out.push({ minX: x, maxX: x + w, minZ, maxZ, height: heights[i % 7]!, kind, color: colors[kind][i % 3]! });
      x += w + (i % 3 === 2 ? 5 : 1.5); i++;
    }
  }
  return out;
})();
export const DREISPITZ_BUILDINGS: readonly Box[] = [
  { ...DREISPITZ.schaulager }, { ...DREISPITZ.helsinki },
  { ...DREISPITZ.transitlager, height: DREISPITZ.transitlager.height + DREISPITZ.transitlager.top },
  { ...DREISPITZ.kunsthaus }, ...DREISPITZ.warehouses, { ...DREISPITZ.tower },
  ...DREISPITZ_ROW.map(({ minX, maxX, minZ, maxZ, height }) => ({ minX, maxX, minZ, maxZ, height }))
];

/**
 * FHMM, after the new FHNW Campus Dreispitz, drawn from the sketch: a long, tall ten-storey bar in
 * the middle with a low five-storey bar of the same length along each side, stepping low–tall–low.
 * It stands in the Dreispitz west of Oslo-Strasse, its plaza and door on the north side facing
 * the freight railway, the Freilager-Platz behind it.
 */
const FX = 232, FZ = 350;
export const FHMM = {
  minX: FX,
  maxX: FX + 60,
  wing: { minX: FX, maxX: FX + 60, minZ: FZ + 6, maxZ: FZ + 12, storeys: storeys(5) },
  tall: { minZ: FZ + 12, maxZ: FZ + 21, storeys: storeys(10) },
  low: { minZ: FZ + 21, maxZ: FZ + 30, storeys: storeys(5) },
  /** The entrance, in the north facade of the low wing. */
  door: [FX + 30, FZ + 6] as const,
  plaza: { minX: FX - 6, maxX: FX + 66, minZ: FZ, maxZ: FZ + 6 }
} as const;
export const FHMM_LOW_HEIGHT = height(FHMM.low.storeys);
export const FHMM_HEIGHT = height(FHMM.tall.storeys);
export const FHMM_BLOCKS: readonly Box[] = [
  { minX: FHMM.minX, maxX: FHMM.maxX, minZ: FHMM.tall.minZ, maxZ: FHMM.tall.maxZ, height: FHMM_HEIGHT },
  { minX: FHMM.minX, maxX: FHMM.maxX, minZ: FHMM.low.minZ, maxZ: FHMM.low.maxZ, height: FHMM_LOW_HEIGHT },
  { minX: FHMM.wing.minX, maxX: FHMM.wing.maxX, minZ: FHMM.wing.minZ, maxZ: FHMM.wing.maxZ, height: height(FHMM.wing.storeys) }
];

/**
 * AI CASINO, after Grand Casino Basel: a tall, nearly cubic block whose facades are a grid of red
 * glass panels that glow at night, an LED band wrapped round it a third of the way up, and a flat
 * canopy over the entrance. As the real one stands out on Flughafenstrasse by the French border,
 * it stands west of the Novartis Campus, facing west over its forecourt and car park.
 * `width` runs along the facade (north–south), `depth` away from it (east).
 */
const CASINO_C = [-402, -500] as const, CASINO_D = 22, CASINO_FRONT = CASINO_C[0] - CASINO_D / 2;
export const CASINO = {
  center: CASINO_C,
  width: 26,
  depth: CASINO_D,
  height: 21,
  storeys: 6,
  band: { y: 6.6, height: 1.3 },
  canopy: { minX: CASINO_FRONT - 4.5, maxX: CASINO_FRONT, minZ: CASINO_C[1] - 4, maxZ: CASINO_C[1] + 4, height: 4.2 },
  door: [CASINO_FRONT, CASINO_C[1]] as const,
  /** The forecourt and car park in front of it, out to Flughafenstrasse. */
  forecourt: { minX: CASINO_FRONT - 36, maxX: CASINO_C[0] + CASINO_D / 2 + 14, minZ: CASINO_C[1] - 36, maxZ: CASINO_C[1] + 36 },
  road: { x: CASINO_FRONT - 42, halfWidth: 5 }
} as const;

/**
 * Round the casino in the west of St. Johann, so it sits in the city rather than in a gap: an
 * avenue with trees between it and the Novartis Campus, industry north of it out towards the
 * airport and the border, and Kannenfeldpark to the south with its paths, pond and old trees.
 */
export const ST_JOHANN = {
  area: { minX: CASINO.road.x + CASINO.road.halfWidth, maxX: -293, minZ: -612, maxZ: -408 },
  avenue: { x: -305, halfWidth: 4 },
  street: { z: -541, halfWidth: 3.5 },
  park: { minX: -446, maxX: -312, minZ: -462, maxZ: -410, pond: { x: -370, z: -436, r: 7 } },
  /** North of the casino, between it and the Novartis Campus: offices and workshops round a yard. */
  business: { minX: -386, maxX: -313, minZ: -606, maxZ: -548 }
} as const;

/** Old-town landmarks, simplified: the Münster above the river, the red Rathaus by the Marktplatz, the station. */
/**
 * The Münster on its hill above the Rhine: the nave east–west, the two west towers (Georg and
 * Martin) facing the Münsterplatz, the round choir at the east end, the Pfalz terrace behind it
 * over the river and the cloister on its south side.
 */
export const MUENSTER = { minX: 16, maxX: 50, minZ: -33, maxZ: -20, height: 14, towers: 32 } as const;
/** The Münsterplatz west of the Münster: gravel under chestnut trees, the Pisoni fountain in its south-west corner. */
export const MUENSTERPLATZ = { minX: -12, maxX: MUENSTER.minX, minZ: -30, maxZ: NORTH_EDGE, fountain: { x: -8, z: -13.5 } } as const;
export const PFALZ = { minX: MUENSTER.minX, maxX: MUENSTER.maxX + 2, minZ: -36.5, maxZ: MUENSTER.minZ } as const;
export const KREUZGANG = { minX: 30, maxX: 50, minZ: MUENSTER.maxZ + 1, maxZ: NORTH_EDGE - 1, height: 6 } as const;
/**
 * The Marktplatz down in the Birsig valley: a long square, the red Rathaus with its tower along
 * its east side facing west, Globus on the west side, market stalls under awnings on the square,
 * the trams crossing its south end; Eisengasse leaves past the Rathaus for the Mittlere Brücke.
 */
export const MARKTPLATZ = { minX: -78, maxX: -38, minZ: -40, maxZ: NORTH_EDGE } as const;
export const RATHAUS = { minX: -38, maxX: -27.5, minZ: -38, maxZ: -12, height: 15 } as const;
export const GLOBUS = { minX: -92, maxX: -79, minZ: -46, maxZ: -12, height: 17 } as const;
export const STATION = { minX: -4, maxX: 66, minZ: 162, maxZ: 180, height: 15 } as const;
/**
 * Between the Old Town and the station, as in Basel: the Barfüsserplatz at the foot of the Old
 * Town with the Barfüsserkirche on its west side, Steinenberg running along it east to the
 * Aeschengraben, and the station street (Elisabethenstrasse) from there straight down to the
 * Centralbahnplatz, lined with shops, a tram running its length.
 */
export const STEINENBERG = { z: 106, minX: -100, maxX: 56, halfWidth: 4, pavement: 2.2 } as const;
export const BARFI = {
  plaza: { minX: -36, maxX: 12, minZ: 84, maxZ: STEINENBERG.z - STEINENBERG.halfWidth - STEINENBERG.pavement },
  church: { minX: -80, maxX: -44, minZ: 85, maxZ: 98, height: 13 }
} as const;
export const BAHNHOFSTRASSE = { x: 20, halfWidth: 4, pavement: 2.6, minZ: STEINENBERG.z + STEINENBERG.halfWidth, maxZ: STATION.minZ - 10 } as const;
/**
 * The Centralbahnplatz: open from the station's front all the way up to Steinenberg, no houses on
 * it; the tram stops are islands running straight at the station, one beside each line.
 */
export const CENTRALBAHNPLATZ = { minX: -14, maxX: 76, minZ: STEINENBERG.z + STEINENBERG.halfWidth + STEINENBERG.pavement, maxZ: STATION.minZ } as const;
export const TRAM_ISLANDS: readonly { x: number; minZ: number; maxZ: number; line: string }[] = [
  { x: BAHNHOFSTRASSE.x - 1.2 - 3.6, minZ: CENTRALBAHNPLATZ.minZ + 10, maxZ: STATION.minZ - 14, line: "11" },
  { x: 61.2 + 3.6, minZ: CENTRALBAHNPLATZ.minZ + 10, maxZ: STATION.minZ - 14, line: "15" }
];
/**
 * The rest of the tram terminus in front of the station: more tracks side by side between the
 * two lines, an island platform between each pair, and trams waiting on them.
 */
export const TRAM_TERMINUS = {
  tracks: [27, 35, 45, 53],
  islands: [22.9, 31, 40, 49, 57.1],
  minZ: CENTRALBAHNPLATZ.minZ + 6, maxZ: STATION.minZ - 14,
  waiting: [{ x: 27, z: 128, color: "#2f8f4e" }, { x: 45, z: 134, color: "#f2c94c" }, { x: 53, z: 126, color: "#2f8f4e" }]
} as const;

/**
 * Behind Basel SBB: the wide track field, platforms under long canopies with trains standing at
 * them, crossed by the Passerelle, the glass footbridge from the station hall to Gundeli.
 */
export const SBB_YARD = {
  minX: -70, maxX: 152, minZ: 200, maxZ: 252,
  platforms: [206, 218, 230, 242],
  passerelle: { x: 22, halfWidth: 6, height: 8, minZ: 178, maxZ: 258 }
} as const;
/**
 * Buses waiting on the Centralbahnplatz in front of the station, along its kerb: green BVB city
 * buses and the airport bus. [centre x, centre z]; each 12 m long, along x.
 */
export const BUSES: readonly { x: number; z: number; color: string; sign: string; alongZ?: boolean }[] = [
  { x: 2, z: STATION.minZ - 5, color: "#2f8f4e", sign: "30 Badischer Bahnhof" },
  { x: 32, z: STATION.minZ - 5, color: "#2f8f4e", sign: "36 Kleinhüningen" },
  { x: 46, z: STATION.minZ - 5, color: "#f4f2ec", sign: "50 EuroAirport" },
  { x: 122, z: -460, color: "#2f8f4e", sign: "36 Stücki" },
  // In front of the Badischer Bahnhof, along its forecourt, nose to tail north–south.
  { x: 237, z: -336, color: "#f4f2ec", sign: "30 Bahnhof SBB", alongZ: true },
  { x: 237, z: -320, color: "#2f8f4e", sign: "36 Schifflände", alongZ: true },
  { x: 237, z: -304, color: "#d0243a", sign: "SWEG Lörrach", alongZ: true }
];

/**
 * The Roche campus in Kleinbasel, upstream of the Wettsteinbrücke on the north bank, as it stands:
 * Bau 1 on the river side of Grenzacherstrasse, and the taller Bau 2 directly across the street on
 * the campus's northern edge, a little further east. Seen from the Rhine each is a stepped wedge:
 * a straight east end, and setbacks stepping down towards the old town in the west. White, with
 * horizontal window bands; lower white campus buildings round them. `steps` are the heights of
 * each setback, bottom up; each one is `setback` metres shorter at its west end.
 */
export const ROCHE = {
  area: { minX: 120, maxX: 218, minZ: -160, maxZ: -78 },
  towers: [
    { name: "Bau 1", minX: 128, maxX: 158, minZ: -101, maxZ: -86, steps: [30, 16, 12, 10, 8, 5], setback: 4 },
    { name: "Bau 2", minX: 158, maxX: 192, minZ: -144, maxZ: -122, steps: [34, 20, 16, 13, 10, 8], setback: 4 }
  ],
  buildings: [
    { minX: 164, maxX: 186, minZ: -99, maxZ: -87, h: 14 },
    { minX: 190, maxX: 214, minZ: -99, maxZ: -86, h: 20 },
    { minX: 124, maxX: 152, minZ: -140, maxZ: -122, h: 18 },
    { minX: 198, maxX: 216, minZ: -150, maxZ: -120, h: 26 },
    { minX: 124, maxX: 156, minZ: -158, maxZ: -146, h: 12 },
    { minX: 162, maxX: 192, minZ: -158, maxZ: -150, h: 10 }
  ]
} as const;
/**
 * Glass highrises: a low cluster behind the casino at the end of the street, kept below it in
 * scale, and single towers dotted round the rest of the city, as in Basel, so no one quarter
 * holds them all.
 */
export const HIGHRISES: readonly Box[] = [
  { minX: 304, maxX: 328, minZ: 18, maxZ: 42, height: 24 },
  // Round the city.
  { minX: -250, maxX: -230, minZ: -62, maxZ: -42, height: 44 },
  { minX: -302, maxX: -282, minZ: 40, maxZ: 60, height: 38 },
  { minX: -222, maxX: -202, minZ: 220, maxZ: 240, height: 46 },
  { minX: 250, maxX: 270, minZ: -202, maxZ: -182, height: 40 }
];

/**
 * Klybeck and Kleinhüningen, laid out after the map: up the Kleinbasel bank the Wiese runs into
 * the Rhine from the north-east. North of its mouth the harbour: the Westquai peninsula between
 * the Rhine and Hafenbecken 1 (the Hafenmuseum, Silo2, the Sandoase, the Dreiländereck pylon at
 * its tip, the Nordstern moored on the Rhine side), the east quay with cranes and containers, and
 * Hafenbecken 2 running east along the top of the map. South of the mouth Klybeckquai, the old
 * quay now used for container bars, with the marina's pontoon.
 */
export const WIESE = {
  path: [[-92, -450], [-50, -447], [-20, -447], [20, -447], [60, -443], [110, -441], [170, -441], [226, -443], [284, -448], [350, -458], [424, -466]] as const,
  half: 6
} as const;
export const WIESE_LINE = roadPath(WIESE.path, 2);
export function wieseDistance(x: number, z: number) {
  let best = Infinity;
  for (let i = 0; i < WIESE_LINE.length - 1; i++) {
    const [ax, az] = WIESE_LINE[i]!, [bx, bz] = WIESE_LINE[i + 1]!;
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
export const KLYBECK = {
  peninsula: { minX: -84, maxX: -62, minZ: -650, maxZ: -457 },
  basin1: { minX: -62, maxX: -40, minZ: -650, maxZ: -464 },
  eastQuay: { minX: -40, maxX: -26.4, minZ: -600, maxZ: -457 },
  basin2: { minX: -40, maxX: 72, minZ: -620, maxZ: -602 },
  suedquai: { minX: -26.4, maxX: 72, minZ: -602, maxZ: -594 },
  pylon: { x: -73, z: -610 },
  museum: { minX: -80, maxX: -66, minZ: -484, maxZ: -470, height: 7 },
  silo: { minX: -80, maxX: -66, minZ: -562, maxZ: -530, height: 30 },
  sandoase: { minX: -84, maxX: -64, minZ: -600, maxZ: -572 },
  cranes: [-500, -530],
  containers: { minX: -38, maxX: -28, minZ: -592, maxZ: -556 },
  ship: { x: -95, half: 3.8, minZ: -524, maxZ: -478 },
  quay: { minX: -83, maxX: -27, minZ: -443, maxZ: -330 },
  marina: { x: -95, minZ: -394, maxZ: -338 },
  /** The kHaus: the long old barracks block, crenellated towers at its ends, on the quay. */
  khaus: { minX: -44, maxX: -29, minZ: -421, maxZ: -350, height: 14 },
  /** Stone steps down into the Rhine for swimming, along the bank by the Wiese mouth. */
  steps: { minZ: -424, maxZ: -400, count: 6, tread: 1.2 }
} as const;
/**
 * Stücki Park, north-east past the Wiese along Hochbergerstrasse, with housing between it and the
 * Messe. After the real one: the shopping centre (Diener & Diener, 2009) long and low, green with
 * climbing plants on its Wiese side, white with window openings on the other, its two entrance
 * towers crowned by 15 m LED "bar code" screens; the forecourt at its south end with the bus.
 * Its entrance tower stands at the front, by the forecourt. Over the one street east of it Stücki
 * Park II's four white lab buildings stand in a row with lawns between; beyond them, on the east
 * side, the Technologiepark (Hochbergerstrasse 60 A–E): one long linear office building of five
 * linked houses.
 */
/**
 * The kHaus doesn't stand alone: a closed row of houses runs on from both its ends along the
 * quay, wall to wall, each a different width, height and colour, the way Kleinbasel's fronts do.
 */
const SHOPS_K = ["#7a3a2a", "#4a4f5c", "#8a4a32", "#2f6b4f"];
export type RowHouse = Box & { color: string; roof: string; alongX?: boolean; front?: "minX" | "maxX" | "minZ" | "maxZ"; shop?: string };
export const KHAUS_ROW: readonly RowHouse[] = (() => {
  const H = KLYBECK.khaus, out: RowHouse[] = [];
  const colors = ["#c98f6a", "#e0c89a", "#a8b8a0", "#d6a07a", "#b9a6c4", "#e8dcc4", "#9fb4c8"], roofs = ["#7a3a2a", "#4a4f5c", "#8a4a32"];
  const widths = [9, 7, 11, 8, 10, 7, 9, 12, 8], heights = [16, 13, 18, 15, 12, 17, 14, 19, 13];
  let i = 0;
  // North of the kHaus the row stops at Dreirosenstrasse.
  const northEnd = -429;
  for (let z = H.minZ; z > northEnd + 3; i++) { const w = Math.min(widths[i % 9]!, z - northEnd); out.push({ minX: H.minX + (i % 2) * 0.6, maxX: H.maxX, minZ: z - w, maxZ: z, height: heights[i % 9]!, color: colors[i % 7]!, roof: roofs[i % 3]!, front: "minX", shop: SHOPS_K[i % 4] }); z -= w; }
  for (let z = H.maxZ; z < KLYBECK.quay.maxZ - 1; i++) { const w = Math.min(widths[i % 9]!, KLYBECK.quay.maxZ - 1 - z); out.push({ minX: H.minX + (i % 2) * 0.6, maxX: H.maxX, minZ: z, maxZ: z + w, height: heights[i % 9]!, color: colors[i % 7]!, roof: roofs[i % 3]!, front: "minX", shop: SHOPS_K[i % 4] }); z += w; }
  // The wing round the corner, along the quay's south end towards the river: the block closes.
  const wingMinZ = KLYBECK.quay.maxZ - 13;
  for (let x = H.minX; x > -68; i++) { const w = Math.min(widths[i % 9]!, x + 68); out.push({ minX: x - w, maxX: x, minZ: wingMinZ + (i % 2) * 0.6, maxZ: KLYBECK.quay.maxZ - 0.5, height: heights[i % 9]!, color: colors[i % 7]!, roof: roofs[i % 3]!, alongX: true, front: "minZ", shop: SHOPS_K[i % 4] }); x -= w; }
  // And on south along Clarastrasse, wall to wall down to its first houses, with a short wing
  // back towards the river on the quay's end so the corner is built up too.
  for (let z = KLYBECK.quay.maxZ; z < -302.5; i++) { const w = Math.min(widths[i % 9]!, -302.5 - z); out.push({ minX: H.minX + 2, maxX: H.maxX + 2, minZ: z, maxZ: z + w, height: heights[i % 9]!, color: colors[i % 7]!, roof: roofs[i % 3]!, front: "maxX", shop: SHOPS_K[i % 4] }); z += w; }
  for (let x = H.minX + 2; x > H.minX - 20; i++) { const w = Math.min(widths[i % 9]!, x - (H.minX - 20)); out.push({ minX: x - w, maxX: x, minZ: KLYBECK.quay.maxZ + 0.5, maxZ: KLYBECK.quay.maxZ + 11, height: heights[i % 9]! - 2, color: colors[(i + 3) % 7]!, roof: roofs[i % 3]!, alongX: true }); x -= w; }
  // Behind that wing, down to the next houses: a row of low houses with shops on the ground floor.
  for (let x = H.minX + 2; x > H.minX - 20; i++) { const w = Math.min(widths[(i + 4) % 9]!, x - (H.minX - 20)); out.push({ minX: x - w, maxX: x, minZ: KLYBECK.quay.maxZ + 11, maxZ: -302.5, height: heights[(i + 2) % 9]! - 3, color: colors[(i + 5) % 7]!, roof: roofs[(i + 1) % 3]!, alongX: true, front: "maxZ", shop: ["#d0243a", "#2f6b9a", "#f28c1a", "#2f8f4e"][i % 4] }); x -= w; }
  // And one more row across the south side, facing the next street, to close the block.
  for (let x = H.maxX + 2; x > H.minX - 20; i++) { const w = Math.min(widths[(i + 2) % 9]!, x - (H.minX - 20)); out.push({ minX: x - w, maxX: x, minZ: -301.5, maxZ: -291.5, height: heights[(i + 5) % 9]!, color: colors[(i + 2) % 7]!, roof: roofs[i % 3]!, alongX: true, front: "maxZ", shop: i % 2 ? "#2f6b9a" : undefined }); x -= w; }
  return out.filter((b) => b.maxZ - b.minZ > 4 && b.maxX - b.minX > 4);
})();

/**
 * The Klybeck quarter between Clarastrasse and the street east of it, from the Wiese down
 * towards the Messe: Horburgpark in the middle (lawn, trees, paths, a playground), and round it
 * closed blocks of houses wall to wall, shops on their ground floors, green courtyards inside;
 * a cross street and a lane between them.
 */
export const KLYBECK_QUARTER = {
  area: { minX: -13.8, maxX: 53.8, minZ: -436, maxZ: -300 },
  park: { minX: -10, maxX: 21, minZ: -402, maxZ: -358 },
  street: { z: -351, halfWidth: 4 },
  lane: { x: 26, halfWidth: 3 },
  blocks: [
    { minX: -10, maxX: 21, minZ: -432, maxZ: -408 },
    { minX: 31, maxX: 51, minZ: -432, maxZ: -358 },
    { minX: -10, maxX: 21, minZ: -344, maxZ: -304 },
    { minX: 31, maxX: 51, minZ: -344, maxZ: -304 }
  ]
} as const;
const AWNINGS = ["#d0243a", "#2f6b9a", "#f28c1a", "#2f8f4e", "#7a4a8a", "#f2c94c"];
/** A closed block: houses wall to wall round its edge, `depth` deep, the corners filled by the long sides. */
export function perimeterBlock(b: { minX: number; maxX: number; minZ: number; maxZ: number }, depth: number, seed: number): RowHouse[] {
  const colors = ["#c98f6a", "#e0c89a", "#a8b8a0", "#d6a07a", "#b9a6c4", "#e8dcc4", "#9fb4c8", "#d8b07a"], roofs = ["#7a3a2a", "#4a4f5c", "#8a4a32"];
  const widths = [9, 7, 11, 8, 10, 7, 9, 12, 8], heights = [16, 13, 18, 15, 12, 17, 14, 19, 13];
  const out: RowHouse[] = [];
  let i = seed;
  const pick = () => ({ color: colors[i % 8]!, roof: roofs[i % 3]!, height: heights[i % 9]!, shop: i % 3 === 0 ? undefined : AWNINGS[i % 6] });
  for (const [z0, z1, front] of [[b.minZ, b.minZ + depth, "minZ"], [b.maxZ - depth, b.maxZ, "maxZ"]] as const)
    for (let x = b.minX; x < b.maxX - 2; i++) { const w = Math.min(widths[i % 9]!, b.maxX - x); out.push({ minX: x, maxX: x + w, minZ: z0, maxZ: z1, alongX: true, front, ...pick() }); x += w; }
  for (const [x0, x1, front] of [[b.minX, b.minX + depth, "minX"], [b.maxX - depth, b.maxX, "maxX"]] as const)
    for (let z = b.minZ + depth; z < b.maxZ - depth - 2; i++) { const w = Math.min(widths[i % 9]!, b.maxZ - depth - z); out.push({ minX: x0, maxX: x1, minZ: z, maxZ: z + w, front, ...pick() }); z += w; }
  return out.filter((h) => h.maxX - h.minX > 3.5 && h.maxZ - h.minZ > 3.5);
}
/** The patrician houses along the Münsterplatz's north side, above the Rhine (Augustinergasse). */
export const MUENSTER_ROW: readonly RowHouse[] = (() => {
  const out: RowHouse[] = [], colors = ["#efe2c8", "#e8c77a", "#c9d6b0", "#d8a5a0", "#b8cbe0", "#f0d9a0"];
  const widths = [6, 5, 7, 5.5, 6, 5.5];
  let x = MUENSTERPLATZ.minX, i = 0;
  while (x < MUENSTERPLATZ.maxX - 3) {
    const w = Math.min(widths[i % 6]!, MUENSTERPLATZ.maxX - x);
    out.push({ minX: x, maxX: x + w, minZ: -36.5, maxZ: MUENSTERPLATZ.minZ, height: 12 + (i % 3) * 1.5, color: colors[i % 6]!, roof: i % 2 ? "#8f3b2e" : "#7e3a30", alongX: true, front: "maxZ", shop: i % 3 === 1 ? AWNINGS[i % 6] : undefined });
    x += w; i++;
  }
  return out;
})();
/**
 * Along the promenade west of the Mittlere Brücke, in front of Claraplatz: a row of old narrow
 * houses with steep roofs, wall to wall, cafés and shops facing the river.
 */
export const CLARA_RIVER_ROW: readonly RowHouse[] = (() => {
  const out: RowHouse[] = [], colors = ["#c98f6a", "#e0c89a", "#a8b8a0", "#d6a07a", "#b9a6c4", "#e8dcc4", "#d8b07a"];
  const widths = [6, 5, 7, 5.5, 6.5, 5, 6], heights = [14, 12, 15, 13, 16, 12, 14];
  let i = 0;
  for (let x = -28.4; x > -57; i++) {
    const w = Math.min(widths[i % 7]!, x + 57);
    if (w > 3.5) out.push({ minX: x - w, maxX: x, minZ: -101.5, maxZ: -90 + (i % 2) * 0.5 - Math.max(0, -44 - x) * 0.35, height: heights[i % 7]!, color: colors[i % 7]!, roof: i % 3 ? "#7a3a2a" : "#8a4a32", alongX: true, front: "maxZ", shop: i % 2 ? AWNINGS[i % 6] : undefined });
    x -= w;
  }
  return out;
})();
/**
 * The Klybeck campus between the harbour road and the next street east: the old chemical works'
 * site, now offices and labs. A tall office tower at the harbour end, long lab blocks with ribbon
 * windows, old brick lab buildings kept from the works, a green in the middle with trees.
 */
export const KLYBECK_CAMPUS = {
  area: { minX: -15, maxX: 55, minZ: -593, maxZ: -464 },
  green: { minX: -10, maxX: 52, minZ: -534, maxZ: -514 },
  buildings: [
    { minX: -10, maxX: 6, minZ: -589, maxZ: -573, height: 50, kind: "office", color: "#c9ced6" },
    { minX: 15, maxX: 52, minZ: -589, maxZ: -577, height: 18, kind: "office", color: "#d8d2c4" },
    { minX: 15, maxX: 30, minZ: -570, maxZ: -560, height: 12, kind: "brick", color: "#9a5a44" },
    { minX: -10, maxX: 9, minZ: -563, maxZ: -542, height: 14, kind: "brick", color: "#8a4e3c" },
    { minX: 21, maxX: 52, minZ: -555, maxZ: -541, height: 24, kind: "office", color: "#b9c4cc" },
    { minX: -10, maxX: 11, minZ: -506, maxZ: -488, height: 28, kind: "office", color: "#e6e8ea" },
    { minX: 19, maxX: 33, minZ: -505, maxZ: -485, height: 13, kind: "brick", color: "#a86a4e" },
    { minX: 41, maxX: 52, minZ: -508, maxZ: -482, height: 34, kind: "office", color: "#c9ced6" },
    { minX: -10, maxX: 20, minZ: -478, maxZ: -466, height: 16, kind: "office", color: "#d8d2c4" },
    { minX: 28, maxX: 52, minZ: -477, maxZ: -466, height: 12, kind: "brick", color: "#9a5a44" }
  ] as readonly DreispitzRow[]
} as const;
/**
 * St. Alban, the old town east of the Wettsteinbrücke: a wall-to-wall row of narrow old houses
 * along the Rhine promenade, the main street carried on as an old lane to the railway, and closed
 * blocks of old houses with steep roofs either side of it, shops on their ground floors.
 */
export const ST_ALBAN = {
  area: { minX: 64, maxX: 268, minZ: -60, maxZ: 14 },
  /** Where the crooked old houses stand, behind the river row. */
  quarter: { minX: 116, maxX: 268, minZ: -27.5, maxZ: 13 },
  /** Its lanes, crooked, crossing each other at odd angles: the main street carried on to the
   *  railway, and alleys between it and the river row. */
  lanes: [
    [[112, 0], [150, -4], [190, 2], [230, -3], [272, 1]],
    [[122, -28], [138, -13], [150, 13]],
    [[166, -28], [176, -11], [171, 13]],
    [[198, -28], [211, -14], [222, 13]],
    [[238, -28], [249, -9], [261, 13]],
    [[138, -13], [176, -18], [211, -14], [249, -20], [268, -17]]
  ] as readonly (readonly (readonly [number, number])[])[],
  laneHalf: 2.6
} as const;
export const ST_ALBAN_ROWS: readonly RowHouse[] = (() => {
  const out: RowHouse[] = [], colors = ["#c98f6a", "#e0c89a", "#a8b8a0", "#d6a07a", "#b9a6c4", "#e8dcc4", "#d8b07a", "#9fb4c8"];
  const widths = [6, 5, 7, 5.5, 6.5, 5, 6, 7.5], heights = [14, 12, 16, 13, 15, 12, 17, 13], roofs = ["#7a3a2a", "#8a4a32", "#8f3b2e"];
  let i = 0;
  const row = (x0: number, x1: number, z0: (x: number) => number, depth: number, front: "minZ" | "maxZ") => {
    for (let x = x0; x < x1 - 3; i++) {
      const w = Math.min(widths[i % 8]!, x1 - x), z = z0(x + w / 2) + ((i * 3) % 4) * 0.25;
      out.push({ minX: x, maxX: x + w, minZ: z, maxZ: z + depth, height: heights[i % 8]!, color: colors[i % 8]!, roof: roofs[i % 3]!, alongX: true, front, shop: i % 3 === 1 ? AWNINGS[i % 6] : undefined });
      x += w;
    }
  };
  // Along the promenade, facing the river.
  row(66, 268, (x) => riverZ(x) + RHINE.width / 2 + PROMENADE + 1.2, 11, "minZ");
  // Along the main street's east end, both sides.
  row(66, 112, () => -21.4, 11.8, "maxZ");
  row(73, 112, () => 9.6, 11.8, "minZ");
  return out.filter((h) => h.maxX - h.minX > 3.5 && h.maxZ - h.minZ > 3.5);
})();
export const KLYBECK_ROWS: readonly RowHouse[] = KLYBECK_QUARTER.blocks.flatMap((b, i) => perimeterBlock(b, 10, i * 5));

/**
 * The Novartis Campus, up the Grossbasel bank in St. Johann opposite Klybeck: a grid of
 * buildings by different architects either side of Fabrikstrasse, the tree-lined spine parallel
 * to the Rhine, entered at its south end through the Main Gate. On the river side SANAA's
 * transparent glass block at the entrance, Diener & Diener's Forum 3 with its coloured glass
 * panels, Gehry's sculpted glass building, and the round Novartis Pavillon with its LED skin near
 * the river park; on the other side Moneo, Chipperfield's colonnade, Ando's concrete, Forum 1 round
 * its birch grove, the 503 high-rise and labs. A park runs along the Rhine.
 */
export const NOVARTIS = {
  area: { minX: -292, maxX: -126, minZ: -642, maxZ: -446 },
  spine: { x: -206, halfWidth: 7 },
  park: { minX: -152, maxX: -126, minZ: -642, maxZ: -446 },
  gate: { z: -450 },
  sanaa: { minX: -192, maxX: -160, minZ: -478, maxZ: -460, height: 20 },
  forum3: { minX: -194, maxX: -160, minZ: -518, maxZ: -490, height: 20 },
  gehry: { minX: -194, maxX: -158, minZ: -566, maxZ: -530, height: 24 },
  pavillon: { x: -176, z: -604, r: 15, height: 6 },
  moneo: { minX: -240, maxX: -216, minZ: -482, maxZ: -460, height: 22 },
  chipperfield: { minX: -240, maxX: -216, minZ: -520, maxZ: -494, height: 22 },
  ando: { minX: -240, maxX: -216, minZ: -554, maxZ: -532, height: 10 },
  forum1: { minX: -284, maxX: -250, minZ: -520, maxZ: -460, height: 18, wing: 9 },
  tower: { minX: -280, maxX: -258, minZ: -562, maxZ: -538, height: 64 },
  labs: [
    { minX: -284, maxX: -248, minZ: -630, maxZ: -578, height: 22 },
    { minX: -240, maxX: -216, minZ: -630, maxZ: -570, height: 22 }
  ]
} as const;
export const NOVARTIS_BUILDINGS: readonly Box[] = (() => {
  const N = NOVARTIS, F = N.forum1;
  const b = (r: { minX: number; maxX: number; minZ: number; maxZ: number; height: number }): Box => ({ minX: r.minX, maxX: r.maxX, minZ: r.minZ, maxZ: r.maxZ, height: r.height });
  return [b(N.sanaa), b(N.forum3), b(N.gehry), b(N.moneo), b(N.chipperfield), b(N.ando), b(N.tower), ...N.labs.map(b),
    { minX: F.minX, maxX: F.maxX, minZ: F.minZ, maxZ: F.minZ + F.wing, height: F.height }, { minX: F.minX, maxX: F.maxX, minZ: F.maxZ - F.wing, maxZ: F.maxZ, height: F.height },
    { minX: F.minX, maxX: F.minX + F.wing, minZ: F.minZ + F.wing, maxZ: F.maxZ - F.wing, height: F.height }, { minX: F.maxX - F.wing, maxX: F.maxX, minZ: F.minZ + F.wing, maxZ: F.maxZ - F.wing, height: F.height },
    { minX: N.pavillon.x - N.pavillon.r, maxX: N.pavillon.x + N.pavillon.r, minZ: N.pavillon.z - N.pavillon.r, maxZ: N.pavillon.z + N.pavillon.r, height: N.pavillon.height }];
})();

export const STUECKI = {
  campus: { minX: 99, maxX: 219, minZ: -594, maxZ: -452 },
  mall: { minX: 104, maxX: 144, minZ: -580, maxZ: -476, height: 12 },
  towers: [
    { minX: 100, maxX: 110, minZ: -498, maxZ: -486, height: 26 }
  ],
  square: { minX: 101, maxX: 146, minZ: -476, maxZ: -456 },
  street: { x: 151, halfWidth: 4, minZ: -594, maxZ: -452 }
} as const;
export const TECHPARK = {
  building: { minX: 198, maxX: 214, minZ: -586, maxZ: -466, height: 16 },
  houses: [-578, -554, -530, -506, -482],
  /** The four white lab buildings, between the street and the Technologiepark: their north edges. */
  labs: [-582, -552, -522, -492],
  lab: { minX: 160, maxX: 186, depth: 16, height: 16 }
} as const;

/**
 * Messe Basel round the Messeplatz, laid out from the swisstopo aerial photo (north is -z):
 * Halle 1, long and north–south, whose newer south part bridges over the square round the round
 * "City Lounge" opening above the tram stop; the Rundhofhalle to its east, square round a round
 * courtyard, with the Messe clock tower on the square; the slim dark Messeturm at the square's
 * south-west corner by Clarastrasse; and the round Musical Theater to the south-east.
 */
export const MESSE = {
  plaza: { minX: 67, maxX: 140, minZ: -266, maxZ: -226 },
  hall1: { minX: 86, maxX: 140, minZ: -336, maxZ: -268, height: 20 },
  /** Halle 1's upper storeys over the square, and the City Lounge opening through them. */
  bridge: { minX: 70, maxX: 140, minZ: -268, maxZ: -234, bottom: 11, top: 20 },
  lounge: { x: 98, z: -251, r: 9 },
  rundhof: { minX: 148, maxX: 198, minZ: -334, maxZ: -280, height: 14, court: 13 },
  clock: { minX: 148, maxX: 152, minZ: -277, maxZ: -273, height: 32 },
  tower: { minX: 67, maxX: 79, minZ: -224, maxZ: -210, height: 50 },
  theater: { x: 172, z: -240, r: 12, height: 12 }
} as const;

/**
 * St. Jakob-Park, FC Basel's stadium, across the tracks east of Gundeli (as in Basel, out past
 * the quarter's grid), close enough in to be seen: a rectangular
 * bowl of stands round the pitch under a roof, wrapped in a facade that glows red and blue.
 */
export const STADIUM = { minX: 440, maxX: 532, minZ: 228, maxZ: 304, height: 22, pitch: { minX: 462, maxX: 510, minZ: 250, maxZ: 282 } } as const;

/**
 * Roundabouts where streets meet, after Basel's squares: Claraplatz up from the Mittlere Brücke,
 * Wettsteinplatz at the Kleinbasel end of the Wettstein bridge, and Aeschenplatz on the way to the
 * station. Trams cross straight over their low green islands, as Basel's do.
 */
export const ROUNDABOUT = { r: 8, island: 3.2, pavement: 2.4 } as const;
export const ROUNDABOUTS: readonly { name: string; x: number; z: number }[] = [
  { name: "Claraplatz", x: -20, z: -108 },
  { name: "Wettsteinplatz", x: 60, z: -108 },
  { name: "Aeschenplatz", x: 60, z: 30 }
];

/**
 * Curving streets that join the straight ones: St. Jakobs-Strasse leaves Aeschenplatz and swings
 * down over the railway to the stadium's forecourt. Control points [x, z], smoothed into a curve.
 */
export const ROADS: readonly { name: string; points: readonly (readonly [number, number])[]; halfWidth: number; pavement: number }[] = [
  { name: "St. Jakobs-Strasse", points: [[60, 30], [71, 43], [78, 62], [88, 86], [106, 112], [136, 134], [170, 148], [204, 158], [224, 170], [230, 186], [236, 199], [246, 208], [260, 214], [280, 217], [320, 218], [380, 219], [436, 224]], halfWidth: 4, pavement: 2.2 }
];

/** A road's centre line as points about `step` metres apart (a Catmull-Rom curve through its control points). */
export function roadPath(points: readonly (readonly [number, number])[], step = 2): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]!, p1 = points[i]!, p2 = points[i + 1]!, p3 = points[Math.min(points.length - 1, i + 2)]!;
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push([points.at(-1)![0], points.at(-1)![1]]);
  return out;
}

/** The St. Jakob-Turm: the slim glass tower beside the stadium, at its north-east corner. */
export const STADIUM_TOWER = { minX: 536, maxX: 548, minZ: 214, maxZ: 228, height: 36 } as const;

/**
 * The Kasernenareal: where the Kleinbasel street ends west of Claraplatz, a park with lawns,
 * trees round its edge, paths crossing it and a pond, running down towards the Rhine.
 */
export const KASERNE = { minX: -67, maxX: -54, minZ: -176, maxZ: -113, pond: { x: -60.5, z: -158, r: 4 } } as const;
export const KASERNE_TREES: readonly (readonly [number, number])[] = (() => {
  const out: [number, number][] = [];
  const midX = -60, midZ = (KASERNE.minZ + KASERNE.maxZ) / 2;
  for (let x = KASERNE.minX + 3; x <= KASERNE.maxX - 3; x += 5.5) for (let z = KASERNE.minZ + 3; z <= KASERNE.maxZ - 3; z += 6) {
    const edge = x < KASERNE.minX + 5 || x > KASERNE.maxX - 5 || z < KASERNE.minZ + 5 || z > KASERNE.maxZ - 5;
    const onPath = Math.abs(x - midX) < 3 || Math.abs(z - midZ) < 3;
    const inPond = Math.hypot(x - KASERNE.pond.x, z - KASERNE.pond.z) < KASERNE.pond.r + 2.5;
    // Trees round the edge, a loose scatter inside.
    if (!onPath && !inPond && (edge || (Math.round(x * 7 + z * 3) % 3 === 0))) out.push([x, z]);
  }
  return out;
})();

/**
 * Clarastrasse, Kleinbasel's shopping street, north from Claraplatz: an unbroken row of shops on
 * each side, like Freie Strasse across the river. Laid out along the street (x = metres north of
 * CLARA.from, z = across it, west row −, east row +) and turned into place by the renderer.
 */
export const CLARA = { x: -20, from: -164, length: 140, setback: 12.4 } as const;
/**
 * Claraplatz: four department stores open the Clarastrasse, two either side between the
 * Kleinbasel street and the shop rows, a lane between each pair; glass ground floors, bands of
 * windows, a set-back top floor and a lit sign. Trees and benches on the wide pavement before them.
 */
export const CLARA_STORES: readonly (Box & { color: string; sign: string; side: -1 | 1 })[] = [
  { minX: -52, maxX: -31.4, minZ: -138, maxZ: -116, height: 24, color: "#e6dccb", sign: "#d0243a", side: -1 },
  { minX: -52, maxX: -31.4, minZ: -162, maxZ: -142, height: 28, color: "#c9cfd6", sign: "#2f6b9a", side: -1 },
  { minX: -8.6, maxX: 12, minZ: -138, maxZ: -116, height: 26, color: "#d8c4a6", sign: "#f28c1a", side: 1 },
  { minX: -8.6, maxX: 12, minZ: -162, maxZ: -142, height: 22, color: "#e8e2d6", sign: "#2b2c33", side: 1 }
];
const SHOPS = ["MODE", "SCHUHE", "BÄCKEREI", "KAFFEE", "BLUMEN", "BÜCHER", "UHREN", "APOTHEKE", "VELO", "PIZZA", "KIOSK", "OPTIKER", "SPIELWAREN", "CONFISERIE", "MUSIK", "SPORT", "GLACE", "DELI", "PAPETERIE", "FOTO"];
export const CLARA_ROWS: readonly Building[] = (() => {
  const out: Building[] = [];
  let shop = 0;
  for (const side of [-1, 1] as const) {
    let x = 0, i = side > 0 ? 3 : 0;
    while (x < CLARA.length) {
      // A side lane every few houses.
      if (i % 6 === 5) { x += 7; i++; continue; }
      const w = 12 + ((i * 7 + (side > 0 ? 3 : 0)) % 4) * 2.5;
      if (x + w > CLARA.length) break;
      const style = ((i * 5 + side) % 3 === 0 ? 1 : 0) as Building["style"];
      out.push({ x: x + w / 2, z: side * CLARA.setback, w: w - 0.4, d: 12, h: 13 + ((i * 3) % 4) * 2, front: side < 0 ? "south" : "north", style, shop: SHOPS[shop++ % SHOPS.length] });
      x += w; i++;
    }
  }
  return out;
})();
/** A Clarastrasse building's footprint in the world: the street runs north (−z), across is ±x. */
export const claraWorld = (b: Building): Box => box(CLARA.x + b.z, CLARA.from - b.x, b.d, b.w, b.h);

/** The Old Town quarter south-west of the Marktplatz (see altstadt.ts): the city fill stays out of it. */
export const ALTSTADT = { minX: -164, maxX: -6, minZ: 14, maxZ: 98 } as const;
/**
 * The old town's west, where FHMM stood before it moved to the Dreispitz: Petersplatz, a big
 * square of trees with the university's Kollegienhaus on its west side and the Peterskirche on
 * its east, and Spalenvorstadt running out west to the Spalentor, the old city gate.
 */
export const PETERSPLATZ = { minX: -146, maxX: -118, minZ: 20, maxZ: 41 } as const;
export const PETERSKIRCHE = { minX: -110, maxX: -98, minZ: 20, maxZ: 36, height: 12 } as const;
export const KOLLEGIENHAUS = { minX: -162, maxX: -152, minZ: 18, maxZ: 48, height: 14 } as const;
export const SPALENTOR = { minX: -156, maxX: -148, minZ: 51, maxZ: 60, height: 22 } as const;

/**
 * The Badischer Bahnhof, north-east of Messeplatz as in the aerial photo: the long sandstone
 * station building facing west onto its forecourt, the clock tower at its front, a taller central
 * hall, and the tracks behind it running north under platform canopies. A block of the city and
 * Schwarzwaldallee lie between it and Messeplatz; tram 15 ends in front of it on that street.
 */
export const BADISCHER = {
  /** Schwarzwaldallee: the street in front of the station, north from the Kleinbasel street. */
  street: { x: 226, halfWidth: 4, pavement: 2.2, minZ: -650, maxZ: -112 },
  forecourt: { minX: 232.2, maxX: 250, minZ: -372, maxZ: -292 },
  building: { minX: 250, maxX: 266, minZ: -372, maxZ: -292, height: 12 },
  hall: { minX: 248, maxX: 270, minZ: -344, maxZ: -322, height: 18 },
  tower: { minX: 240, maxX: 247, minZ: -358, maxZ: -351, height: 34 },
  /** The platforms: one along the station, an island between the two tracks. */
  platforms: [{ minX: 271, maxX: 278.5 }, { minX: 289.6, maxX: 293.4 }]
} as const;

/**
 * The railway north–south through Kleinbasel: two tracks from the top of the map past the
 * Badischer Bahnhof's east side, over the Kleinbasel street on a bridge, across the Rhine on a
 * steel truss bridge, then curving west at the junction to merge into the main line's two tracks
 * and run on into Basel SBB. No dead ends: every track ends at the map's edge or joins another.
 */
export const RAIL_NS = { tracks: [281, 287], minX: 277, maxX: 291, minZ: MAP.minZ, maxZ: 155, deck: 1.8, junction: { x: 246, z: 155 } } as const;
/** Where the north–south line crosses the Kleinbasel street, on a bridge this high. */
export const RAIL_STREET_BRIDGE = { z: -108, half: 9, height: 6, ramp: 30 } as const;

type Pt = readonly [number, number];
/** A quarter circle from the north–south track at x down and round to the main line, heading west. */
function junctionCurve(x: number): Pt[] {
  const { x: cx, z: cz } = RAIL_NS.junction, r = x - cx;
  return Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * (Math.PI / 2); return [cx + Math.cos(a) * r, cz + Math.sin(a) * r] as const; });
}
const polyLength = (pts: readonly Pt[]) => pts.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - pts[i]![0], p[1] - pts[i]![1]), 0);

/** The SBB's station tracks fan into the main line through a diagonal ladder of switches at each end. */
export const SBB_LADDERS = { west: { x: -200, run: 130 }, east: { x: 222, run: 70 }, rise: 54 } as const;
export const SBB_TRACKS: readonly number[] = [206, 218, 230, 242].flatMap((p) => [p - 3.6, p + 3.6]);
const ladderX = (side: "west" | "east", z: number) => {
  const L = SBB_LADDERS[side], t = (z - RAILWAY.tracks[1]) / SBB_LADDERS.rise;
  return side === "west" ? L.x + L.run * t : L.x - L.run * t;
};

/** Every ground-level track as a polyline: the main line, the station tracks and ladders, the junction. */
export const RAIL_PATHS: readonly (readonly Pt[])[] = [
  ...RAILWAY.tracks.map((z) => [[MAP.minX, z], [MAP.maxX, z]] as const),
  ...SBB_TRACKS.map((z) => [[ladderX("west", z), z], [ladderX("east", z), z]] as const),
  [[SBB_LADDERS.west.x, RAILWAY.tracks[1]], [ladderX("west", SBB_TRACKS.at(-1)!), SBB_TRACKS.at(-1)!]],
  [[SBB_LADDERS.east.x, RAILWAY.tracks[1]], [ladderX("east", SBB_TRACKS.at(-1)!), SBB_TRACKS.at(-1)!]],
  ...RAIL_NS.tracks.map((x) => junctionCurve(x))
];

/** Where through trains stop at Basel SBB (under the train shed) and run on to. */
const SBB_STOP_X = 31, SBB_END_X = -60;
const S6: Pt[] = [[281, MAP.minZ + 8], [281, RAIL_NS.maxZ], ...junctionCurve(281).slice(1), [SBB_END_X, RAILWAY.tracks[0]]];
const RE: Pt[] = [[SBB_END_X, RAILWAY.tracks[1]], ...junctionCurve(287).reverse(), [287, MAP.minZ + 8]];
const BADISCHER_Z = -332;
export const TRAINS: readonly TramRoute[] = [
  { name: "S6", route: S6, color: "#f1f1ec", offset: 0,
    stops: [{ name: "Riehen", at: 34 }, { name: "Basel Badischer Bahnhof", at: BADISCHER_Z - (MAP.minZ + 8) }, { name: "Basel SBB", at: polyLength(S6) - (SBB_STOP_X - SBB_END_X) }] },
  { name: "RE", route: RE, color: "#f1f1ec", offset: 37,
    stops: [{ name: "Basel SBB", at: SBB_STOP_X - SBB_END_X }, { name: "Basel Badischer Bahnhof", at: polyLength(RE) - (BADISCHER_Z - (MAP.minZ + 8)) }, { name: "Freiburg", at: polyLength(RE) - 34 }] }
];
/** Height of a road surface: on the ground, rising onto a bridge (6.2 m) where it crosses the railway. */
export function roadHeight(z: number) {
  const out = Math.max(RAILWAY.minZ - 2 - z, 0, z - RAILWAY.maxZ - 2);
  return 0.03 + 6.2 * Math.min(1, Math.max(0, 1 - out / 24));
}

/** How high the rails run: on the ground; up on a bridge over the Kleinbasel street; over the Rhine. */
export function railHeight(z: number) {
  const fromBank = Math.abs(z - riverZ((RAIL_NS.minX + RAIL_NS.maxX) / 2)) - (RHINE.width / 2 + PROMENADE);
  const river = RAIL_NS.deck * Math.min(1, Math.max(0, 1 - fromBank / 40));
  const B = RAIL_STREET_BRIDGE, street = B.height * Math.min(1, Math.max(0, 1 - (Math.abs(z - B.z) - B.half) / B.ramp));
  return Math.max(river, street);
}

/**
 * The Gundeldinger Quartier ("Gundeli"), behind the SBB station across the tracks: Basel's
 * nineteenth-century grid, straight streets crossing at right angles and closed blocks of
 * four- and five-storey houses round green courtyards, just past the track field. Street centre
 * lines at GUNDELI.x and .z.
 */
export const GUNDELI = { x: [-24, 28, 80, 132, 184], z: [264, 308, 352, 396, 440], half: 5, depth: 11 } as const;
/** The blocks between the streets, each [minX, maxX, minZ, maxZ]. */
export const GUNDELI_BLOCKS: readonly { minX: number; maxX: number; minZ: number; maxZ: number }[] = GUNDELI.x.slice(0, -1).flatMap((x0, i) =>
  GUNDELI.z.slice(0, -1).map((z0, j) => ({ minX: x0 + GUNDELI.half, maxX: GUNDELI.x[i + 1]! - GUNDELI.half, minZ: z0 + GUNDELI.half, maxZ: GUNDELI.z[j + 1]! - GUNDELI.half })));
/** Every Gundeli street as a rectangle. */
export const GUNDELI_STREETS: readonly { minX: number; maxX: number; minZ: number; maxZ: number }[] = [
  ...GUNDELI.x.map((x) => ({ minX: x - GUNDELI.half, maxX: x + GUNDELI.half, minZ: GUNDELI.z[0]! - GUNDELI.half, maxZ: GUNDELI.z.at(-1)! + GUNDELI.half })),
  ...GUNDELI.z.map((z) => ({ minX: GUNDELI.x[0]! - GUNDELI.half, maxX: GUNDELI.x.at(-1)! + GUNDELI.half, minZ: z - GUNDELI.half, maxZ: z + GUNDELI.half }))
];

/** Trees in Gundeli's courtyards. */
export const GUNDELI_TREES: readonly (readonly [number, number])[] = GUNDELI_BLOCKS.flatMap((b, i) => {
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  return [[cx - 4, cz - 1.5], [cx + 4, cz + 1.5], ...(i % 2 ? [[cx, cz + 2] as [number, number]] : [])] as [number, number][];
});

/**
 * Zoo Basel, the "Zolli", as in Basel: a long, narrow green valley running south-west from near
 * the SBB, the Birsig stream winding down its length and the main path beside it, enclosures
 * strung along both sides under big old trees. Its shape is a centre line (`spine`) and a
 * half-width; everything inside is placed by distance along the line and offset across it
 * (positive: the south-east side, across the stream; negative: the north-west side, past the path).
 */
export const ZOO = {
  spine: [[-86, 282], [-166, 312], [-250, 352], [-330, 398], [-388, 436]] as readonly (readonly [number, number])[],
  half: 28,
  /** The entrance, in the fence on the forecourt side: metres along the line. */
  gate: 62,
  stream: { off: 5, from: 12 },
  path: { off: -3 },
  flamingos: { at: 26, off: 17, a: 9, b: 7 },
  elephants: { at: 70, off: -15, a: 13, b: 9 },
  elephantHouse: { at: 96, off: -17, w: 12, d: 8, height: 7 },
  savannah: { at: 140, off: 16, a: 22, b: 9 },
  monkeys: { at: 180, off: -17, w: 10, d: 9, height: 6 },
  lions: { at: 226, off: 16, a: 12, b: 8 },
  penguins: { at: 270, off: -15, a: 8, b: 6 },
  ducks: { at: 314, off: 14, a: 9, b: 7 }
} as const;
/** The zoo's centre line, smoothed. */
export const ZOO_LINE: readonly [number, number][] = roadPath(ZOO.spine, 2);
export const ZOO_LENGTH = ZOO_LINE.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - ZOO_LINE[i]![0], p[1] - ZOO_LINE[i]![1]), 0);

/** A point `at` metres along the zoo's line, `off` metres to its south-east side; and the line's angle there. */
export function zooPoint(at: number, off = 0): { x: number; z: number; angle: number } {
  let run = 0;
  for (let i = 0; i < ZOO_LINE.length - 1; i++) {
    const [ax, az] = ZOO_LINE[i]!, [bx, bz] = ZOO_LINE[i + 1]!, len = Math.hypot(bx - ax, bz - az);
    if (run + len >= at || i === ZOO_LINE.length - 2) {
      const t = Math.min(1, Math.max(0, (at - run) / len)), ux = (bx - ax) / len, uz = (bz - az) / len;
      // The south-east side: the tangent turned a quarter (the line runs west-south-west).
      return { x: ax + (bx - ax) * t + uz * off, z: az + (bz - az) * t - ux * off, angle: Math.atan2(uz, ux) };
    }
    run += len;
  }
  return { x: ZOO_LINE[0]![0], z: ZOO_LINE[0]![1], angle: 0 };
}

/** Where a point sits in the zoo's frame: metres along its line, offset across it (as zooPoint), and how far outside its edge (negative: inside). */
export function zooFrame(x: number, z: number): { at: number; off: number; outside: number } {
  let best = { at: 0, off: 0, d: Infinity }, run = 0;
  for (let i = 0; i < ZOO_LINE.length - 1; i++) {
    const [ax, az] = ZOO_LINE[i]!, [bx, bz] = ZOO_LINE[i + 1]!, len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
    const t = Math.max(0, Math.min(len, (x - ax) * ux + (z - az) * uz));
    const px = ax + ux * t, pz = az + uz * t, d = Math.hypot(x - px, z - pz);
    if (d < best.d) best = { at: run + t, off: (x - px) * uz - (z - pz) * ux, d };
    run += len;
  }
  return { at: best.at, off: best.off, outside: best.d - ZOO.half };
}

/** The zoo's two houses, as boxes round their footprints. */
const zooBuilding = (b: { at: number; off: number; w: number; d: number; height: number }) => {
  const p = zooPoint(b.at, b.off), r = Math.hypot(b.w, b.d) / 2;
  return { minX: p.x - r * 0.8, maxX: p.x + r * 0.8, minZ: p.z - r * 0.8, maxZ: p.z + r * 0.8, height: b.height };
};
export const ZOO_BUILDINGS: readonly Box[] = [zooBuilding(ZOO.elephantHouse), zooBuilding(ZOO.monkeys)];
/** The zoo's bounds. */
export const ZOO_BOUNDS = (() => {
  const xs = ZOO_LINE.map((p) => p[0]), zs = ZOO_LINE.map((p) => p[1]);
  return { minX: Math.min(...xs) - ZOO.half, maxX: Math.max(...xs) + ZOO.half, minZ: Math.min(...zs) - ZOO.half, maxZ: Math.max(...zs) + ZOO.half };
})();

/** The enclosures, as ellipses along the line: [centre, radius along, radius across]. */
export const ZOO_ENCLOSURES = (["flamingos", "elephants", "savannah", "lions", "penguins", "ducks"] as const).map((key) => {
  const e = ZOO[key], p = zooPoint(e.at, e.off);
  return { key, x: p.x, z: p.z, angle: p.angle, a: e.a, b: e.b };
});
const inEllipse = (e: (typeof ZOO_ENCLOSURES)[number], x: number, z: number, grow = 0) => {
  const c = Math.cos(e.angle), sn = Math.sin(e.angle), dx = x - e.x, dz = z - e.z;
  const u = dx * c + dz * sn, v = -dx * sn + dz * c;
  return (u / (e.a + grow)) ** 2 + (v / (e.b + grow)) ** 2 < 1;
};

/** Big old trees all through the zoo, leaving the stream, the path, the enclosures and houses clear; a few lone ones on the savannah. */
export const ZOO_TREES: readonly (readonly [number, number])[] = (() => {
  const out: [number, number][] = [];
  let n = 7;
  const B = ZOO_BOUNDS;
  for (let x = B.minX; x < B.maxX; x += 3.6) for (let z = B.minZ; z < B.maxZ; z += 3.6) {
    n = (n * 16807) % 2147483647;
    const jx = x + ((n >> 4) % 5) * 0.4 - 0.8, jz = z + ((n >> 9) % 5) * 0.4 - 0.8;
    const f = zooFrame(jx, jz);
    if (f.outside > -2.5 || f.at < 8 || f.at > ZOO_LENGTH - 4) continue;
    if (Math.abs(f.off - ZOO.path.off) < 2.8 || Math.abs(f.off - ZOO.stream.off) < 3.2) continue;
    if (ZOO_BUILDINGS.some((b) => jx > b.minX - 3 && jx < b.maxX + 3 && jz > b.minZ - 3 && jz < b.maxZ + 3)) continue;
    const savannah = ZOO_ENCLOSURES.find((e) => e.key === "savannah")!;
    if (inEllipse(savannah, jx, jz, -2)) { if (n % 11 === 0) out.push([jx, jz]); continue; }
    if (ZOO_ENCLOSURES.some((e) => inEllipse(e, jx, jz, 2))) continue;
    if (n % 5 !== 0) out.push([jx, jz]);
  }
  return out;
})();

export const ROCHE_HEIGHTS = ROCHE.towers.map((t) => t.steps.reduce((sum, h) => sum + h, 0));

export type Facing = "north" | "south";
export type Building = Readonly<{
  x: number; z: number; w: number; d: number; h: number;
  /** The face that looks onto the street. */
  front: Facing;
  /** 0 old-town house (plaster, shutters, tiled roof) · 1 modern block with balconies · 2 plain city block */
  style: 0 | 1 | 2;
  shop?: string;
}>;

const north = (x0: number, x1: number, h: number, style: Building["style"], shop?: string): Building =>
  ({ x: (x0 + x1) / 2, z: NORTH_EDGE - 6, w: x1 - x0, d: 12, h, front: "south", style, shop });
const south = (x0: number, x1: number, h: number, style: Building["style"], shop?: string): Building =>
  ({ x: (x0 + x1) / 2, z: SOUTH_EDGE + 6, w: x1 - x0, d: 12, h, front: "north", style, shop });
const block = (x: number, z: number, w: number, d: number, h: number, style: Building["style"], front: Facing = "south"): Building =>
  ({ x, z, w, d, h, front, style });

/** The houses along the main street. Gaps leave room for squares, the cross streets and the park. */
export const STREET_ROWS: readonly Building[] = [
  north(-180, -160, 15, 2),
  north(-150, -130, 13, 0, "APOTHEKE"),
  north(-120, -100, 16, 1),
  // Globus and the Marktplatz x −92 … −38, the Rathaus, the street to the Mittlere Brücke x −26.2 … −13.8,
  // the Münsterplatz and the Münster x −12 … 50.
  // The street to the Wettsteinbrücke x 53.8 … 66.2.
  south(-76, -56, 11, 0, "COPY SHOP"),
  south(-54, -36, 13, 2),
  // The park with the fountain: x −22 … −4.
  south(0, 18, 12, 1),
  south(20, 38, 10, 0, "KIOSK")
];

/** A few blocks behind the street, and Kleinbasel across the river. Few, big, simple. */
export const BACK_ROWS: readonly Building[] = [
  // St. Johann, west of the bend. (Between the street and the river stand the riverfront rows.)
  block(-170, -70, 22, 18, 24, 2),
  block(-142, -70, 20, 18, 16, 1),
  block(-168, -108, 20, 18, 21, 2),
  block(-140, -110, 16, 16, 14, 0),
  // Kleinbasel.
  block(-42, -124, 20, 18, 23, 2),
  block(6, -124, 22, 18, 19, 1),
  block(39, -124, 18, 18, 25, 2),
  block(92, -124, 24, 18, 21, 2),
  // South of the street, towards the station.
  block(-176, 70, 20, 16, 14, 2, "north")
];

export const PARK = { minX: -22, maxX: -4, minZ: SOUTH_EDGE, maxZ: SOUTH_EDGE + 16 } as const;
/** The park's stone fountain, one of Basel's many drinking fountains. */
export const FOUNTAIN = { x: -13, z: SOUTH_EDGE + 8, radius: 1.5 } as const;
export const PARK_TREES: readonly (readonly [number, number])[] = [[-19, SOUTH_EDGE + 3], [-7, SOUTH_EDGE + 3], [-19, SOUTH_EDGE + 13], [-7, SOUTH_EDGE + 13]];
export const BENCHES: readonly (readonly [number, number, number])[] = [[-13, SOUTH_EDGE + 12.4, Math.PI], [-13, SOUTH_EDGE + 3.6, 0]];

/** Street trees: along the quays and on the squares. [x, z] */
export const TREES: readonly (readonly [number, number])[] = [
  // Along the Grossbasel quay.
  [-150, -48], [-122, -48], [-94, -46], [-66, -46], [-8, -45], [44, -44], [88, -46], [126, -46], [168, -46],
  // Along the Kleinbasel quay.
  [-56, -80], [-32, -77], [10, -76], [40, -74], [80, -79], [120, -80],
  // Squares and side yards.
  [-96, -20], [62, -30], [126, -30],
  // South of the street, between the blocks and by the station.
  [-48, 30], [-14, 40], [10, 30], [30, 32], [46, 28], [64, 30], [100, 30], [124, 26],
  [-40, 66], [-10, 72], [80, 70], [110, 68], [130, 76], [170, 70],
  // Kleinbasel back streets and St. Johann.
  [-60, -140], [-14, -140], [62, -142], [-130, -138], [-180, -140], [-186, -40]
];

/** Streetlights along the main street: [x, z, rotation]. The arm points over the road. */
export const STREETLIGHTS: readonly (readonly [number, number, number])[] = [
  ...[-170, -146, -122, -98, -74, -46, -6, 26, 46, 76, 100].map((x) => [x, 7.8, 0] as const),
  ...[-158, -134, -110, -86, -62, -36, 0, 24, 48, 78, 102].map((x) => [x, -7.8, Math.PI] as const)
];

/** The tram runs the length of the main street and stops at the Marktplatz. */
/**
 * The tram lines and their stops (distance along the route). The main street's tram runs from
 * the Heuwaage past the Marktplatz to the Kunstmuseum. The others: over the Mittlere Brücke into Kleinbasel; from the station over the
 * Wettstein bridge; and two along Kleinbasel's riverside street past Roche.
 */
export const TRAM_LINES: readonly TramRoute[] = [
  { name: "3", route: [[-160, -1.7], [84, -1.7]], color: "#2f8f4e", offset: 0,
    stops: [{ name: "Heuwaage", at: 32 }, { name: "Marktplatz", at: 124 }, { name: "Kunstmuseum", at: 230 }] },
  { name: "8", route: [[-18.8, -14], [-18.8, -588]], color: "#2f8f4e", offset: 14,
    stops: [{ name: "Marktplatz", at: 14 }, { name: "Claraplatz", at: 150 }, { name: "Kleinhüningen", at: 520 }] },
  { name: "15", route: [[61.2, 148], [61.2, -347], [232, -347]], color: "#2f8f4e", offset: 40,
    stops: [{ name: "Bahnhof SBB", at: 14 }, { name: "Aeschenplatz", at: 118 }, { name: "Wettsteinplatz", at: 270 }, { name: "Messeplatz", at: 400 }, { name: "Badischer Bahnhof", at: 651 }] },
  { name: "11", route: [[-96, STEINENBERG.z - 1.4], [BAHNHOFSTRASSE.x - 1.2, STEINENBERG.z - 1.4], [BAHNHOFSTRASSE.x - 1.2, STATION.minZ - 12]], color: "#2f8f4e", offset: 22,
    stops: [{ name: "Theater", at: 18 }, { name: "Barfüsserplatz", at: 74 }, { name: "Bahnhof SBB", at: 144 }] },
  { name: "2", route: [[-20, -106.8], [400, -106.8]], color: "#2f8f4e", offset: 9,
    stops: [{ name: "Claraplatz", at: 14 }, { name: "Roche", at: 180 }, { name: "Solitude", at: 406 }] },
  { name: "1", route: [[-50, -109.2], [400, -109.2]], color: "#e0c232", offset: 63,
    stops: [{ name: "Rheingasse", at: 14 }, { name: "Roche", at: 210 }, { name: "Solitude", at: 436 }] }
];

const rowBox = (b: Building) => box(b.x, b.z, b.w, b.d, b.h);

/**
 * Industrial zones: a short row along Flughafenstrasse west of the casino, out towards the airport
 * and the border; the Wolf freight yard's sheds west of the St. Jakob stadium; and the sheds and depots
 * east of it. Halls in a grid with service roads between them.
 */
export const INDUSTRY = {
  flughafen: { minX: MAP.minX + 2, maxX: CASINO.road.x - CASINO.road.halfWidth - 3, minZ: MAP.minZ + 4, maxZ: -500 },
  wolf: { minX: 192, maxX: 226, minZ: 236, maxZ: 304 },
  stJakob: { minX: 424, maxX: 556, minZ: 324, maxZ: 496 }
} as const;
export type Hall = Box & { color: string; roof: "flat" | "shed" | "barrel"; dock: "minX" | "maxX" | "minZ" | "maxZ" };
/** Fills a zone with halls: columns across x and rows along z, a service road `lane` wide between them. */
function industrialZone(r: { minX: number; maxX: number; minZ: number; maxZ: number }, seed: number, dock: Hall["dock"]): Hall[] {
  const colors = ["#8c929c", "#9c958a", "#6f8296", "#a3876a", "#7d8a78", "#b0b4ba", "#8a6f66"], roofs = ["flat", "shed", "barrel", "flat"] as const;
  const xs = [30, 24, 36, 28, 22], zs = [26, 34, 22, 30, 38], heights = [9, 12, 8, 14, 10, 11];
  const out: Hall[] = [], lane = 8;
  let i = seed;
  for (let x = r.minX; x < r.maxX - 10; ) {
    const w = Math.min(xs[i % 5]!, r.maxX - x);
    for (let z = r.minZ; z < r.maxZ - 10; ) {
      const d = Math.min(zs[(i * 3) % 5]!, r.maxZ - z);
      if (w > 9 && d > 9) out.push({ minX: x, maxX: x + w, minZ: z, maxZ: z + d, height: heights[i % 6]!, color: colors[i % 7]!, roof: roofs[i % 4]!, dock });
      z += d + lane; i++;
    }
    x += w + lane;
  }
  return out;
}
/**
 * The St. Jakobshalle, the arena beside the stadium: a long, low hall under a deep flat roof, a
 * lit glass band round its foot, its entrance and forecourt facing west.
 */
export const ST_JAKOBSHALLE = { minX: 440, maxX: 520, minZ: 326, maxZ: 362, height: 15 } as const;
/**
 * South of the St. Jakobshalle, a quarter built like the Dreispitz: warehouses with murals and
 * solar roofs, brick sheds, small offices and a few flats, packed in loose rows with lanes of
 * 6–9 m between them both ways, each building a different size and set a little off its row.
 */
export const ST_JAKOB_QUARTER: readonly DreispitzRow[] = (() => {
  const Z = INDUSTRY.stJakob, out: DreispitzRow[] = [];
  const kinds = ["warehouse", "brick", "office", "brick", "warehouse", "flats", "brick", "office"] as const;
  const colors = { brick: ["#9a5a44", "#8a4e3c", "#a86a4e"], office: ["#c9ced6", "#d8d2c4", "#b9c4cc"], flats: ["#e0cfae", "#cdd6d0", "#e6c9b8"], warehouse: ["#8c929c", "#7d8794", "#9c958a"] } as const;
  const heights = { brick: [9, 11, 10], office: [16, 13, 19], flats: [14, 17, 15], warehouse: [8, 9, 10] } as const;
  const widths = [18, 13, 24, 15, 20, 11, 16, 26, 14], depths = [16, 13, 18, 14], gapsX = [6, 8, 7, 9, 6], gapsZ = [7, 8, 9];
  const rows: [number, number][] = [];
  for (let z = ST_JAKOBSHALLE.maxZ + 12, r = 0; z + 10 <= Z.maxZ - 2; r++) {
    const d = Math.min(depths[r % 4]!, Z.maxZ - 2 - z);
    rows.push([z, z + d]); z += d + gapsZ[r % 3]!;
  }
  // The strip east of the arena, too.
  rows.unshift([ST_JAKOBSHALLE.minZ + 2, ST_JAKOBSHALLE.maxZ - 4]);
  let i = 0;
  rows.forEach(([z0, z1], r) => {
    const startX = r === 0 ? ST_JAKOBSHALLE.maxX + 9 : Z.minX + 4 + (r % 3) * 3;
    for (let x = startX; x + 9 <= Z.maxX - 3; i++) {
      const w = Math.min(widths[(i * 4 + r) % 9]!, Z.maxX - 3 - x);
      if (w < 9) break;
      const kind = kinds[(i + r * 3) % 8]!, k = (i + r) % 3;
      // Set a little off the row's line and a little shallower, so the rows don't read as a grid.
      const off = (i * 7 + r) % 4, dd = (i * 5) % 3;
      out.push({ minX: x, maxX: x + w, minZ: z0 + off * 0.8, maxZ: z1 - dd, height: heights[kind][k]!, kind, color: colors[kind][k]! });
      x += w + gapsX[(i + r) % 5]!;
    }
  });
  return out;
})();
/**
 * The Birsköpfli: the small park on the Grossbasel bank where the Birs runs into the Rhine, at the
 * east edge. A lawn sloping to the river under big plane trees, stone steps down into the water
 * for swimming, the buvette with its umbrellas, the Birs's gravel mouth with a footbridge; along
 * its back a walkway with trees, and a row of flats with balconies facing the park.
 */
export const BIRSKOEPFLI = {
  minX: 298, maxX: 456, back: -18,
  walk: { minZ: -18, maxZ: -12 },
  birs: { minX: 436, maxX: 445, maxZ: 14 },
  steps: { minX: 330, maxX: 418 },
  buvette: { x: 386, z: -32 }
} as const;
export const BIRSKOEPFLI_ROW: readonly DreispitzRow[] = (() => {
  const out: DreispitzRow[] = [], widths = [16, 13, 18, 12, 15, 17, 14];
  const kinds = ["flats", "flats", "office", "flats", "flats", "office", "flats"] as const;
  const colors = { flats: ["#e0cfae", "#cdd6d0", "#e6c9b8", "#d8c0a0"], office: ["#c9ced6", "#d8d2c4"] } as const;
  let i = 0;
  for (let x = BIRSKOEPFLI.minX + 2; x + 10 <= BIRSKOEPFLI.birs.minX - 4; i++) {
    const w = Math.min(widths[i % 7]!, BIRSKOEPFLI.birs.minX - 4 - x), kind = kinds[i % 7]!;
    out.push({ minX: x, maxX: x + w, minZ: -9 + (i % 3) * 0.8, maxZ: 3, height: [15, 18, 16, 20, 14][i % 5]!, kind, color: kind === "office" ? colors.office[i % 2]! : colors.flats[i % 4]! });
    x += w + 3;
  }
  return out;
})();
/**
 * Sports along the Kleinbasel bank east of the railway, between the riverside street and the
 * houses: a football pitch on artificial turf, two tennis courts, and a calisthenics park.
 */
export const SPORTS = {
  area: { minX: 326, maxX: 478, minZ: -150, maxZ: -113 },
  pitch: { minX: 330, maxX: 392, minZ: -147, maxZ: -117 },
  courts: [{ minX: 400, maxX: 412, minZ: -145, maxZ: -119 }, { minX: 416, maxX: 428, minZ: -145, maxZ: -119 }],
  gym: { minX: 436, maxX: 474, minZ: -146, maxZ: -118 }
} as const;
/** The offices in the business block between the casino and Novartis, facing the avenue. */
export type Office = Box & { color: string; glass: string };
export const OFFICES: readonly Office[] = [
  // In the business block, facing the avenue: low offices, nothing tall.
  { minX: -350, maxX: -316, minZ: -602, maxZ: -586, height: 14, color: "#5d6472", glass: "#6f9cc0" },
  { minX: -350, maxX: -332, minZ: -578, maxZ: -556, height: 16, color: "#3f4a63", glass: "#4f7fa8" },
  { minX: -326, maxX: -316, minZ: -578, maxZ: -556, height: 11, color: "#6b7280", glass: "#8fb4d0" },
  // West of the business block's halls, by Flughafenstrasse.
  { minX: -446, maxX: -430, minZ: -600, maxZ: -586, height: 12, color: "#6b7280", glass: "#6f9cc0" },
  { minX: -422, maxX: -394, minZ: -602, maxZ: -586, height: 14, color: "#5d6472", glass: "#8fb4d0" },
  { minX: -446, maxX: -432, minZ: -574, maxZ: -552, height: 10, color: "#3f4a63", glass: "#4f7fa8" },
  { minX: -424, maxX: -396, minZ: -572, maxZ: -554, height: 12, color: "#34405a", glass: "#6f9cc0" },
  // Between the casino and Novartis: a quarter of small offices along the avenue.
  { minX: -372, maxX: -356, minZ: -532, maxZ: -518, height: 12, color: "#5d6472", glass: "#6f9cc0" },
  { minX: -350, maxX: -334, minZ: -534, maxZ: -520, height: 14, color: "#3f4a63", glass: "#4f7fa8" },
  { minX: -328, maxX: -316, minZ: -532, maxZ: -514, height: 10, color: "#6b7280", glass: "#8fb4d0" },
  { minX: -372, maxX: -358, minZ: -504, maxZ: -488, height: 14, color: "#34405a", glass: "#6f9cc0" },
  { minX: -352, maxX: -336, minZ: -506, maxZ: -490, height: 10, color: "#6b7280", glass: "#4f7fa8" },
  { minX: -330, maxX: -316, minZ: -504, maxZ: -486, height: 12, color: "#5d6472", glass: "#8fb4d0" },
  { minX: -370, maxX: -354, minZ: -482, maxZ: -470, height: 10, color: "#3f4a63", glass: "#6f9cc0" },
  { minX: -348, maxX: -330, minZ: -482, maxZ: -470, height: 12, color: "#34405a", glass: "#4f7fa8" },
  // Where Kannenfeldpark was: more small offices, two loose rows.
  { minX: -444, maxX: -428, minZ: -460, maxZ: -446, height: 12, color: "#5d6472", glass: "#6f9cc0" },
  { minX: -420, maxX: -402, minZ: -458, maxZ: -444, height: 10, color: "#3f4a63", glass: "#4f7fa8" },
  { minX: -394, maxX: -380, minZ: -460, maxZ: -448, height: 14, color: "#6b7280", glass: "#8fb4d0" },
  { minX: -372, maxX: -356, minZ: -458, maxZ: -444, height: 12, color: "#34405a", glass: "#6f9cc0" },
  { minX: -348, maxX: -332, minZ: -460, maxZ: -446, height: 10, color: "#5d6472", glass: "#4f7fa8" },
  { minX: -326, maxX: -314, minZ: -458, maxZ: -444, height: 12, color: "#3f4a63", glass: "#8fb4d0" },
  { minX: -446, maxX: -430, minZ: -434, maxZ: -418, height: 14, color: "#6b7280", glass: "#6f9cc0" },
  { minX: -424, maxX: -408, minZ: -432, maxZ: -414, height: 10, color: "#34405a", glass: "#4f7fa8" },
  { minX: -400, maxX: -384, minZ: -436, maxZ: -420, height: 12, color: "#5d6472", glass: "#8fb4d0" },
  { minX: -376, maxX: -360, minZ: -432, maxZ: -414, height: 14, color: "#3f4a63", glass: "#6f9cc0" },
  { minX: -352, maxX: -336, minZ: -434, maxZ: -418, height: 10, color: "#6b7280", glass: "#4f7fa8" },
  { minX: -330, maxX: -314, minZ: -432, maxZ: -416, height: 12, color: "#34405a", glass: "#8fb4d0" }
];
export const INDUSTRY_HALLS: readonly Hall[] = [
  { minX: -386, maxX: -358, minZ: -604, maxZ: -584, height: 10, color: "#8c929c", roof: "shed", dock: "maxZ" },
  { minX: -386, maxX: -358, minZ: -574, maxZ: -552, height: 12, color: "#a3876a", roof: "barrel", dock: "minX" },
  ...industrialZone(INDUSTRY.flughafen, 1, "maxX"),
  ...industrialZone(INDUSTRY.wolf, 2, "minX"),
];

/**
 * The University of Basel's life-science campus at the Schällemätteli and the University Hospital,
 * south of the Novartis Campus towards the old town. North of Spitalstrasse: the Biozentrum's glass
 * tower, the long Department of Biomedicine, the Pharmazentrum, and the campus square between them
 * with lawns, trees and bikes. South of it the University Hospital: the long Klinikum 1 built round
 * the Spitalgarten, its courtyard garden (the Hof), and Klinikum 2 with the helipad on its roof.
 * A strip of ordinary St. Johann housing separates it from the Novartis Campus to the north.
 */
export const UNI = {
  area: { minX: -270, maxX: -126, minZ: -338, maxZ: -210 },
  street: { z: -298, halfWidth: 4.5 },
  biozentrum: { minX: -196, maxX: -176, minZ: -336, maxZ: -318, height: 52 },
  dbm: { minX: -266, maxX: -206, minZ: -336, maxZ: -324, height: 14 },
  pharma: { minX: -170, maxX: -152, minZ: -336, maxZ: -318, height: 18 },
  square: { minX: -266, maxX: -152, minZ: -316, maxZ: -304 },
  /** Klinikum 1: four wings round the Hof. */
  klinikum: { minX: -266, maxX: -200, minZ: -290, maxZ: -252, wing: 10, height: 20 },
  klinikum2: { minX: -190, maxX: -154, minZ: -290, maxZ: -266, height: 26 },
  /** St. Johanns-Park along the Rhine, either side of the Johanniterbrücke's approach. */
  rheinpark: { minX: -148, maxX: -126, minZ: -338, maxZ: -214 },
  /** The Botanischer Garten with its glasshouses, and the park on the old Spitalgarten south of the hospital. */
  botanic: { minX: -268, maxX: -206, minZ: -244, maxZ: -214 },
  park: { minX: -200, maxX: -152, minZ: -244, maxZ: -214 }
} as const;
export const UNI_HOF = { minX: UNI.klinikum.minX + UNI.klinikum.wing, maxX: UNI.klinikum.maxX - UNI.klinikum.wing, minZ: UNI.klinikum.minZ + UNI.klinikum.wing, maxZ: UNI.klinikum.maxZ - UNI.klinikum.wing } as const;
export const UNI_BUILDINGS: readonly Box[] = (() => {
  const U = UNI, K = U.klinikum, w = K.wing;
  return [
    { ...U.biozentrum }, { ...U.dbm }, { ...U.pharma }, { ...U.klinikum2 },
    { minX: K.minX, maxX: K.maxX, minZ: K.minZ, maxZ: K.minZ + w, height: K.height },
    { minX: K.minX, maxX: K.maxX, minZ: K.maxZ - w, maxZ: K.maxZ, height: K.height },
    { minX: K.minX, maxX: K.minX + w, minZ: K.minZ + w, maxZ: K.maxZ - w, height: K.height },
    { minX: K.maxX - w, maxX: K.maxX, minZ: K.minZ + w, maxZ: K.maxZ - w, height: K.height }
  ];
})();

/**
 * Tree-lined avenues through the big housing quarters, so they break into blocks the way Basel's
 * do: road, pavements, a row of trees on each side. Each strip is the full width, pavements included.
 */
export type Avenue = { name: string; dir: "x" | "z"; at: number; from: number; to: number; halfWidth: number; /** Half the carriageway; 4 unless set. */ road?: number };
export const AVENUES: readonly Avenue[] = [
  { name: "Spalenring", dir: "z", at: -330, from: -402, to: -14, halfWidth: 7 },
  { name: "Steinenring", dir: "z", at: -330, from: 14, to: 180, halfWidth: 7 },
  { name: "Spitalstrasse", dir: "x", at: -298, from: -323, to: -270, halfWidth: 6.5 },
  { name: "Unterer Rheinweg", dir: "z", at: -74, from: -463, to: -113, halfWidth: 5 },
  { name: "Dreirosenstrasse", dir: "x", at: -435.5, from: -69, to: -15, halfWidth: 6, road: 5 },
  { name: "Kleinhüningerstrasse", dir: "x", at: -458, from: -79, to: 101, halfWidth: 5 },
  { name: "St. Johanns-Ring", dir: "x", at: -186, from: MAP.minX + 2, to: -126, halfWidth: 7 },
  { name: "Voltastrasse", dir: "x", at: -435.5, from: -301, to: -126, halfWidth: 7 },
  { name: "Kannenfeldstrasse", dir: "x", at: -395, from: -337, to: -299, halfWidth: 5 },
  { name: "Horburgstrasse", dir: "x", at: -280, from: 230, to: MAP.maxX - 2, halfWidth: 7 },
  { name: "Erlenstrasse", dir: "x", at: -520, from: 230, to: MAP.maxX - 2, halfWidth: 7 },
  { name: "St. Alban-Anlage", dir: "x", at: 122, from: 140, to: MAP.maxX - 2, halfWidth: 7 }
];
export const avenueRect = (a: Avenue) => a.dir === "x"
  ? { minX: a.from, maxX: a.to, minZ: a.at - a.halfWidth, maxZ: a.at + a.halfWidth }
  : { minX: a.at - a.halfWidth, maxX: a.at + a.halfWidth, minZ: a.from, maxZ: a.to };

/** Neighbourhood parks in the housing quarters: lawns, paths, old trees, a pond or a fountain, a playground. */
export type PocketPark = { name: string; minX: number; maxX: number; minZ: number; maxZ: number; water: "pond" | "fountain" };
export const POCKET_PARKS: readonly PocketPark[] = [
  { name: "Schützenmattpark", minX: -318, maxX: -253, minZ: -100, maxZ: -42, water: "pond" },
  { name: "Lindenpark", minX: -386, maxX: -346, minZ: -296, maxZ: -250, water: "fountain" },
  { name: "Horburgpark", minX: 306, maxX: 360, minZ: -436, maxZ: -380, water: "pond" },
  { name: "Gellertpark", minX: 330, maxX: 390, minZ: 50, maxZ: 104, water: "fountain" },
  { name: "Tellplatz", minX: 86, maxX: 126, minZ: 448, maxZ: 494, water: "fountain" },
  { name: "Merian Gärten", minX: 300, maxX: 424, minZ: 232, maxZ: 300, water: "pond" }
];

/** Houses along the far side of Flughafenstrasse, south of the industrial halls, facing the road. */
export const FLUGHAFEN_ROW: readonly RowHouse[] = (() => {
  const out: RowHouse[] = [], colors = ["#c98f6a", "#e0c89a", "#a8b8a0", "#d6a07a", "#b9a6c4", "#e8dcc4", "#9fb4c8"];
  const widths = [10, 8, 12, 9, 11, 8, 10], heights = [15, 12, 18, 14, 16, 13, 17];
  const x1 = CASINO.road.x - CASINO.road.halfWidth - 3;
  let z = INDUSTRY.flughafen.maxZ + 6, i = 0;
  while (z < -200) {
    const w = Math.min(widths[i % 7]!, -200 - z);
    if (w > 4) out.push({ minX: x1 - 12, maxX: x1, minZ: z, maxZ: z + w, height: heights[i % 7]!, color: colors[i % 7]!, roof: i % 2 ? "#7a3a2a" : "#4a4f5c", front: "maxX", shop: i % 4 === 1 ? AWNINGS[i % 6] : undefined });
    z += w + (i % 5 === 4 ? 6 : 0); i++;
  }
  return out;
})();

/** Everything you cannot walk through. */
export const COLLIDERS: readonly Box[] = [
  ...FHMM_BLOCKS,
  ...DREISPITZ_BUILDINGS,
  box(CASINO.center[0], CASINO.center[1], CASINO.depth, CASINO.width, CASINO.height),
  box(CASINO.canopy.minX + 0.6, CASINO.canopy.minZ + 0.6, 0.8, 0.8, CASINO.canopy.height),
  box(CASINO.canopy.minX + 0.6, CASINO.canopy.maxZ - 0.6, 0.8, 0.8, CASINO.canopy.height),
  { ...MUENSTER },
  { ...RATHAUS },
  { ...GLOBUS },
  { ...KREUZGANG },
  ...MUENSTER_ROW.map(({ minX, maxX, minZ, maxZ, height }) => ({ minX, maxX, minZ, maxZ, height })),
  { ...PETERSKIRCHE }, { ...KOLLEGIENHAUS }, { ...SPALENTOR },
  { ...ST_JAKOBSHALLE },
  ...ST_ALBAN_ROWS.map(({ minX, maxX, minZ, maxZ, height }) => ({ minX, maxX, minZ, maxZ, height })),
  ...BIRSKOEPFLI_ROW.map(({ minX, maxX, minZ, maxZ, height }) => ({ minX, maxX, minZ, maxZ, height })),
  ...KLYBECK_CAMPUS.buildings.map(({ minX, maxX, minZ, maxZ, height }) => ({ minX, maxX, minZ, maxZ, height })),
  ...ST_JAKOB_QUARTER.map(({ minX, maxX, minZ, maxZ, height }) => ({ minX, maxX, minZ, maxZ, height })),
  ...[...INDUSTRY_HALLS, ...OFFICES, ...FLUGHAFEN_ROW].map(({ minX, maxX, minZ, maxZ, height }) => ({ minX, maxX, minZ, maxZ, height })),
  ...UNI_BUILDINGS,
  { ...STATION },
  { ...BARFI.church },
  ...BUSES.map((b) => (b.alongZ ? box(b.x, b.z, 2.6, 12, 3.2) : box(b.x, b.z, 12, 2.6, 3.2))),
  ...ROCHE.towers.map((t, i) => ({ minX: t.minX, maxX: t.maxX, minZ: t.minZ, maxZ: t.maxZ, height: ROCHE_HEIGHTS[i]! })),
  ...ROCHE.buildings.map((b) => ({ minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, height: b.h })),
  ...HIGHRISES,
  { ...MESSE.tower },
  { ...MESSE.hall1 },
  { ...MESSE.rundhof },
  { ...MESSE.clock },
  box(MESSE.theater.x, MESSE.theater.z, MESSE.theater.r * 1.6, MESSE.theater.r * 1.6, MESSE.theater.height),
  // Halle 1's bridge stands on legs at its corners over the square.
  ...[MESSE.bridge.minX + 1.5, MESSE.bridge.maxX - 1.5].map((x) => box(x, MESSE.bridge.maxZ - 1.5, 3, 3, MESSE.bridge.top)),
  { ...STADIUM },
  { ...STADIUM_TOWER },
  ...ZOO_BUILDINGS,
  { ...KLYBECK.silo }, { ...KLYBECK.museum }, { ...KLYBECK.khaus }, ...[...KHAUS_ROW, ...KLYBECK_ROWS].map(({ minX, maxX, minZ, maxZ, height }) => ({ minX, maxX, minZ, maxZ, height })),
  { ...STUECKI.mall }, ...STUECKI.towers.map((t) => ({ ...t })),
  { ...TECHPARK.building },
  ...TECHPARK.labs.map((z) => ({ minX: TECHPARK.lab.minX, maxX: TECHPARK.lab.maxX, minZ: z, maxZ: z + TECHPARK.lab.depth, height: TECHPARK.lab.height })),
  { ...BADISCHER.building },
  { ...BADISCHER.hall },
  { ...BADISCHER.tower },
  ...CLARA_ROWS.map(claraWorld),
  ...NOVARTIS_BUILDINGS,
  ...[...CLARA_STORES, ...CLARA_RIVER_ROW].map(({ minX, maxX, minZ, maxZ, height }) => ({ minX, maxX, minZ, maxZ, height })),
  ...STREET_ROWS.map(rowBox),
  ...BACK_ROWS.map(rowBox),
  ...STREETLIGHTS.map(([x, z]) => box(x, z, 0.4, 0.4, 6)),
  box(FOUNTAIN.x, FOUNTAIN.z, FOUNTAIN.radius * 2, FOUNTAIN.radius * 2, 1.4),
  ...PARK_TREES.map(([x, z]) => box(x, z, 0.7, 0.7, 6)),
  ...BENCHES.map(([x, z]) => box(x, z, 2, 0.7, 0.9))
];

/** Where you can walk for now: the main street, its pavements and FHMM's plaza. */
export const WALKABLE = { minX: -176, maxX: 116, minZ: NORTH_EDGE - 0.3, maxZ: FHMM.plaza.maxZ } as const;

export const SPAWN = { x: -128, z: 7, yaw: Math.PI / 2 } as const;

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

/**
 * The Zolli's forecourt: the square between the SBB's west switch ladder and the zoo's fence,
 * where the entrance is. Paved, with a low fence and a green verge of trees along the railway,
 * benches, bike stands, lamps, planters, a food truck, an ice-cream van, a café kiosk and the zoo
 * shop. Its outline runs along the zoo's fence and back along the railway's edge.
 */
export const ZOLLI_PLAZA = { from: 0, to: 128, inner: -ZOO.half - 0.6, railGap: 5.5 } as const;
/** The railway's south edge here: the ladder's diagonal, then the last station track. */
export function railSouth(x: number) {
  const last = SBB_TRACKS.at(-1)!, end = SBB_LADDERS.west.x + (SBB_LADDERS.west.run * (last - RAILWAY.tracks[1])) / SBB_LADDERS.rise;
  const z = x < SBB_LADDERS.west.x ? RAILWAY.tracks[1] : x < end ? RAILWAY.tracks[1] + ((x - SBB_LADDERS.west.x) * SBB_LADDERS.rise) / SBB_LADDERS.west.run : last;
  return z + 1.6 + ZOLLI_PLAZA.railGap;
}
export const ZOLLI_PLAZA_OUTLINE: readonly [number, number][] = (() => {
  const inner: [number, number][] = [], outer: [number, number][] = [];
  for (let at = ZOLLI_PLAZA.from; at <= ZOLLI_PLAZA.to; at += 4) {
    const a = zooPoint(at, ZOLLI_PLAZA.inner);
    let off = ZOLLI_PLAZA.inner, p = a;
    while (off > -140) { const q = zooPoint(at, off - 0.5); if (q.z < railSouth(q.x)) break; off -= 0.5; p = q; }
    if (off === ZOLLI_PLAZA.inner) continue;
    inner.push([a.x, a.z]); outer.push([p.x, p.z]);
  }
  return [...inner, ...outer.reverse()];
})();
/** Whether a point is on the forecourt. */
const PLAZA_BOX = {
  minX: Math.min(...ZOLLI_PLAZA_OUTLINE.map((p) => p[0])), maxX: Math.max(...ZOLLI_PLAZA_OUTLINE.map((p) => p[0])),
  minZ: Math.min(...ZOLLI_PLAZA_OUTLINE.map((p) => p[1])), maxZ: Math.max(...ZOLLI_PLAZA_OUTLINE.map((p) => p[1]))
};
export function onZolliPlaza(x: number, z: number) {
  if (x < PLAZA_BOX.minX || x > PLAZA_BOX.maxX || z < PLAZA_BOX.minZ || z > PLAZA_BOX.maxZ) return false;
  const P = ZOLLI_PLAZA_OUTLINE;
  let inside = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, zi] = P[i]!, [xj, zj] = P[j]!;
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
/**
 * Where the forecourt's furniture stands, in the zoo's frame: [metres along, metres out from the
 * fence, radius kept clear]. The trucks, the café and its tables, the shop, the bike stands.
 */
export const ZOLLI_PLAZA_SPOTS: readonly (readonly [number, number, number])[] = [
  [100, 16, 7], [30, 12, 7], [ZOO.gate + 26, 14, 6], [ZOO.gate + 26, 20.5, 8], [ZOO.gate - 34, 14, 8],
  [ZOO.gate - 17, 9, 7], [ZOO.gate + 15, 9, 7], [94, 11, 3], [106, 11, 3]
];
/** Trees on the green verge along the railway fence, and a grove of plane trees in rows across the square. */
export const ZOLLI_PLAZA_TREES: readonly (readonly [number, number])[] = [
  ...Array.from({ length: 30 }, (_, i) => -196 + i * 6).map((x) => [x, railSouth(x) + 1.2] as const).filter(([x, z]) => onZolliPlaza(x, z + 0.6)),
  ...Array.from({ length: 16 }, (_, i) => 6 + i * 8).flatMap((at) => [6, 14, 24, 32, 42, 50].map((out) => {
    const p = zooPoint(at, ZOLLI_PLAZA.inner - out);
    return [p.x, p.z, at, out] as const;
  })).filter(([x, z, at, out]) =>
    onZolliPlaza(x, z) && z > railSouth(x) + 4 && Math.abs(at - ZOO.gate) > 9 && (out as number) > 4 &&
    !ZOLLI_PLAZA_SPOTS.some(([sa, so, r]) => Math.hypot((at as number) - sa, (out as number) - so) < r)
  ).map(([x, z]) => [x, z] as const)
];

