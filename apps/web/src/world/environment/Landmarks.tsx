import { useMemo } from "react";
import * as THREE from "three";
import { BARFI, BUSES, HIGHRISES, TRAM_ISLANDS, TRAM_TERMINUS, BADISCHER, MESSE, MUENSTER, STADIUM, STADIUM_TOWER, RAILWAY, RATHAUS, ROCHE, STATION } from "../layout.js";
import { G, kit, type Part } from "../kit.js";
import { PALETTE } from "../textures.js";
import { kitToon } from "../toon.js";
import { Inked } from "./common.js";

const WINDOW = "#ffcf7a";
const pyramid = new THREE.ConeGeometry(0.5 * Math.SQRT2, 1, 4);
/** Half a unit cylinder, open: the station's vaulted glass shed (axis along y before rotation). */
const vault = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true, 0, Math.PI);
/** A half ring: the shed's steel ribs. */
const rib = new THREE.TorusGeometry(1, 0.04, 6, 20, Math.PI);
/** A unit roof prism, its ridge along x: scale it by [length, height, width]. */
const gable = (() => {
  const shape = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  g.translate(0, -0.5, -0.5);
  g.rotateY(Math.PI / 2);
  return g;
})();

/** A block round an open round courtyard (the Rundhofhalle): w × d, court radius r, h tall, centred, standing on y = 0. */
function rundhof(w: number, d: number, r: number, h: number) {
  const shape = new THREE.Shape([new THREE.Vector2(-w / 2, -d / 2), new THREE.Vector2(w / 2, -d / 2), new THREE.Vector2(w / 2, d / 2), new THREE.Vector2(-w / 2, d / 2)]);
  const hole = new THREE.Path();
  hole.absarc(0, 0, r, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 32 });
  g.rotateX(-Math.PI / 2);
  return g;
}

/** A row of lit windows along one face: [x0, x1] at z, or along z at x when `alongZ`. */
function windows(parts: Part[], from: number, to: number, at: number, y: number, size: [number, number], step: number, alongZ = false) {
  for (let t = from + step / 2; t < to; t += step) {
    parts.push({ geometry: G.box, color: WINDOW, position: alongZ ? [at, y, t] : [t, y, at], scale: alongZ ? [0.08, size[1], size[0]] : [size[0], size[1], 0.08] });
  }
}

/**
 * Basel's skyline in a few simple pieces: the red sandstone Münster with its two spires above the
 * river, the red Rathaus with its gold tower on the Marktplatz, the station's long hall with its
 * clock tower, and across the river a white stepped tower.
 */
