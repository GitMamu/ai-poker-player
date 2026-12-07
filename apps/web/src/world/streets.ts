/**
 * Basel's street network, simplified from the real city. Pure data, seeded.
 *
 * Basel grew in rings: its walls came down after 1859 and the moats became streets, so the old
 * town is ringed by the Gräben (inner ring) and a wider outer ring along the line of the last wall,
 * which passes the station at the Centralbahnplatz. From the old gates the Vorstädte run outwards
 * (Spalen, Steinen, Aeschen, St. Alban, and St. Johann along the river). Inside the inner ring the
 * old town is a tangle of narrow winding lanes. Kleinbasel, founded as its own town across the
 * river, has its own small ring and lanes. Beyond the rings, the newer quarters have gently
 * curving streets, each quarter turned its own way.
 *
 * Coordinates as in layout.ts: x east, z south. Angles on rings: 90° points south (+z).
 */
import { MAP, RAILWAY, RHINE, riverBank } from "./layout.js";

export type Street = Readonly<{
  name: string;
  points: readonly (readonly [number, number])[];
  /** Half the carriageway width. */
  half: number;
  kind: "ring" | "vorstadt" | "lane" | "quarter";
  /** Houses along it: old-town houses or city blocks. */
  old: boolean;
}>;

function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const deg = Math.PI / 180;

/** Points round an ellipse from angle a0 to a1 (degrees), every `step` metres or so. */
function arc(cx: number, cz: number, rx: number, rz: number, a0: number, a1: number, step = 8): [number, number][] {
  const n = Math.max(2, Math.ceil((Math.abs(a1 - a0) * deg * Math.max(rx, rz)) / step));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = (a0 + ((a1 - a0) * i) / n) * deg;
    return [cx + rx * Math.cos(a), cz + rz * Math.sin(a)];
  });
}

/** A road out from (x, z) at a heading (degrees), bending gently, until it leaves the map. */
function radial(x: number, z: number, heading: number, bend: number, random: () => number): [number, number][] {
  const pts: [number, number][] = [[x, z]];
  let a = heading;
  for (let i = 0; i < 80; i++) {
    a += bend + (random() - 0.5) * 3;
    x += Math.cos(a * deg) * 14;
    z += Math.sin(a * deg) * 14;
    pts.push([x, z]);
    if (x < MAP.minX - 10 || x > MAP.maxX + 10 || z < MAP.minZ - 10 || z > MAP.maxZ + 10) break;
  }
  return pts;
}

/** A winding lane from a to b: the straight line, pushed side to side a little at each step. */
function lane(a: readonly [number, number], b: readonly [number, number], random: () => number, wiggle = 6): [number, number][] {
  const n = Math.max(3, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 12));
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), px = -dz / l, pz = dx / l;
  let off = 0;
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    off = i === 0 || i === n ? 0 : off * 0.5 + (random() - 0.5) * wiggle * 2;
    return [a[0] + dx * t + px * off, a[1] + dz * t + pz * off];
  });
}

/** Grossbasel's old town centres on the Mittlere Brücke's south bridgehead; Kleinbasel's on its north one. */
export const GROSSBASEL = { x: -20, z: -44 } as const;
export const KLEINBASEL = { x: -20, z: -72 } as const;
/** The inner ring (the Gräben) and the outer ring (the line of the last wall), as ellipses. */
export const INNER_RING = { rx: 70, rz: 60 } as const;
export const OUTER_RING = { rx: 165, rz: 102 } as const;
export const KLEIN_RING = { rx: 62, rz: 58 } as const;

/** Which part of town a point is in, for house style and the outer streets' turn. */
export function zoneAt(x: number, z: number): "altstadt" | "innerVorstadt" | "kleinbasel" | "kleinOld" | "west" | "south" | "east" {
  const g = ((x - GROSSBASEL.x) / INNER_RING.rx) ** 2 + ((z - GROSSBASEL.z) / INNER_RING.rz) ** 2;
  const o = ((x - GROSSBASEL.x) / OUTER_RING.rx) ** 2 + ((z - GROSSBASEL.z) / OUTER_RING.rz) ** 2;
  const k = ((x - KLEINBASEL.x) / KLEIN_RING.rx) ** 2 + ((z - KLEINBASEL.z) / KLEIN_RING.rz) ** 2;
  const north = z < -60 && x > -100;
  if (north) return k < 1 ? "kleinOld" : "kleinbasel";
  if (g < 1) return "altstadt";
  if (o < 1) return "innerVorstadt";
  if (z > RAILWAY.maxZ) return "south";
  return x < -20 ? "west" : "east";
}

