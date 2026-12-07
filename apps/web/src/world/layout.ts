import type { TramRoute } from "./trams.js";

/**
 * The city plan, in metres, seen from above: x runs east, z runs south, y is up.
 * One source of truth for where things stand, so the meshes, the colliders and the
 * interaction spots can never drift apart. Pure data: no three.js here.
 *
 * A simplified Basel, after the city's 3D model (3d.geo.bs.ch): the Rhine bending north at the
 * Rheinknie, Grossbasel's old town with the Münster and the Rathaus on its south bank, Kleinbasel
 * across two bridges, the station and the railway to the south. One long main street runs from
 * FHMM at the west (bottom-left on screen) to AI CASINO at the east (top-right). Few buildings,
 * big and simple, so the overview reads like a map.
 */

export type Box = Readonly<{ minX: number; maxX: number; minZ: number; maxZ: number; height: number }>;
export type Spot = Readonly<{ x: number; z: number; radius: number }>;

export const box = (cx: number, cz: number, width: number, depth: number, height: number): Box => ({
  minX: cx - width / 2, maxX: cx + width / 2, minZ: cz - depth / 2, maxZ: cz + depth / 2, height
});

/** The ground the city stands on. The camera is kept inside it, so its edge (the void) never shows. */
export const MAP = { minX: -420, maxX: 420, minZ: -620, maxZ: 500, depth: 3 } as const;
/** The part the overview frames when it opens. */
export const ISLAND = { minX: -176, maxX: 214, minZ: -270, maxZ: 60, depth: MAP.depth } as const;

/**
 * The Rhine, simplified from Basel's map: it comes in from the east, runs west past the old town,
 * and turns north at the Rheinknie. A centre line from the east edge to the north edge, and a width;
 * the water sits below the quays. Left of the flow (south, then west) is Grossbasel; right of it,
 * Kleinbasel.
 */