export function Landmarks() {
  const geometry = useMemo(() => {
    const k: Part[] = [];
    const red = "#b5574a", redDark = "#8f3f37";

    // The Münster: a long nave with a steep patterned roof, two west towers with spires, facing the square.
    {
      const m = MUENSTER, cx = (m.minX + m.maxX) / 2, cz = (m.minZ + m.maxZ) / 2, w = m.maxX - m.minX, d = m.maxZ - m.minZ;
      k.push({ geometry: G.box, color: red, position: [cx + 3, m.height / 2, cz], scale: [w - 6, m.height, d] });
      k.push({ geometry: gable, color: "#4f7a5a", position: [cx + 3, m.height + 3.2, cz], scale: [w - 6, 6.4, d + 0.6] });
      for (let i = 0; i < 5; i++) k.push({ geometry: G.box, color: "#d9b04a", position: [cx - 4 + i * 4.4, m.height + 2.4, m.maxZ - 0.9], rotation: [Math.PI / 4.6, 0, Math.PI / 4], scale: [1.3, 1.3, 0.05] });
      for (const tz of [m.minZ + 2.6, m.maxZ - 2.6]) {
        k.push({ geometry: G.box, color: redDark, position: [m.minX + 3, (m.towers - 8) / 2, tz], scale: [6, m.towers - 8, 5.2] });
        k.push({ geometry: pyramid, color: red, position: [m.minX + 3, m.towers - 4, tz], rotation: [0, Math.PI / 4, 0], scale: [5.4, 8, 4.8] });
        k.push({ geometry: G.box, color: "#151a30", position: [m.minX - 0.01, m.height + 4, tz], scale: [0.1, 3, 1.4] });
      }
      k.push({ geometry: G.box, color: "#2a1d24", position: [m.minX - 0.02, 2.5, cz], scale: [0.1, 5, 3] });
      // The round choir at the east end, under its own conical roof.
      k.push({ geometry: G.cyl, color: red, position: [m.maxX, m.height / 2, cz], scale: [d * 0.9, m.height, d * 0.9] });
      k.push({ geometry: G.cone, color: "#4f7a5a", position: [m.maxX, m.height + 2.6, cz], scale: [d * 0.95, 5.2, d * 0.95] });
      for (const a of [-0.9, -0.3, 0.3, 0.9]) k.push({ geometry: G.box, color: "#e8a64a", position: [m.maxX + Math.cos(a) * d * 0.46, 7.5, cz + Math.sin(a) * d * 0.46], rotation: [0, -a, 0], scale: [0.08, 4.6, 1.1] });
      // Flying buttresses along the north side, over the Pfalz.
      for (let x = m.minX + 9; x < m.maxX - 2; x += 5) k.push({ geometry: G.box, color: redDark, position: [x, m.height * 0.4, m.minZ - 0.8], scale: [1, m.height * 0.8, 1.6] });
      k.push({ geometry: G.cyl, color: WINDOW, position: [m.minX - 0.05, 8.5, cz], rotation: [0, 0, Math.PI / 2], scale: [2.6, 0.1, 2.6] });
      for (let x = m.minX + 9; x < m.maxX - 1; x += 3.6) k.push({ geometry: G.box, color: "#e8a64a", position: [x, 7.5, m.maxZ + 0.02], scale: [1.2, 4.6, 0.08] });
    }

    // The Rathaus along the Marktplatz's east side, facing west: bright red, a gold band under the
    // eaves, three arches into the courtyard, painted windows, and the slim tower with its gold
    // spire at its north end; the roof's ridge runs along the square.
    {
      const r = RATHAUS, cx = (r.minX + r.maxX) / 2, cz = (r.minZ + r.maxZ) / 2, w = r.maxX - r.minX, d = r.maxZ - r.minZ, f = r.minX - 0.05;
      k.push({ geometry: G.box, color: "#d0392b", position: [cx, r.height / 2, cz], scale: [w, r.height, d] });
      k.push({ geometry: gable, color: PALETTE.tile, position: [cx, r.height + 2.2, cz], rotation: [0, Math.PI / 2, 0], scale: [d + 0.4, 4.4, w + 0.4] });
      // Three little gabled dormers with gold edges on the square side.
      for (const z of [cz - 7, cz, cz + 7]) k.push({ geometry: gable, color: "#e0b04f", position: [r.minX + 1.2, r.height + 0.6, z], scale: [3, 2.6, 2.4] });
      k.push({ geometry: G.box, color: "#e0b04f", position: [f, r.height - 0.3, cz], scale: [0.1, 0.5, d] });
      k.push({ geometry: G.box, color: "#e0b04f", position: [f, 5.2, cz], scale: [0.1, 0.3, d] });
      for (let i = -1; i <= 1; i++) {
        k.push({ geometry: G.box, color: "#2a1d24", position: [f - 0.01, 2.3, cz + 2 + i * 4.2], scale: [0.1, 4.4, 3.2] });
        k.push({ geometry: G.cyl, color: "#2a1d24", position: [f - 0.01, 4.5, cz + 2 + i * 4.2], rotation: [0, 0, Math.PI / 2], scale: [3.2, 0.1, 3.2] });
      }
      windows(k, r.minZ + 1, r.maxZ - 1, f, 8, [1.4, 2.2], 3.2, true);
      windows(k, r.minZ + 1, r.maxZ - 1, f, 11.8, [1.4, 1.8], 3.2, true);
      windows(k, r.minX + 1, r.maxX - 1, r.maxZ + 0.05, 8, [1.4, 2], 3.4);
      // Painted figures between the upper windows (a band of colour).
      for (let z = r.minZ + 3; z < r.maxZ - 2; z += 3.2) k.push({ geometry: G.box, color: z % 2 < 1 ? "#3f7a4a" : "#e0b04f", position: [f - 0.02, 10, z], scale: [0.05, 1.2, 0.9] });
      const tz = r.minZ + 2.4, tx = r.minX + 2.4;
      k.push({ geometry: G.box, color: "#c4352a", position: [tx, (r.height + 13) / 2, tz], scale: [3.6, r.height + 13, 3.6] });
      k.push({ geometry: G.box, color: "#e0b04f", position: [tx, r.height + 11, tz], scale: [3.8, 0.4, 3.8] });
      k.push({ geometry: G.cyl, color: "#f5f2e8", position: [tx - 1.85, r.height + 9, tz], rotation: [0, 0, Math.PI / 2], scale: [1.8, 0.1, 1.8] });
      k.push({ geometry: pyramid, color: "#e0b04f", position: [tx, r.height + 16, tz], rotation: [0, Math.PI / 4, 0], scale: [3.8, 6, 3.8] });
    }

    // The Barfüsserkirche on the Barfüsserplatz: a long, tall Gothic nave of red sandstone under a
    // steep tiled roof, a higher choir at its east end, a slim ridge turret, tall lancet windows.
    {
      const cs = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: string) => k.push({ geometry: G.box, color, position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], scale: [x1 - x0, y1 - y0, z1 - z0] });
      const c = BARFI.church, cz = (c.minZ + c.maxZ) / 2, d = c.maxZ - c.minZ, choir = c.maxX - 10;
      cs(c.minX, choir, c.minZ, c.maxZ, 0, c.height, "#b5654f");
      cs(choir, c.maxX, c.minZ + 1.5, c.maxZ - 1.5, 0, c.height + 3, "#b5654f");
      k.push({ geometry: gable, color: "#8a3f33", position: [(c.minX + choir) / 2, c.height + 4, cz], scale: [choir - c.minX, 8, d] });
      k.push({ geometry: gable, color: "#8a3f33", position: [(choir + c.maxX) / 2, c.height + 3 + 3.5, cz], scale: [c.maxX - choir, 7, d - 3] });
      k.push({ geometry: G.box, color: "#3f5f5a", position: [c.minX + 10, c.height + 10, cz], scale: [1.6, 4, 1.6] });
      k.push({ geometry: G.cone, color: "#3f5f5a", position: [c.minX + 10, c.height + 14, cz], scale: [1.4, 4, 1.4] });
      for (let x = c.minX + 3; x < c.maxX - 1; x += 4) for (const z of [c.minZ - 0.06, c.maxZ + 0.06]) k.push({ geometry: G.box, color: WINDOW, position: [x, c.height * 0.5, z], scale: [1.2, c.height * 0.6, 0.1] });
    }

    // Basel SBB, after the real station: a neo-baroque sandstone front facing the Centralbahnplatz,
    // a huge glazed arched window between two clock towers under curved hoods, the entrances beneath
    // the towers, long arcaded wings, and behind it the arched glass train shed over the platforms.
    {
      const s = STATION, cx = (s.minX + s.maxX) / 2, cz = (s.minZ + s.maxZ) / 2, d = s.maxZ - s.minZ, fz = s.minZ;
      const stone = "#dcc6a0", trim = "#c4a982", slate = "#4a5466", hood = "#3f5f5a";
      const st0 = k.length;
      // The two wings, with a dark mansard roof and two rows of arched, lit windows.
      for (const [x0, x1] of [[s.minX, cx - 17], [cx + 17, s.maxX]] as const) {
        const wx = (x0 + x1) / 2, ww = x1 - x0;
        k.push({ geometry: G.box, color: stone, position: [wx, s.height / 2, cz], scale: [ww, s.height, d] });
        k.push({ geometry: gable, color: slate, position: [wx, s.height + 2, cz], scale: [ww, 4, d] });
        k.push({ geometry: G.box, color: trim, position: [wx, s.height - 0.4, fz - 0.06], scale: [ww, 0.8, 0.12] });
        for (let x = x0 + 2.4; x < x1 - 1.2; x += 3.6) for (const [y, hgt] of [[3.6, 4.4], [9.2, 3.2]] as const) {
          k.push({ geometry: G.box, color: WINDOW, position: [x, y, fz - 0.05], scale: [1.8, hgt, 0.08] });
          k.push({ geometry: G.cyl, color: WINDOW, position: [x, y + hgt / 2, fz - 0.05], rotation: [Math.PI / 2, 0, 0], scale: [1.8, 0.08, 1.8] });
        }
      }
      // The central hall: taller, with the great glazed arch and its mullions.
      k.push({ geometry: G.box, color: stone, position: [cx, 10, cz], scale: [34, 20, d] });
      k.push({ geometry: gable, color: slate, position: [cx, 22, cz], scale: [34, 4, d] });
      k.push({ geometry: G.box, color: WINDOW, position: [cx, 9, fz - 0.06], scale: [14, 10, 0.1] });
      k.push({ geometry: G.cyl, color: WINDOW, position: [cx, 14, fz - 0.06], rotation: [Math.PI / 2, 0, 0], scale: [14, 0.1, 14] });
      k.push({ geometry: G.box, color: trim, position: [cx, 19.4, fz - 0.07], scale: [34, 1, 0.14] });
      for (const dx of [-4.5, -1.5, 1.5, 4.5]) k.push({ geometry: G.box, color: "#5a4a3a", position: [cx + dx, 11, fz - 0.12], scale: [0.25, 14, 0.06] });
      for (const y of [7, 11]) k.push({ geometry: G.box, color: "#5a4a3a", position: [cx, y, fz - 0.12], scale: [14, 0.25, 0.06] });
      k.push({ geometry: G.box, color: "#2b2c33", position: [cx, 1.8, fz - 0.08], scale: [8, 3.6, 0.1] });
      // The SBB sign over the arch.
      k.push({ geometry: G.box, color: "#d8392b", position: [cx, 21, fz - 0.2], scale: [6, 1.6, 0.2] });
      k.push({ geometry: G.box, color: "#f5f2e8", position: [cx, 21, fz - 0.32], scale: [4.4, 0.4, 0.05] });
      // The clock towers, each with an entrance at its foot, a clock, and a curved hood.
      for (const tx of [cx - 20, cx + 20]) {
        k.push({ geometry: G.box, color: stone, position: [tx, 13, fz + 2.4], scale: [6, 26, 6] });
        k.push({ geometry: G.box, color: trim, position: [tx, 26.2, fz + 2.4], scale: [6.6, 0.6, 6.6] });
        k.push({ geometry: G.sphere, color: hood, position: [tx, 26.5, fz + 2.4], scale: [6.2, 8, 6.2] });
        k.push({ geometry: G.cyl, color: "#e0b04f", position: [tx, 31, fz + 2.4], scale: [0.25, 2, 0.25] });
        k.push({ geometry: G.cyl, color: "#f5f2e8", position: [tx, 21.5, fz - 0.62], rotation: [Math.PI / 2, 0, 0], scale: [3.4, 0.1, 3.4] });
        k.push({ geometry: G.box, color: "#2b2c33", position: [tx, 21.9, fz - 0.7], scale: [0.2, 1.4, 0.05] });
        k.push({ geometry: G.box, color: "#2b2c33", position: [tx + 0.5, 21.5, fz - 0.7], scale: [1, 0.2, 0.05] });
        k.push({ geometry: G.box, color: "#2b2c33", position: [tx, 2.6, fz - 0.62], scale: [3.4, 5.2, 0.1] });
        k.push({ geometry: G.cyl, color: "#2b2c33", position: [tx, 5.2, fz - 0.62], rotation: [Math.PI / 2, 0, 0], scale: [3.4, 0.1, 3.4] });
      }
      // A grand station: everything above, a quarter taller.
      for (let i = st0; i < k.length; i++) { const p = k[i]!; if (p.position) p.position = [p.position[0], p.position[1] * 1.25, p.position[2]]; if (p.scale) p.scale = [p.scale[0], p.scale[1] * 1.25, p.scale[2]]; }
      // The train shed: an arched glass roof over the platforms, on steel ribs.
      const shedZ = (s.maxZ + 1 + RAILWAY.maxZ) / 2, shedL = s.maxX - s.minX + 40, R = (RAILWAY.maxZ - s.maxZ - 1) / 2;
      k.push({ geometry: vault, color: "#9cc3dc", position: [cx, 2, shedZ], rotation: [0, 0, Math.PI / 2], scale: [R, shedL, R] });
      for (let x = cx - shedL / 2; x <= cx + shedL / 2 + 0.1; x += 8) {
        k.push({ geometry: rib, color: "#4a4f5c", position: [x, 2, shedZ], rotation: [0, Math.PI / 2, 0], scale: [R, R, 0.3] });
        for (const dz of [-R, R]) k.push({ geometry: G.box, color: "#4a4f5c", position: [x, 1, shedZ + dz], scale: [0.4, 2, 0.4] });
      }
      // Platforms under the shed: along the station, and an island between the two tracks.
      const [ta, tb] = RAILWAY.tracks;
      k.push({ geometry: G.box, color: "#b7b2a8", position: [cx, 0.45, (s.maxZ + ta - 1.8) / 2], scale: [shedL - 4, 0.9, ta - 1.8 - s.maxZ] });
      k.push({ geometry: G.box, color: "#b7b2a8", position: [cx, 0.45, (ta + tb) / 2], scale: [shedL - 4, 0.9, tb - ta - 3.6] });
    }

    // Centralbahnplatz: tram stop islands running straight at the station, each with a long glass
    // shelter, a roof on posts, a sign, and lights under it.
    for (const t of TRAM_ISLANDS) {
      const len = t.maxZ - t.minZ, cz = (t.minZ + t.maxZ) / 2;
      k.push(
        { geometry: G.box, color: "#b7b2a8", position: [t.x, 0.25, cz], scale: [3, 0.3, len] },
        { geometry: G.box, color: "#3a3e48", position: [t.x, 3.1, cz], scale: [2.8, 0.18, len - 4] },
        { geometry: G.box, color: "#9fc0d8", position: [t.x + 0.9 * Math.sign(t.x - 40), 1.7, cz], scale: [0.06, 2.4, len - 6] },
        { geometry: G.box, color: "#2f8f4e", position: [t.x, 3.7, t.maxZ - 1.5], scale: [1.6, 0.9, 0.12] }
      );
      for (let z = t.minZ + 2.5; z < t.maxZ - 1; z += 5) {
        k.push({ geometry: G.box, color: "#3a3e48", position: [t.x, 1.65, z], scale: [0.14, 2.9, 0.14] });
        k.push({ geometry: G.box, color: "#fff2c8", position: [t.x, 3.0, z + 2.5], scale: [1, 0.05, 1.2] });
      }
    }

    // The terminus: more islands with shelters, rails between them, trams waiting at the platforms.
    {
      const T = TRAM_TERMINUS, len = T.maxZ - T.minZ, cz = (T.minZ + T.maxZ) / 2;
      for (const x of T.islands) {
        k.push(
          { geometry: G.box, color: "#b7b2a8", position: [x, 0.25, cz], scale: [3, 0.3, len - 6] },
          { geometry: G.box, color: "#3a3e48", position: [x, 3.1, cz], scale: [2.8, 0.18, len - 14] },
          { geometry: G.box, color: "#9fc0d8", position: [x, 1.7, cz], scale: [0.06, 2.4, len - 18] },
          { geometry: G.box, color: "#2f8f4e", position: [x, 3.7, T.maxZ - 5], scale: [1.6, 0.9, 0.12] }
        );
        for (let z = T.minZ + 7; z < T.maxZ - 6; z += 5) k.push({ geometry: G.box, color: "#3a3e48", position: [x, 1.65, z], scale: [0.14, 2.9, 0.14] });
      }
      for (const x of T.tracks) for (const d of [-0.72, 0.72]) k.push({ geometry: G.box, color: "#8d8f98", position: [x + d, 0.06, cz], scale: [0.1, 0.06, len] });
      for (const w of T.waiting) {
        const L = 30;
        k.push(
          { geometry: G.box, color: w.color, position: [w.x, 1.85, w.z], scale: [2.4, 2.9, L] },
          { geometry: G.box, color: "#1d2233", position: [w.x, 2.3, w.z], scale: [2.46, 1.1, L - 2] },
          { geometry: G.box, color: "#e8e2d6", position: [w.x, 3.35, w.z], scale: [2.3, 0.1, L - 1] },
          { geometry: G.box, color: "#3a3e48", position: [w.x, 3.7, w.z], scale: [0.6, 0.6, 3] }
        );
        for (let i = 0; i < 6; i++) k.push({ geometry: G.box, color: WINDOW, position: [w.x, 2.3, w.z - L / 2 + 2.5 + i * 5], scale: [2.48, 0.8, 3.2] });
      }
    }

    // Buses waiting on the Centralbahnplatz, nose to tail along the kerb.
    for (const b of BUSES) {
      const from = k.length;
      const stripe = b.color === "#f4f2ec" ? "#2f8f4e" : "#f4f2ec";
      k.push(
        { geometry: G.box, color: b.color, position: [b.x, 1.75, b.z], scale: [12, 2.7, 2.55] },
        { geometry: G.box, color: WINDOW, position: [b.x + 0.4, 2.15, b.z], scale: [10.4, 1.05, 2.58] },
        { geometry: G.box, color: "#1d2233", position: [b.x - 5.6, 2.1, b.z], scale: [0.85, 1.5, 2.5] },
        { geometry: G.box, color: stripe, position: [b.x, 1.15, b.z], scale: [12.02, 0.28, 2.57] },
        { geometry: G.box, color: "#d9dde4", position: [b.x + 1.5, 3.25, b.z], scale: [5, 0.35, 1.9] },
        { geometry: G.box, color: "#ffb347", position: [b.x - 6.02, 2.85, b.z], scale: [0.06, 0.35, 1.7] },
        { geometry: G.box, color: "#2b2c33", position: [b.x - 2.5, 1.45, b.z + 1.28], scale: [1.2, 2.1, 0.04] },
        { geometry: G.box, color: "#2b2c33", position: [b.x + 2.5, 1.45, b.z + 1.28], scale: [1.2, 2.1, 0.04] },
        { geometry: G.box, color: "#fff3c4", position: [b.x - 6.02, 0.9, b.z - 0.85], scale: [0.06, 0.25, 0.4] },
        { geometry: G.box, color: "#fff3c4", position: [b.x - 6.02, 0.9, b.z + 0.85], scale: [0.06, 0.25, 0.4] }
      );
      for (const wx of [-3.6, 3.4]) for (const wz of [-1.15, 1.15]) {
        k.push({ geometry: G.cyl, color: "#1b1c22", position: [b.x + wx, 0.55, b.z + wz], rotation: [Math.PI / 2, 0, 0], scale: [1, 0.3, 1] });
      }
      // Turned to run north–south: rotate the bus's parts a quarter turn about its centre.
      if (b.alongZ) for (let i = from; i < k.length; i++) {
        const p = k[i]!, [px, py, pz] = p.position ?? [0, 0, 0], dx = px - b.x, dz = pz - b.z;
        p.position = [b.x - dz, py, b.z + dx];
        const r = p.rotation ?? [0, 0, 0];
        p.rotation = r[0] ? [0, 0, Math.PI / 2] : [r[0], r[1] + Math.PI / 2, r[2]];
      }
    }

    // Glass highrises, behind the casino and round the city: banded by storey, flat crowns.
    HIGHRISES.forEach((b, i) => {
      const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2, w = b.maxX - b.minX, d = b.maxZ - b.minZ;
      const body = ["#7fa3cc", "#6f9bb0", "#8a9cc0", "#7590b8"][i % 4]!, band = ["#2c3f66", "#24485a", "#36406a", "#2a3c60"][i % 4]!;
      k.push({ geometry: G.box, color: body, position: [cx, b.height / 2, cz], scale: [w, b.height, d] });
      let n = 41 + i * 17;
      for (let f = 1.4; f < b.height - 1; f += 3.4) {
        n = (n * 16807) % 2147483647;
        k.push({ geometry: G.box, color: n % 4 === 0 ? "#ffd58f" : band, position: [cx, f, cz], scale: [w + 0.08, 1.9, d + 0.08] });
      }
      k.push({ geometry: G.box, color: "#5d6478", position: [cx, b.height + 1.2, cz], scale: [w - 4, 2.4, d - 4] });
      if (i % 3 === 1) k.push({ geometry: G.cyl, color: "#c9ced8", position: [cx, b.height + 6, cz], scale: [0.35, 8, 0.35] });
    });

    // The Roche campus: two white stepped towers and lower white buildings, all banded in dark glass.
    {
      const white = "#f3f4f6", glass = "#3c4a68", lit = "#ffd58f", rail = "#c9ced8";
      /** A white box banded with dark glass storey by storey, some bands lit, on every face. */
      const banded = (minX: number, maxX: number, minZ: number, maxZ: number, y0: number, h: number, seed: number) => {
        const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2, w = maxX - minX, d = maxZ - minZ;
        k.push({ geometry: G.box, color: white, position: [cx, y0 + h / 2, cz], scale: [w, h, d] });
        let n = seed;
        for (let f = 1.2; f < h - 0.8; f += 3.3) {
          n = (n * 16807) % 2147483647;
          const color = n % 5 === 0 ? lit : glass;
          k.push({ geometry: G.box, color, position: [cx, y0 + f, cz], scale: [w + 0.08, 1.25, d + 0.08] });
        }
        k.push({ geometry: G.box, color: rail, position: [cx, y0 + h + 0.4, cz], scale: [w - 0.6, 0.8, d - 0.6] });
      };
      ROCHE.towers.forEach((t, ti) => {
        let y = 0;
        // Straight on the east, stepping back from the west, storey block by block.
        t.steps.forEach((h, i) => {
          banded(t.minX + i * t.setback, t.maxX, t.minZ, t.maxZ, y, h, 7 + ti * 31 + i);
          y += h;
        });
        const topMin = t.minX + (t.steps.length - 1) * t.setback;
        k.push({ geometry: G.box, color: "#dfe2e8", position: [(topMin + t.maxX) / 2, y + 1.6, (t.minZ + t.maxZ) / 2], scale: [t.maxX - topMin - 4, 3.2, t.maxZ - t.minZ - 4] });
        k.push({ geometry: G.cyl, color: "#c9ced8", position: [t.maxX - 4, y + 7, (t.minZ + t.maxZ) / 2], scale: [0.4, 10, 0.4] });
      });
      ROCHE.buildings.forEach((b, i) => banded(b.minX, b.maxX, b.minZ, b.maxZ, 0, b.h, 101 + i * 13));
    }

    /** A box from its bounds and its bottom and top. */
    const slab = (minX: number, maxX: number, minZ: number, maxZ: number, y0: number, y1: number, color: string) =>
      k.push({ geometry: G.box, color, position: [(minX + maxX) / 2, (y0 + y1) / 2, (minZ + maxZ) / 2], scale: [maxX - minX, y1 - y0, maxZ - minZ] });

    // Messe Basel, as in the aerial photo: the paved Messeplatz; Halle 1 in its silver skin of woven
    // aluminium bands, a dark solar roof, and its upper storeys bridging the square round the City
    // Lounge; the 1950s Rundhofhalle round its round courtyard, with the clock tower on the square;
    // the dark glass Messeturm; and the round Musical Theater.
    {
      const P = MESSE.plaza, T = MESSE.tower, H1 = MESSE.hall1, B = MESSE.bridge, L = MESSE.lounge, RH = MESSE.rundhof, C = MESSE.clock, TH = MESSE.theater;
      const skin = "#b9bec8", weave = "#868c99", solar = "#2c3346";
      slab(P.minX, P.maxX, P.minZ, P.maxZ, 0, 0.12, "#aaa49b");
      const woven = (minX: number, maxX: number, minZ: number, maxZ: number, y0: number, y1: number) => {
        slab(minX, maxX, minZ, maxZ, y0, y1, skin);
        for (let y = y0 + 1; y < y1 - 0.4; y += 1.6) slab(minX - 0.06, maxX + 0.06, minZ - 0.06, maxZ + 0.06, y, y + 0.4, weave);
      };
      // Halle 1: a lit glass ground floor, the woven storeys, solar panels on the roof.
      slab(H1.minX, H1.maxX, H1.minZ, H1.maxZ, 0, 4, "#ffd58f");
      woven(H1.minX, H1.maxX, H1.minZ, H1.maxZ, 4, H1.height);
      slab(H1.minX + 3, H1.maxX - 3, H1.minZ + 3, H1.maxZ - 3, H1.height, H1.height + 0.3, solar);
      // Its upper storeys over the square, open round the City Lounge.
      const h0 = L.x - L.r, h1 = L.x + L.r, z0 = L.z - L.r, z1 = L.z + L.r;
      woven(B.minX, h0, B.minZ, B.maxZ, B.bottom, B.top);
      woven(h1, B.maxX, B.minZ, B.maxZ, B.bottom, B.top);
      woven(h0, h1, B.minZ, z0, B.bottom, B.top);
      woven(h0, h1, z1, B.maxZ, B.bottom, B.top);
      // Solar panels on top, leaving the opening clear.
      slab(B.minX + 2, h0 - 1, B.minZ, B.maxZ - 2, B.top, B.top + 0.3, solar);
      slab(h1 + 1, B.maxX - 2, B.minZ, B.maxZ - 2, B.top, B.top + 0.3, solar);
      slab(h0 - 1, h1 + 1, B.minZ, z0 - 1, B.top, B.top + 0.3, solar);
      slab(h0 - 1, h1 + 1, z1 + 1, B.maxZ - 2, B.top, B.top + 0.3, solar);
      k.push({ geometry: G.cyl, color: "#ffcf7a", position: [L.x, (B.bottom + B.top) / 2, L.z], scale: [L.r * 2 - 0.4, B.top - B.bottom - 0.2, L.r * 2 - 0.4] });
      k.push({ geometry: G.cyl, color: "#ffe2a8", position: [L.x, B.bottom - 0.05, L.z], scale: [L.r * 2 - 0.6, 0.1, L.r * 2 - 0.6] });
      for (const x of [B.minX + 1.5, B.maxX - 1.5]) slab(x - 1.5, x + 1.5, B.maxZ - 3, B.maxZ, 0, B.bottom, "#9aa0ac");
      // The Rundhofhalle: pale stone, rows of lit windows, a grey roof round the open round court.
      const rx = (RH.minX + RH.maxX) / 2, rz = (RH.minZ + RH.maxZ) / 2;
      k.push({ geometry: rundhof(RH.maxX - RH.minX, RH.maxZ - RH.minZ, RH.court, RH.height), color: "#d8cdb6", position: [rx, 0, rz] });
      k.push({ geometry: rundhof(RH.maxX - RH.minX - 1, RH.maxZ - RH.minZ - 1, RH.court + 0.5, 0.4), color: "#6d6f78", position: [rx, RH.height, rz] });
      for (const y of [3, 7.5, 11]) {
        windows(k, RH.minX + 1, RH.maxX - 1, RH.maxZ + 0.02, y, [2.2, 1.6], 4);
        windows(k, RH.minX + 1, RH.maxX - 1, RH.minZ - 0.02, y, [2.2, 1.6], 4);
        windows(k, RH.minZ + 1, RH.maxZ - 1, RH.minX - 0.02, y, [2.2, 1.6], 4, true);
        windows(k, RH.minZ + 1, RH.maxZ - 1, RH.maxX + 0.02, y, [2.2, 1.6], 4, true);
      }
      k.push({ geometry: G.cyl, color: "#b9a27c", position: [rx, 0.1, rz], scale: [RH.court * 2 - 0.2, 0.1, RH.court * 2 - 0.2] });
      // The clock tower on the square: slim and pale, a clock on each face near the top.
      const cx = (C.minX + C.maxX) / 2, cz = (C.minZ + C.maxZ) / 2, cw = C.maxX - C.minX;
      slab(C.minX, C.maxX, C.minZ, C.maxZ, 0, C.height, "#e6e1d6");
      slab(C.minX - 0.3, C.maxX + 0.3, C.minZ - 0.3, C.maxZ + 0.3, C.height, C.height + 0.6, "#6d6f78");
      for (const [dx, dz, ry] of [[0, cw / 2, 0], [0, -cw / 2, 0], [cw / 2, 0, Math.PI / 2], [-cw / 2, 0, Math.PI / 2]] as const) {
        k.push({ geometry: G.box, color: "#fffaf0", position: [cx + dx * 1.02, C.height - 3, cz + dz * 1.02], rotation: [0, ry, 0], scale: [3.2, 3.2, 0.1] });
        k.push({ geometry: G.box, color: "#1d1e24", position: [cx + dx * 1.06, C.height - 2.6, cz + dz * 1.06], rotation: [0, ry, 0], scale: [0.18, 1.2, 0.05] });
        k.push({ geometry: G.box, color: "#1d1e24", position: [cx + dx * 1.06 + (ry ? 0 : 0.4), C.height - 3, cz + dz * 1.06 + (ry ? 0.4 : 0)], rotation: [0, ry, 0], scale: [0.9, 0.16, 0.05] });
      }
      // The Messeturm: dark glass, lit storey bands, a crown and mast.
      const tx = (T.minX + T.maxX) / 2, tz = (T.minZ + T.maxZ) / 2;
      slab(T.minX, T.maxX, T.minZ, T.maxZ, 0, T.height, "#2f3a55");
      let n = 977;
      for (let y = 2; y < T.height - 2; y += 3) {
        n = (n * 16807) % 2147483647;
        slab(T.minX - 0.06, T.maxX + 0.06, T.minZ - 0.06, T.maxZ + 0.06, y, y + 1.1, n % 3 === 0 ? "#ffd58f" : "#4d6a9a");
      }
      slab(T.minX + 1, T.maxX - 1, T.minZ + 1, T.maxZ - 1, T.height, T.height + 2.5, "#3a4560");
      k.push({ geometry: G.cyl, color: "#c9ced8", position: [tx, T.height + 8, tz], scale: [0.35, 10, 0.35] });
      // The Musical Theater: a round drum under a low dome.
      k.push({ geometry: G.cyl, color: "#c9b48e", position: [TH.x, TH.height / 2, TH.z], scale: [TH.r * 2, TH.height, TH.r * 2] });
      k.push({ geometry: G.cyl, color: "#ffd58f", position: [TH.x, 2, TH.z], scale: [TH.r * 2 + 0.1, 2.2, TH.r * 2 + 0.1] });
      k.push({ geometry: G.sphere, color: "#8f4a3a", position: [TH.x, TH.height, TH.z], scale: [TH.r * 2, 5, TH.r * 2] });
    }

    // St. Jakob-Park: the stands stepping down to a floodlit pitch, the roof round them, and the
    // facade in FC Basel's red and blue, glowing at night.
    {
      const S = STADIUM, red = "#ff3d55", blue = "#4a78ff";
      /** The ring between the stadium's outline inset by `a` and by `b`, from y0 to y1. */
      const ring = (a: number, b: number, y0: number, y1: number, color: string) => {
        slab(S.minX + a, S.maxX - a, S.minZ + a, S.minZ + b, y0, y1, color);
        slab(S.minX + a, S.maxX - a, S.maxZ - b, S.maxZ - a, y0, y1, color);
        slab(S.minX + a, S.minX + b, S.minZ + b, S.maxZ - b, y0, y1, color);
        slab(S.maxX - b, S.maxX - a, S.minZ + b, S.maxZ - b, y0, y1, color);
      };
      // The facade: panels in red and blue, row by row.
      ring(0, 1.4, 0, S.height, "#2b2f3c");
      for (let i = 0, y = 1; y < S.height - 1.5; i++, y += 2.6) ring(-0.08, 1.48, y, y + 1.9, i % 2 ? blue : red);
      // The stands: three tiers, seats in red.
      const tiers = [[1.4, 8, 17], [8, 14.5, 11], [14.5, 21, 5]] as const;
      for (const [a, b, h] of tiers) { ring(a, b, 0, h - 0.5, "#4a4f5e"); ring(a, b, h - 0.5, h, "#b8242f"); }
      // The pitch, floodlit, with its lines.
      const pc = S.pitch, px = (pc.minX + pc.maxX) / 2, pz = (pc.minZ + pc.maxZ) / 2;
      slab(S.minX + 21, S.maxX - 21, S.minZ + 21, S.maxZ - 21, 0, 0.15, "#3d8a45");
      slab(pc.minX, pc.maxX, pc.minZ, pc.maxZ, 0.15, 0.2, "#4fae58");
      for (let x = pc.minX + 4; x < pc.maxX; x += 8) slab(x, x + 4, pc.minZ, pc.maxZ, 0.2, 0.22, "#5cbd64");
      slab(px - 0.15, px + 0.15, pc.minZ, pc.maxZ, 0.22, 0.25, "#f2f2ea");
      for (const z of [pc.minZ, pc.maxZ - 0.3]) slab(pc.minX, pc.maxX, z, z + 0.3, 0.22, 0.25, "#f2f2ea");
      for (const x of [pc.minX, pc.maxX - 0.3]) slab(x, x + 0.3, pc.minZ, pc.maxZ, 0.22, 0.25, "#f2f2ea");
      k.push({ geometry: G.torus, color: "#f2f2ea", position: [px, 0.24, pz], rotation: [Math.PI / 2, 0, 0], scale: [8.4, 8.4, 0.5] });
      // The roof over the stands, and floodlights along its inner edge.
      ring(-0.5, 13, S.height, S.height + 1.4, "#3a3f4c");
      for (let x = S.minX + 16; x < S.maxX - 12; x += 12) for (const z of [S.minZ + 13.2, S.maxZ - 13.6]) slab(x, x + 3, z, z + 0.4, S.height - 0.6, S.height, "#fff6d6");
    }
    // The St. Jakob-Turm: slim green-blue glass beside the stadium, banded, with a slanted crown.
    {
      const t = STADIUM_TOWER, cx = (t.minX + t.maxX) / 2, cz = (t.minZ + t.maxZ) / 2;
      slab(t.minX, t.maxX, t.minZ, t.maxZ, 0, t.height, "#5f9fb0");
      let n = 4211;
      for (let y = 1.6; y < t.height - 1; y += 3.1) {
        n = (n * 16807) % 2147483647;
        slab(t.minX - 0.06, t.maxX + 0.06, t.minZ - 0.06, t.maxZ + 0.06, y, y + 1.2, n % 4 === 0 ? "#ffd58f" : "#2f5866");
      }
      k.push({ geometry: G.box, color: "#5f9fb0", position: [cx, t.height + 1.5, cz], rotation: [0, 0, 0.3], scale: [t.maxX - t.minX - 0.5, 3, t.maxZ - t.minZ] });
    }
    // The Badischer Bahnhof: pale sandstone with lit arched windows along its front, a taller hall
    // in the middle, the clock tower at the front, the forecourt; behind it the tracks run north
    // under the platform canopies (see Railway.tsx).
    {
      const { building: B, hall: H, tower: T, forecourt: F } = BADISCHER;
      const stone = "#d6c3a0", trim = "#b49a74", roof = "#5b6470";
      slab(F.minX, F.maxX, F.minZ, F.maxZ, 0, 0.14, "#b8b2a8");
      // The long building, its roof, and rows of windows on the front (west) face.
      slab(B.minX, B.maxX, B.minZ, B.maxZ, 0, B.height, stone);
      slab(B.minX - 0.1, B.maxX + 0.1, B.minZ - 0.1, B.maxZ + 0.1, B.height - 0.8, B.height, trim);
      k.push({ geometry: gable, color: roof, position: [(B.minX + B.maxX) / 2, B.height + 2, (B.minZ + B.maxZ) / 2], rotation: [0, Math.PI / 2, 0], scale: [B.maxZ - B.minZ, 4, B.maxX - B.minX + 1] });
      windows(k, B.minZ + 2, B.maxZ - 2, B.minX - 0.04, 3, [1.6, 2.6], 4, true);
      windows(k, B.minZ + 2, B.maxZ - 2, B.minX - 0.04, 8, [1.4, 1.8], 4, true);
      // The central hall, taller, with a great arched window to the forecourt.
      slab(H.minX, H.maxX, H.minZ, H.maxZ, 0, H.height, stone);
      slab(H.minX - 0.1, H.maxX + 0.1, H.minZ - 0.1, H.maxZ + 0.1, H.height - 1, H.height, trim);
      k.push({ geometry: gable, color: roof, position: [(H.minX + H.maxX) / 2, H.height + 3, (H.minZ + H.maxZ) / 2], rotation: [0, Math.PI / 2, 0], scale: [H.maxZ - H.minZ, 6, H.maxX - H.minX + 1] });
      const hz = (H.minZ + H.maxZ) / 2;
      k.push({ geometry: G.box, color: WINDOW, position: [H.minX - 0.05, 7, hz], scale: [0.1, 10, 12] });
      k.push({ geometry: vault, color: WINDOW, position: [H.minX - 0.05, 12, hz], rotation: [0, 0, Math.PI / 2], scale: [6, 0.1, 6] });
      for (let i = -2; i <= 2; i++) k.push({ geometry: G.box, color: trim, position: [H.minX - 0.12, 8, hz + i * 2.4], scale: [0.12, 13, 0.25] });
      // The clock tower: sandstone, a clock on each face, a steep roof and a little lantern on top.
      const tx = (T.minX + T.maxX) / 2, tz = (T.minZ + T.maxZ) / 2, tw = T.maxX - T.minX;
      slab(T.minX, T.maxX, T.minZ, T.maxZ, 0, T.height, stone);
      slab(T.minX - 0.4, T.maxX + 0.4, T.minZ - 0.4, T.maxZ + 0.4, T.height - 7, T.height - 6.4, trim);
      for (const [dx, dz, ry] of [[0, 1, 0], [0, -1, 0], [1, 0, Math.PI / 2], [-1, 0, Math.PI / 2]] as const) {
        const px = tx + dx * (tw / 2 + 0.06), pz = tz + dz * (tw / 2 + 0.06);
        k.push({ geometry: G.cyl, color: "#fffaf0", position: [px, T.height - 3.4, pz], rotation: [Math.PI / 2, ry, 0], scale: [4, 0.1, 4] });
        k.push({ geometry: G.box, color: "#1d1e24", position: [px + dx * 0.08, T.height - 2.8, pz + dz * 0.08], rotation: [0, ry, 0], scale: [0.2, 1.3, 0.05] });
        k.push({ geometry: G.box, color: "#1d1e24", position: [px + dx * 0.08, T.height - 3.4, pz + dz * 0.08], rotation: [0, ry, 0.0], scale: [1.0, 0.18, 0.05] });
      }
      k.push({ geometry: pyramid, color: roof, position: [tx, T.height + 3, tz], rotation: [0, Math.PI / 4, 0], scale: [tw + 1, 6, tw + 1] });
      k.push({ geometry: G.sphere, color: "#e8c35a", position: [tx, T.height + 6.4, tz], scale: [0.5, 0.5, 0.5] });
    }
    return kit(k);
  }, []);
  return <Inked geometry={geometry} material={kitToon} />;
}