export function basel(seed = 1392): Street[] {
  const random = mulberry32(seed);
  const streets: Street[] = [];
  const G = GROSSBASEL, K = KLEINBASEL;

  // The two rings round Grossbasel's old town, from the river round the south back to the river.
  streets.push({ name: "Gräben", points: arc(G.x, G.z, INNER_RING.rx, INNER_RING.rz, 182, -2), half: 4, kind: "ring", old: true });
  streets.push({ name: "Ring", points: arc(G.x, G.z, OUTER_RING.rx, OUTER_RING.rz, 200, -12), half: 5, kind: "ring", old: false });

  // The Vorstädte, out from the Gräben through the old gates.
  const out = (name: string, a: number, bend: number) => {
    const x = G.x + INNER_RING.rx * Math.cos(a * deg), z = G.z + INNER_RING.rz * Math.sin(a * deg);
    streets.push({ name, points: radial(x, z, a, bend, random), half: 4, kind: "vorstadt", old: true });
  };
  out("Spalenvorstadt", 150, 0.6);
  out("Steinenvorstadt", 112, -0.4);
  out("Aeschenvorstadt", 62, 0.5);
  out("St. Alban-Vorstadt", 22, -0.7);
  // St. Johanns-Vorstadt follows the river downstream, behind the riverfront row.
  const johann = riverBank(1, 30).filter(([x, z]) => x < -40 && z > MAP.minZ);
  streets.push({ name: "St. Johanns-Vorstadt", points: [[G.x - INNER_RING.rx * 0.97, G.z - 10], ...johann], half: 4, kind: "vorstadt", old: true });

  // Old-town lanes inside the Gräben: winding down from the ring towards the Marktplatz and the river.
  for (let i = 0; i < 11; i++) {
    const a = (175 - i * 17 + (random() - 0.5) * 8) * deg;
    const from = [G.x + INNER_RING.rx * Math.cos(a), G.z + INNER_RING.rz * Math.sin(a)] as const;
    const to = [G.x + (random() - 0.5) * 60, G.z + 6 + random() * 10] as const;
    streets.push({ name: `Gasse ${i + 1}`, points: lane(from, to, random), half: 2.2, kind: "lane", old: true });
  }

  // Kleinbasel: its own small ring north of the bridge, lanes inside, and streets out to the north.
  streets.push({ name: "Kleinbasel Ring", points: arc(K.x, K.z, KLEIN_RING.rx, KLEIN_RING.rz, 172, 368), half: 4, kind: "ring", old: true });
  for (let i = 0; i < 6; i++) {
    const a = (195 + i * 30 + (random() - 0.5) * 10) * deg;
    const from = [K.x + KLEIN_RING.rx * Math.cos(a), K.z + KLEIN_RING.rz * Math.sin(a)] as const;
    streets.push({ name: `Kleinbasel Gasse ${i + 1}`, points: lane(from, [K.x + (random() - 0.5) * 50, K.z - 8], random), half: 2.2, kind: "lane", old: true });
  }
  for (const [name, a, bend] of [["Clarastrasse", 300, -0.3], ["Feldbergstrasse", 228, 0.4], ["Riehenring", 330, -0.6]] as const) {
    const x = K.x + KLEIN_RING.rx * Math.cos(a * deg), z = K.z + KLEIN_RING.rz * Math.sin(a * deg);
    streets.push({ name, points: radial(x, z, a, bend, random), half: 4, kind: "vorstadt", old: false });
  }

  // The newer quarters: gently curving streets on each quarter's own turned grid.
  const quarters = [
    { zone: "west", angle: 28, spacing: [58, 50] },
    { zone: "east", angle: -12, spacing: [62, 52] },
    { zone: "south", angle: 9, spacing: [70, 46] },
    { zone: "kleinbasel", angle: -24, spacing: [56, 50] }
  ] as const;
  for (const q of quarters) {
    const c = Math.cos(q.angle * deg), s = Math.sin(q.angle * deg);
    for (const dir of [0, 1] as const) {
      const spacing = q.spacing[dir];
      for (let k = -14; k <= 14; k++) {
        const phase = random() * 6;
        let run: [number, number][] = [];
        const flush = () => {
          if (run.length > 3) streets.push({ name: `${q.zone} ${dir}-${k}`, points: run, half: 3.5, kind: "quarter", old: false });
          run = [];
        };
        for (let t = -720; t <= 720; t += 10) {
          // Along the line t, across it k · spacing, bowed a little by a slow wave.
          const across = k * spacing + Math.sin(t / 95 + phase) * 7;
          const [u, v] = dir === 0 ? [t, across] : [across, t];
          const x = u * c - v * s, z = u * s + v * c;
          const inside = x > MAP.minX - 10 && x < MAP.maxX + 10 && z > MAP.minZ - 10 && z < MAP.maxZ + 10;
          if (inside && zoneAt(x, z) === q.zone) run.push([x, z]); else flush();
        }
        flush();
      }
    }
  }
  return streets;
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