export const RHINE = {
  path: [[420, -70], [200, -62], [110, -64], [40, -56], [-20, -58], [-60, -66], [-88, -84], [-102, -112], [-104, -620]] as const,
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

/** The main street, from the west edge past FHMM and the old town to the casino. */
export const STREET = { minX: MAP.minX, maxX: 112, halfWidth: 5, pavement: 4 } as const;
const NORTH_EDGE = -(STREET.halfWidth + STREET.pavement + 0.6); // −9.6
const SOUTH_EDGE = -NORTH_EDGE; // 9.6
/** Streets running north from the main street, over the bridges, through Kleinbasel. */
export const CROSS_STREETS = BRIDGES.map((b) => ({ x: b.x, halfWidth: 4, pavement: 2.2 }));
/** The railway along the south of the city, with the station in front of it. */
export const RAILWAY = { minZ: 184, maxZ: 200 } as const;

const STOREY = [4.4, 3.3, 3.3, 3.3, 3.3, 3.3, 3.3, 3.3, 3.3, 3.6] as const;
const storeys = (n: number) => STOREY.slice(0, n);
const height = (list: readonly number[]) => list.reduce((sum, h) => sum + h, 0);

/**
 * FHMM, after the new FHNW Campus Dreispitz, drawn from the sketch: a long, tall ten-storey bar in
 * the middle with a low five-storey bar of the same length along each side, stepping low–tall–low.
 * It stands on its own at the west (bottom-left) end of the main street, on the south side, with
 * lawns round it, well away from the casino at the other end.
 */
export const FHMM = {
  minX: -158,
  maxX: -98,
  wing: { minX: -158, maxX: -98, minZ: SOUTH_EDGE + 6, maxZ: SOUTH_EDGE + 12, storeys: storeys(5) },
  tall: { minZ: SOUTH_EDGE + 12, maxZ: SOUTH_EDGE + 21, storeys: storeys(10) },
  low: { minZ: SOUTH_EDGE + 21, maxZ: SOUTH_EDGE + 30, storeys: storeys(5) },
  /** The entrance, in the street facade of the low north bar. */
  door: [-128, SOUTH_EDGE + 6] as const,
  plaza: { minX: -164, maxX: -92, minZ: SOUTH_EDGE, maxZ: SOUTH_EDGE + 6 }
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
 * canopy over the entrance. It closes the east (top-right) end of the main street, facing west.
 * `width` runs along the facade (north–south), `depth` away from it (east).
 */
export const CASINO = {
  center: [128, 0] as const,
  width: 26,
  depth: 22,
  height: 21,
  storeys: 6,
  band: { y: 6.6, height: 1.3 },
  canopy: { minX: 112.5, maxX: 117, minZ: -4, maxZ: 4, height: 4.2 },
  door: [117, 0] as const
} as const;

/** Old-town landmarks, simplified: the Münster above the river, the red Rathaus by the Marktplatz, the station. */
export const MUENSTER = { minX: 10, maxX: 38, minZ: -35, maxZ: -23, height: 13, towers: 30 } as const;
export const MARKTPLATZ = { minX: -50, maxX: -28, minZ: -23, maxZ: NORTH_EDGE } as const;
export const RATHAUS = { minX: -50, maxX: -30, minZ: -37, maxZ: -25, height: 15 } as const;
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
export const BAHNHOFSTRASSE = { x: 20, halfWidth: 5, pavement: 4.2, minZ: STEINENBERG.z + STEINENBERG.halfWidth, maxZ: STATION.minZ - 10 } as const;
/** Plane trees down both pavements of the station street. */
export const BAHNHOF_TREES: readonly (readonly [number, number])[] = Array.from({ length: 5 }, (_, i) => BAHNHOFSTRASSE.minZ + 9 + i * 8).flatMap((z) =>
  [-1, 1].map((s) => [BAHNHOFSTRASSE.x + s * (BAHNHOFSTRASSE.halfWidth + BAHNHOFSTRASSE.pavement * 0.55), z] as const));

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
export const BUSES: readonly { x: number; z: number; color: string; sign: string }[] = [
  { x: 4, z: STATION.minZ - 8.6, color: "#2f8f4e", sign: "30 Badischer Bahnhof" },
  { x: 19, z: STATION.minZ - 8.6, color: "#2f8f4e", sign: "36 Kleinhüningen" },
  { x: 34, z: STATION.minZ - 8.6, color: "#f4f2ec", sign: "50 EuroAirport" }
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
  // Behind the casino: modest office blocks.
  { minX: 168, maxX: 188, minZ: -40, maxZ: -24, height: 24 },
  { minX: 198, maxX: 222, minZ: -38, maxZ: -20, height: 30 },
  { minX: 232, maxX: 252, minZ: -40, maxZ: -22, height: 22 },
  { minX: 196, maxX: 220, minZ: 28, maxZ: 50, height: 28 },
  { minX: 302, maxX: 324, minZ: -32, maxZ: -12, height: 26 },
  { minX: 304, maxX: 328, minZ: 18, maxZ: 42, height: 24 },
  // Round the city.
  { minX: -250, maxX: -230, minZ: -62, maxZ: -42, height: 44 },
  { minX: -302, maxX: -282, minZ: 40, maxZ: 60, height: 38 },
  { minX: -222, maxX: -202, minZ: 220, maxZ: 240, height: 46 },
  { minX: -62, maxX: -42, minZ: -202, maxZ: -182, height: 42 },
  { minX: 250, maxX: 270, minZ: -202, maxZ: -182, height: 40 },
  { minX: -200, maxX: -180, minZ: -260, maxZ: -240, height: 38 }
];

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
export const STADIUM = { minX: 240, maxX: 332, minZ: 228, maxZ: 304, height: 22, pitch: { minX: 262, maxX: 310, minZ: 250, maxZ: 282 } } as const;

/**
 * Roundabouts where streets meet, after Basel's squares: Claraplatz up from the Mittlere Brücke,
 * Wettsteinplatz at the Kleinbasel end of the Wettstein bridge, and Aeschenplatz on the way to the
 * station. Trams cross straight over their low green islands, as Basel's do.
 */
export const ROUNDABOUT = { r: 10, island: 4.5, pavement: 2.4 } as const;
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
  { name: "St. Jakobs-Strasse", points: [[60, 30], [71, 43], [78, 62], [88, 86], [106, 112], [136, 138], [172, 158], [204, 178], [226, 200], [240, 220]], halfWidth: 4, pavement: 2.2 }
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
export const STADIUM_TOWER = { minX: 336, maxX: 348, minZ: 214, maxZ: 228, height: 36 } as const;

/**
 * The Kasernenareal: where the Kleinbasel street ends west of Claraplatz, a park with lawns,
 * trees round its edge, paths crossing it and a pond, running down towards the Rhine.
 */
export const KASERNE = { minX: -78, maxX: -54, minZ: -176, maxZ: -113, pond: { x: -71, z: -158, r: 4.5 } } as const;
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
export const CLARA = { x: -20, from: -128, length: 176, setback: 12.4 } as const;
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
export const ALTSTADT = { minX: -86, maxX: -6, minZ: 22, maxZ: 79 } as const;

/**
 * The Badischer Bahnhof, north-east of Messeplatz as in the aerial photo: the long sandstone
 * station building facing west onto its forecourt, the clock tower at its front, a taller central
 * hall, and the tracks behind it running north under platform canopies. A block of the city and
 * Schwarzwaldallee lie between it and Messeplatz; tram 15 ends in front of it on that street.
 */
export const BADISCHER = {
  /** Schwarzwaldallee: the street in front of the station, north from the Kleinbasel street. */
  street: { x: 226, halfWidth: 4, pavement: 2.2, minZ: -620, maxZ: -112 },
  forecourt: { minX: 232.2, maxX: 250, minZ: -372, maxZ: -292 },
  building: { minX: 250, maxX: 266, minZ: -372, maxZ: -292, height: 12 },
  hall: { minX: 248, maxX: 270, minZ: -344, maxZ: -322, height: 18 },
  tower: { minX: 240, maxX: 247, minZ: -358, maxZ: -351, height: 34 },
  /** The platforms: one along the station, an island between the two tracks. */
  platforms: [{ minX: 271, maxX: 278.5 }, { minX: 283.5, maxX: 288.5 }]
} as const;

/**
 * The railway north–south through Kleinbasel: two tracks from the top of the map past the
 * Badischer Bahnhof, on an embankment over a steel truss bridge across the Rhine, and down to the
 * main railway along the bottom of the map. Two trains run it up and down, stopping at the station.
 */
export const RAIL_NS = { tracks: [281, 291], minX: 276, maxX: 296, minZ: MAP.minZ, maxZ: RAILWAY.minZ, deck: 1.8 } as const;
export const TRAINS: readonly TramRoute[] = [
  { name: "S6", route: [[281, MAP.minZ + 8], [281, RAILWAY.minZ - 6]], color: "#f1f1ec", offset: 0,
    stops: [{ name: "Riehen", at: 34 }, { name: "Basel Badischer Bahnhof", at: -332 - (MAP.minZ + 8) }, { name: "Basel SBB", at: RAILWAY.minZ - 6 - (MAP.minZ + 8) - 32 }] },
  { name: "RE", route: [[291, RAILWAY.minZ - 6], [291, MAP.minZ + 8]], color: "#f1f1ec", offset: 37,
    stops: [{ name: "Basel SBB", at: 32 }, { name: "Basel Badischer Bahnhof", at: RAILWAY.minZ - 6 + 332 }, { name: "Freiburg", at: RAILWAY.minZ - 6 - (MAP.minZ + 8) - 34 }] }
];
/** How high the rails run: on the ground, rising onto an embankment and the bridge by the river. */
export function railHeight(z: number) {
  const fromBank = Math.abs(z - riverZ((RAIL_NS.minX + RAIL_NS.maxX) / 2)) - (RHINE.width / 2 + PROMENADE);
  return RAIL_NS.deck * Math.min(1, Math.max(0, 1 - fromBank / 40));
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

/**
 * Zoo Basel, the "Zolli": south-west of the SBB, as in Basel, a row of houses and Gundeli's west
 * street between it and the quarter, and a row of houses between it and the track field. Green and
 * leafy: an elephant yard and house, a savannah with giraffes, the flamingo pond, a duck pond,
 * winding paths and trees all round, a fence, and the gate on the corner nearest the station.
 */
export const ZOO = {
  minX: -240, maxX: -56, minZ: 278, maxZ: 494,
  gate: { x: -68, z: 278 },
  elephants: { minX: -122, maxX: -70, minZ: 288, maxZ: 334 },
  house: { minX: -120, maxX: -96, minZ: 318, maxZ: 334, height: 8 },
  savannah: { minX: -206, maxX: -140, minZ: 292, maxZ: 342 },
  flamingos: { x: -152, z: 404, r: 12 },
  ducks: { x: -92, z: 434, r: 7 }
} as const;

/** Trees in Gundeli's courtyards, and all round the zoo. */
export const GUNDELI_TREES: readonly (readonly [number, number])[] = GUNDELI_BLOCKS.flatMap((b, i) => {
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  return [[cx - 4, cz - 1.5], [cx + 4, cz + 1.5], ...(i % 2 ? [[cx, cz + 2] as [number, number]] : [])] as [number, number][];
});
/** The winding paths through the zoo, as control points: from the gate round the enclosures. */
export const ZOO_PATHS: readonly (readonly (readonly [number, number])[])[] = [
  [[ZOO.gate.x, ZOO.gate.z + 1], [-66, 292], [-64, 340], [-80, 362], [-110, 370], [-140, 364], [-172, 358], [-212, 356], [-226, 382], [-216, 422], [-190, 452], [-150, 462], [-112, 458], [-82, 472], [-68, 486]],
  [[-66, 286], [-90, 283], [-140, 284], [-200, 284], [-226, 300], [-228, 340], [-226, 382]],
  [[-110, 370], [-122, 400], [-120, 430], [-112, 458]]
];
export const ZOO_TREES: readonly (readonly [number, number])[] = (() => {
  const out: [number, number][] = [];
  const inside = (x: number, z: number, r: { minX: number; maxX: number; minZ: number; maxZ: number }, m: number) => x > r.minX - m && x < r.maxX + m && z > r.minZ - m && z < r.maxZ + m;
  let n = 7;
  for (let x = ZOO.minX + 3; x < ZOO.maxX - 2; x += 4.5) for (let z = ZOO.minZ + 3; z < ZOO.maxZ - 2; z += 4.5) {
    n = (n * 16807) % 2147483647;
    const edge = x < ZOO.minX + 6 || x > ZOO.maxX - 6 || z > ZOO.maxZ - 6;
    if (inside(x, z, ZOO.elephants, 1) || Math.hypot(x - ZOO.flamingos.x, z - ZOO.flamingos.z) < ZOO.flamingos.r + 2) continue;
    if (ZOO_PATHS.some((p) => roadPath(p, 1).some(([px, pz]) => Math.hypot(x - px, z - pz) < 3))) continue;
    if (Math.hypot(x - ZOO.ducks.x, z - ZOO.ducks.z) < ZOO.ducks.r + 2 || Math.hypot(x - ZOO.gate.x, z - ZOO.gate.z) < 7) continue;
    // The savannah keeps a few lone trees; elsewhere the zoo is leafy.
    if (inside(x, z, ZOO.savannah, 0)) { if (n % 9 === 0) out.push([x + (n % 3) - 1, z]); continue; }
    if (edge || n % 3 === 0) out.push([x + ((n >> 3) % 3) - 1, z + ((n >> 5) % 3) - 1]);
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
  north(-90, -72, 12, 0, "BÄCKEREI"),
  north(-70, -54, 13, 0, "CAFÉ RHY"),
  // Marktplatz x −50 … −28; the street to the Mittlere Brücke x −26.2 … −13.8.
  north(-12, 6, 13, 0, "BUCHHANDLUNG"),
  // Münsterplatz x 6 … 40.
  north(40, 52, 12, 0),
  // The street to the Wettsteinbrücke x 53.8 … 66.2.
  north(68, 88, 15, 1),
  north(90, 110, 12, 0, "BAR"),
  south(-76, -56, 11, 0, "COPY SHOP"),
  south(-54, -36, 13, 2),
  // The park with the fountain: x −22 … −4.
  south(0, 18, 12, 1),
  south(20, 38, 10, 0, "KIOSK"),
  south(70, 88, 14, 2),
  south(90, 108, 11, 0)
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
  block(96, 48, 24, 14, 16, 2, "north"),
  block(-176, 70, 20, 16, 14, 2, "north"),
  block(150, 46, 24, 16, 18, 2, "north"),
  block(152, -30, 22, 14, 20, 2)
];

export const PARK = { minX: -22, maxX: -4, minZ: SOUTH_EDGE, maxZ: SOUTH_EDGE + 16 } as const;
/** The park's stone fountain, one of Basel's many drinking fountains. */
export const FOUNTAIN = { x: -13, z: SOUTH_EDGE + 8, radius: 1.5 } as const;
export const PARK_TREES: readonly (readonly [number, number])[] = [[-19, SOUTH_EDGE + 3], [-7, SOUTH_EDGE + 3], [-19, SOUTH_EDGE + 13], [-7, SOUTH_EDGE + 13]];
export const BENCHES: readonly (readonly [number, number, number])[] = [[-13, SOUTH_EDGE + 12.4, Math.PI], [-13, SOUTH_EDGE + 3.6, 0]];

/** Street trees: along the quays, on the squares, round FHMM and the casino. [x, z] */
export const TREES: readonly (readonly [number, number])[] = [
  // Lawns round FHMM.
  [-170, 18], [-168, 34], [-172, 50], [-150, 48], [-130, 50], [-110, 48], [-90, 46], [-86, 30], [-88, 18],
  // Along the Grossbasel quay.
  [-150, -48], [-122, -48], [-94, -46], [-66, -46], [-8, -45], [44, -44], [88, -46], [126, -46], [168, -46],
  // Along the Kleinbasel quay.
  [-56, -80], [-32, -77], [10, -76], [40, -74], [80, -79], [120, -80],
  // Squares and side yards.
  [-48, -14], [-30, -14], [8, -14], [-96, -20], [-62, -40], [62, -30], [126, -30],
  // South of the street, between the blocks and by the station.
  [-48, 30], [-14, 40], [10, 30], [30, 32], [46, 28], [64, 30], [100, 30], [124, 26], [-90, 64], [-120, 70], [-150, 66],
  [-40, 66], [-10, 72], [80, 70], [110, 68], [130, 76], [170, 70], [180, 20], [-188, 210], [-120, 212], [-40, 214], [40, 212], [120, 214], [180, 212],
  // Kleinbasel back streets and St. Johann.
  [-60, -140], [-14, -140], [62, -142], [-130, -138], [-180, -140], [-186, -40],
  // Round the casino.
  [146, -18], [146, 18], [158, 0]
];

/** Streetlights along the main street: [x, z, rotation]. The arm points over the road. */
export const STREETLIGHTS: readonly (readonly [number, number, number])[] = [
  ...[-170, -146, -122, -98, -74, -46, -6, 26, 46, 76, 100].map((x) => [x, 7.8, 0] as const),
  ...[-158, -134, -110, -86, -62, -36, 0, 24, 48, 78, 102].map((x) => [x, -7.8, Math.PI] as const)
];

/** The tram runs the length of the main street and stops at the Marktplatz. */
/**
 * The tram lines and their stops (distance along the route). The main street's tram runs from
 * FHMM's door past the Marktplatz to a stop well short of the casino, so the last stretch is a
 * short walk. The others: over the Mittlere Brücke into Kleinbasel; from the station over the
 * Wettstein bridge; and two along Kleinbasel's riverside street past Roche.
 */
export const TRAM_LINES: readonly TramRoute[] = [
  { name: "3", route: [[-160, -1.7], [84, -1.7]], color: "#2f8f4e", offset: 0,
    stops: [{ name: "FHMM", at: 32 }, { name: "Marktplatz", at: 124 }, { name: "Casino", at: 230 }] },
  { name: "8", route: [[-18.8, -14], [-18.8, -330]], color: "#2f8f4e", offset: 14,
    stops: [{ name: "Marktplatz", at: 14 }, { name: "Claraplatz", at: 150 }, { name: "Kleinhüningen", at: 302 }] },
  { name: "15", route: [[61.2, 148], [61.2, -347], [232, -347]], color: "#2f8f4e", offset: 40,
    stops: [{ name: "Bahnhof SBB", at: 14 }, { name: "Aeschenplatz", at: 118 }, { name: "Wettsteinplatz", at: 270 }, { name: "Messeplatz", at: 400 }, { name: "Badischer Bahnhof", at: 651 }] },
  { name: "11", route: [[-96, STEINENBERG.z - 1.4], [BAHNHOFSTRASSE.x - 1.2, STEINENBERG.z - 1.4], [BAHNHOFSTRASSE.x - 1.2, STATION.minZ - 12]], color: "#2f8f4e", offset: 22,
    stops: [{ name: "Theater", at: 18 }, { name: "Barfüsserplatz", at: 74 }, { name: "Bahnhof SBB", at: 144 }] },
  { name: "2", route: [[-50, -106.8], [400, -106.8]], color: "#2f8f4e", offset: 9,
    stops: [{ name: "Rheingasse", at: 14 }, { name: "Roche", at: 210 }, { name: "Solitude", at: 436 }] },
  { name: "1", route: [[-50, -109.2], [400, -109.2]], color: "#e0c232", offset: 63,
    stops: [{ name: "Rheingasse", at: 14 }, { name: "Roche", at: 210 }, { name: "Solitude", at: 436 }] }
];

const rowBox = (b: Building) => box(b.x, b.z, b.w, b.d, b.h);

/** Everything you cannot walk through. */
export const COLLIDERS: readonly Box[] = [
  ...FHMM_BLOCKS,
  box(CASINO.center[0], CASINO.center[1], CASINO.depth, CASINO.width, CASINO.height),
  box(CASINO.canopy.minX + 0.6, CASINO.canopy.minZ + 0.6, 0.8, 0.8, CASINO.canopy.height),
  box(CASINO.canopy.minX + 0.6, CASINO.canopy.maxZ - 0.6, 0.8, 0.8, CASINO.canopy.height),
  { ...MUENSTER },
  { ...RATHAUS },
  { ...STATION },
  { ...BARFI.church },
  ...BUSES.map((b) => box(b.x, b.z, 12, 2.6, 3.2)),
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
  { ...ZOO.house },
  { ...BADISCHER.building },
  { ...BADISCHER.hall },
  { ...BADISCHER.tower },
  ...CLARA_ROWS.map(claraWorld),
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
