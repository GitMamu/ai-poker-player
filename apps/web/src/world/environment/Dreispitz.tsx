import { useMemo } from "react";
import { BIRSKOEPFLI_ROW, DREISPITZ, DREISPITZ_ROW, FHMM, KLYBECK_CAMPUS, ST_JAKOB_QUARTER } from "../layout.js";
import { G, kit, type Part } from "../kit.js";
import { asphalt, grass, paving } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { Inked } from "./common.js";
import { plate } from "./Ground.js";

type R = { minX: number; maxX: number; minZ: number; maxZ: number };
const rect = (r: R): [number, number][] => [[r.minX, r.minZ], [r.maxX, r.minZ], [r.maxX, r.maxZ], [r.minX, r.maxZ]];
const raised = (pts: [number, number][], top: number) => { const g = plate(pts, top); g.translate(0, top, 0); return g; };
const WINDOW = "#ffd58f";
const MURAL = ["#ff5a7a", "#ffd23f", "#3fc1ff", "#7a5cff", "#3fd68a", "#ff8a3f"];

/**
 * The Dreispitz: the freight railway with a train of wagons, Oslo- and Florenz-Strasse, the FHNW
 * campus's Freilager-Platz, the Schaulager with its screens, Helsinki Dreispitz, BIG's Transitlager
 * with its zig-zag flats, Kunsthaus Baselland under its sheds, and warehouses with loading docks.
 */
export function Dreispitz() {
  const m = useMemo(() => ({
    yard: toon({ map: paving([1 / 5, 1 / 5], "#b3a998") }),
    platz: toon({ map: paving([1 / 2.4, 1 / 2.4], "#cfc5b2") }),
    lawn: toon({ map: grass([1 / 4, 1 / 4]) }),
    road: toon({ map: asphalt([1, 12]) }),
    roadX: toon({ map: asphalt([12, 1]) }),
    gravel: toon({ color: "#6d6660" }),
    path: toon({ color: "#d8c89e" }),
    water: toon({ color: "#4a8fd0" })
  }), []);

  const D = DREISPITZ, A = D.area;
  const ground = useMemo(() => ({
    yard: raised(rect(A), 0.012),
    platz: raised(rect(D.platz), 0.05),
    lawn: raised(rect({ minX: FHMM.plaza.minX, maxX: FHMM.plaza.maxX, minZ: FHMM.low.maxZ, maxZ: D.platz.minZ }), 0.04),
    // The park: the west of the square turned to lawn, a gravel path across it, a water basin.
    parkLawn: raised(rect({ minX: D.platz.minX, maxX: D.platz.minX + 46, minZ: D.platz.minZ, maxZ: D.platz.maxZ }), 0.07),
    paths: [
      raised([[D.platz.minX, D.platz.maxZ - 6], [D.platz.minX + 46, D.platz.minZ + 4], [D.platz.minX + 46, D.platz.minZ + 6.4], [D.platz.minX, D.platz.maxZ - 3.6]], 0.09),
      raised(rect({ minX: D.platz.minX + 20, maxX: D.platz.minX + 22.4, minZ: FHMM.low.maxZ, maxZ: D.platz.maxZ }), 0.09),
      raised(rect({ minX: FHMM.plaza.minX, maxX: FHMM.plaza.maxX, minZ: D.platz.minZ - 1.4, maxZ: D.platz.minZ + 1 }), 0.09)
    ],
    basin: raised(rect({ minX: D.platz.minX + 50, maxX: D.platz.minX + 62, minZ: D.platz.minZ + 9, maxZ: D.platz.maxZ - 4 }), 0.12),
    oslo: raised(rect({ minX: D.oslo.x - D.oslo.halfWidth, maxX: D.oslo.x + D.oslo.halfWidth, minZ: A.minZ, maxZ: A.maxZ }), 0.03),
    florenz: raised(rect({ minX: A.minX, maxX: A.maxX, minZ: D.florenz.z - D.florenz.halfWidth, maxZ: D.florenz.z + D.florenz.halfWidth }), 0.035),
    link: raised(rect({ minX: D.link.minX, maxX: D.link.maxX, minZ: D.link.z - D.link.halfWidth, maxZ: D.link.z + D.link.halfWidth }), 0.03),
    verges: [
      raised(rect({ minX: D.link.minX, maxX: D.link.maxX, minZ: D.link.z + D.link.halfWidth + 0.6, maxZ: D.area.minZ }), 0.04),
      raised(rect(D.verge), 0.045)
    ],
    florenzLink: raised(rect({ minX: D.verge.minX - 2, maxX: A.minX + 1, minZ: D.florenz.z - D.florenz.halfWidth, maxZ: D.florenz.z + D.florenz.halfWidth }), 0.055),
    campus: raised(rect(KLYBECK_CAMPUS.area), 0.03),
    campusGreen: raised(rect(KLYBECK_CAMPUS.green), 0.07),
    campusPath: raised(rect({ minX: KLYBECK_CAMPUS.green.minX, maxX: KLYBECK_CAMPUS.green.maxX, minZ: -525.2, maxZ: -522.8 }), 0.09),
    rail: raised(rect({ minX: D.rail.minX, maxX: D.rail.maxX, minZ: D.rail.tracks[0] - 3.5, maxZ: D.rail.tracks[1] + 3.5 }), 0.04)
  }), [A, D]);

  const geo = useMemo(() => {
    const k: Part[] = [], glow: Part[] = [];
    const box = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: string, to = k) =>
      to.push({ geometry: G.box, color, position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], scale: [x1 - x0, y1 - y0, z1 - z0] });
    const tree = (x: number, z: number, s = 1) => {
      k.push({ geometry: G.cyl, color: "#6b4f38", position: [x, 1.2 * s, z], scale: [0.22 * s, 2.4 * s, 0.22 * s] });
      k.push({ geometry: G.sphere, color: "#3f7a4a", position: [x, 3.3 * s, z], scale: [2.6 * s, 2.6 * s, 2.6 * s] });
    };
    const lamp = (x: number, z: number) => {
      k.push({ geometry: G.cyl, color: "#2b2c33", position: [x, 2.4, z], scale: [0.12, 4.8, 0.12] });
      glow.push({ geometry: G.sphere, color: "#fff2c8", position: [x, 4.9, z], scale: [0.45, 0.45, 0.45] });
    };
    /** Lit windows in rows on a face: along x at z, or along z at x. */
    const windowsX = (x0: number, x1: number, z: number, y0: number, y1: number, step: number, every = 3) => {
      for (let y = y0; y < y1 - 1; y += step) for (let x = x0 + 1; x < x1 - 1.5; x += 2.6) box(x, x + 1.5, z - 0.02, z + 0.02, y, y + 1.6, Math.floor(x * 7 + y * 3) % every ? WINDOW : "#2a3c60");
    };
    const windowsZ = (z0: number, z1: number, x: number, y0: number, y1: number, step: number, every = 3) => {
      for (let y = y0; y < y1 - 1; y += step) for (let z = z0 + 1; z < z1 - 1.5; z += 2.6) box(x - 0.02, x + 0.02, z, z + 1.5, y, y + 1.6, Math.floor(z * 7 + y * 3) % every ? WINDOW : "#2a3c60");
    };

    // The freight railway: sleepers, rails, and a goods train of containers and tank wagons.
    for (const t of D.rail.tracks) {
      for (let x = D.rail.minX + 0.5; x < D.rail.maxX; x += 1.4) box(x, x + 0.5, t - 1.3, t + 1.3, 0.04, 0.16, "#4a3a30");
      for (const d of [-0.75, 0.75]) box(D.rail.minX, D.rail.maxX, t + d - 0.07, t + d + 0.07, 0.16, 0.3, "#9aa0aa");
    }
    {
      const t = D.rail.tracks[0], colors = ["#b8432f", "#2f6b9a", "#d0a230", "#3f7a4a", "#8a8f99"];
      box(236, 250, t - 1.6, t + 1.6, 0.5, 4.2, "#d0243a");
      box(246, 249.6, t - 1.62, t + 1.62, 2.6, 3.6, "#9cc3dc");
      for (let i = 0; i < 9; i++) {
        const x0 = 251 + i * 13.5;
        box(x0, x0 + 12.8, t - 1.4, t + 1.4, 0.5, 1.3, "#2b2c33");
        if (i % 3 === 2) k.push({ geometry: G.cyl, color: "#d9dde2", position: [x0 + 6.4, 2.7, t], rotation: [0, 0, Math.PI / 2], scale: [2.6, 11.6, 2.6] });
        else box(x0 + 0.3, x0 + 12.5, t - 1.25, t + 1.25, 1.3, 3.9, colors[i % colors.length]!);
      }
    }

    // Oslo-Strasse and Florenz-Strasse: trees and lamps along them.
    for (let z = D.area.minZ + 24; z < D.area.maxZ - 4; z += 12) {
      if (Math.abs(z - D.florenz.z) < 8) continue;
      for (const s of [-1, 1]) tree(D.oslo.x + s * (D.oslo.halfWidth + 1.6), z, 0.85);
      lamp(D.oslo.x + D.oslo.halfWidth + 0.8, z + 6);
    }
    for (let x = D.area.minX + 8; x < D.area.maxX - 4; x += 14) {
      if (Math.abs(x - D.oslo.x) < 8) continue;
      tree(x, D.florenz.z - D.florenz.halfWidth - 1.6, 0.85);
      lamp(x + 7, D.florenz.z + D.florenz.halfWidth + 0.8);
    }

    // Freilager-Platz behind the campus, half park: on the lawn, clumps of trees in several greens
    // and sizes, flower beds, deck chairs and picnic tables; on the paving a shallow water basin
    // with jets, benches, the red pavilion kiosk, and trees in a loose double row.
    {
      const P = D.platz, L = { minX: P.minX, maxX: P.minX + 46 };
      const greens = ["#3f7a4a", "#4f8a3c", "#2f6a44", "#5b9a4a"];
      const leafy = (x: number, z: number, s: number, g: number) => {
        k.push({ geometry: G.cyl, color: "#6b4f38", position: [x, 1.2 * s, z], scale: [0.22 * s, 2.4 * s, 0.22 * s] });
        k.push({ geometry: G.sphere, color: greens[g % 4]!, position: [x, 3.3 * s, z], scale: [2.6 * s, 2.4 * s, 2.6 * s] });
        k.push({ geometry: G.sphere, color: greens[(g + 1) % 4]!, position: [x + 0.8 * s, 4.1 * s, z - 0.5 * s], scale: [1.7 * s, 1.6 * s, 1.7 * s] });
      };
      for (const [x, z, s] of [[4, 4, 1.25], [9, 7, 0.9], [6, 17, 1.1], [14, 19, 0.85], [30, 3.5, 1.15], [36, 8, 0.9], [41, 4, 1.05], [40, 18, 1.2], [28, 18, 0.8]] as const) leafy(L.minX + x, P.minZ + z, s, Math.round(x + z));
      // Flower beds: low boxes of colour.
      for (const [x, z, c] of [[13, 12, "#e86a8a"], [17, 12, "#f2c94c"], [33, 13, "#b98ae0"], [37, 13, "#e86a8a"]] as const) box(L.minX + x - 1.8, L.minX + x + 1.8, P.minZ + z - 1, P.minZ + z + 1, 0.07, 0.5, c);
      // Deck chairs in a fan, picnic tables.
      for (let j = 0; j < 5; j++) {
        const x = L.minX + 24 + j * 2.2, z = P.minZ + 12 + (j % 2) * 0.6;
        k.push({ geometry: G.box, color: ["#d0243a", "#f2c94c", "#2f6b9a", "#3f9a6a", "#ff9a6a"][j]!, position: [x, 0.55, z], rotation: [-0.6, 0, 0], scale: [0.9, 0.08, 1.6] });
      }
      for (const [x, z] of [[8, 12], [24, 5]] as const) {
        box(L.minX + x - 1.4, L.minX + x + 1.4, P.minZ + z - 0.6, P.minZ + z + 0.6, 0.75, 0.9, "#8a6a4f");
        for (const s of [-1, 1]) box(L.minX + x - 1.4, L.minX + x + 1.4, P.minZ + z + s * 1.1 - 0.25, P.minZ + z + s * 1.1 + 0.25, 0.4, 0.5, "#8a6a4f");
      }
      // The water basin and its jets.
      const bx0 = P.minX + 50, bx1 = P.minX + 62, bz0 = P.minZ + 9, bz1 = P.maxZ - 4;
      box(bx0 - 0.4, bx1 + 0.4, bz0 - 0.4, bz1 + 0.4, 0.05, 0.2, "#b9b2a4");
      for (let x = bx0 + 1.5; x < bx1; x += 3) for (let z = bz0 + 1.5; z < bz1; z += 3) glow.push({ geometry: G.cyl, color: "#cfefff", position: [x, 0.9, z], scale: [0.18, 1.4, 0.18] });
      // On the paving: trees in a loose double row, benches, the kiosk.
      for (let x = P.minX + 50; x < P.maxX - 2; x += 8) tree(x, P.minZ + 4, 0.95);
      for (let z = P.minZ + 9; z < P.maxZ - 2; z += 7) box(P.minX + 65, P.minX + 65.7, z, z + 2.4, 0.05, 0.5, "#8a6a4f");
      box(P.maxX - 14, P.maxX - 6, P.minZ + 8, P.minZ + 14, 0.05, 3.2, "#2b2c33");
      box(P.maxX - 13.9, P.maxX - 6.1, P.minZ + 7.95, P.minZ + 14.05, 0.6, 2.6, "#f5e1b0", glow);
      box(P.maxX - 14.6, P.maxX - 5.4, P.minZ + 7.4, P.minZ + 14.6, 3.2, 3.5, "#d0243a");
      for (const [x, z] of [[P.maxX - 18, P.minZ + 16], [P.maxX - 4, P.minZ + 17]] as const) {
        k.push({ geometry: G.cyl, color: "#efece4", position: [x, 0.4, z], scale: [1.2, 0.08, 1.2] });
        k.push({ geometry: G.cyl, color: "#3a3e48", position: [x, 0.2, z], scale: [0.1, 0.4, 0.1] });
      }
      // On the lawn between the campus and the square: varied trees, not a single row.
      for (let x = FHMM.minX + 3, j = 0; x < FHMM.maxX; x += 7, j++) if (Math.abs(x - (D.platz.minX + 21)) > 2.5) leafy(x, FHMM.low.maxZ + 4 + (j % 2) * 5, 0.7 + (j % 3) * 0.12, j);
      for (let x = P.minX + 30; x < P.maxX - 4; x += 16) lamp(x, P.minZ + 1.8);
    }

    // The row between the street by the stadium and the freight railway: brick sheds with big
    // arched doors and saw-tooth roofs, offices with ribbon windows, flats with balconies.
    for (const B of [...DREISPITZ_ROW, ...ST_JAKOB_QUARTER, ...KLYBECK_CAMPUS.buildings, ...BIRSKOEPFLI_ROW]) {
      const { minX: x0, maxX: x1, minZ: z0, maxZ: z1, height: h } = B;
      box(x0, x1, z0, z1, 0, h, B.color);
      box(x0 - 0.05, x1 + 0.05, z0 - 0.05, z1 + 0.05, 0, 0.6, "#4a4f5c");
      box(x0 + 0.3, x1 - 0.3, z0 + 0.3, z1 - 0.3, h, h + 0.35, "#5d616b");
      if (B.kind === "brick") {
        for (let x = x0 + 1.5; x < x1 - 3; x += 5) for (const z of [z0 - 0.06, z1 + 0.02]) {
          box(x, x + 3, z, z + 0.04, 0.6, 4.4, "#3f4552");
          box(x + 0.2, x + 2.8, z - 0.01, z + 0.05, 5.4, 7, WINDOW, glow);
        }
        for (let y = 2.2; y < h - 1; y += 3) box(x0 - 0.07, x0 - 0.03, z0 + 2, z1 - 2, y, y + 1.2, WINDOW, glow);
        box(x0, x1, z0 - 0.08, z0 + 0.4, h - 1.2, h - 0.9, "#e8dcc4");
        box(x0, x1, z1 - 0.4, z1 + 0.08, h - 1.2, h - 0.9, "#e8dcc4");
      } else if (B.kind === "warehouse") {
        // Murals in big flat blocks of colour on the face the camera sees, solar panels on the roof,
        // a loading door and lamp at the side.
        const len = x1 - x0, n = Math.max(2, Math.round(len / 5));
        for (let j = 0; j < n; j++) {
          const a = x0 + 0.6 + (len - 1.2) * (j / n), b = a + (len - 1.2) / n - 0.3, top = 1 + (h - 2) * (0.45 + 0.5 * (((Math.round(x0) + j) * 7) % 5) / 5);
          box(a, b, z1 + 0.04, z1 + 0.1, 0.8, top, MURAL[(Math.round(x0) + j) % 6]!);
          if (j % 2 === 0) k.push({ geometry: G.sphere, color: MURAL[(Math.round(x0) + j + 3) % 6]!, position: [(a + b) / 2, top * 0.6, z1 + 0.1], scale: [(b - a) * 0.7, (b - a) * 0.7, 0.1] });
        }
        for (let x = x0 + 1.5; x < x1 - 3; x += 4) for (let z = z0 + 1.5; z < z1 - 2.5; z += 3.4)
          k.push({ geometry: G.box, color: "#26345a", position: [x + 1.5, h + 0.9, z + 1.2], rotation: [-0.35, 0, 0], scale: [3.2, 0.12, 2.2] });
        box(x0 - 0.06, x0 - 0.02, z0 + 2, z0 + 6, 0.2, 4.6, "#3f4552");
        box(x0 - 0.1, x0 - 0.06, z0 + 3.4, z0 + 4.6, 5, 5.3, WINDOW, glow);
      } else if (B.kind === "office") {
        for (let y = 1.4; y < h - 1; y += 3.4) {
          box(x0 - 0.04, x1 + 0.04, z0 - 0.04, z1 + 0.04, y + 2.4, y + 3.4, "#7d8794");
          box(x0 + 0.6, x1 - 0.6, z1 + 0.02, z1 + 0.06, y + 0.3, y + 2.2, (Math.floor(x0 + y) % 3) ? WINDOW : "#9cc3dc", glow);
          box(x0 + 0.6, x1 - 0.6, z0 - 0.06, z0 - 0.02, y + 0.3, y + 2.2, "#9cc3dc", glow);
          box(x0 - 0.06, x0 - 0.02, z0 + 0.6, z1 - 0.6, y + 0.3, y + 2.2, (Math.floor(z0 + y) % 2) ? WINDOW : "#9cc3dc", glow);
        }
      } else {
        windowsX(x0, x1, z1 + 0.04, 1.4, h, 3.1);
        windowsX(x0, x1, z0 - 0.04, 1.4, h, 3.1);
        windowsZ(z0, z1, x0 - 0.04, 1.4, h, 3.1);
        for (let y = 4.3; y < h - 1; y += 3.1) box(x0 + 1, x1 - 1, z1, z1 + 1.2, y, y + 0.18, "#e8e6df");
        k.push({ geometry: G.box, color: "#8f3b2e", position: [(x0 + x1) / 2, h + 1.4, (z0 + z1) / 2], rotation: [Math.PI / 4, 0, 0], scale: [x1 - x0, (z1 - z0) / 1.5, (z1 - z0) / 1.5] });
      }
    }

    // The St. Jakob quarter's lanes: a tree here and there, cars parked along the fronts, lamps.
    const CARS = ["#d0243a", "#e8e6df", "#2f6b9a", "#2b2c33", "#9aa0aa"];
    const leafyTree = (x: number, z: number, sc: number, g: number) => {
      k.push({ geometry: G.cyl, color: "#6b4f38", position: [x, 1.2 * sc, z], scale: [0.22 * sc, 2.4 * sc, 0.22 * sc] });
      k.push({ geometry: G.sphere, color: ["#3f7a4a", "#4f8a3c", "#2f6a44", "#5b9a4a"][g % 4]!, position: [x, 3.3 * sc, z], scale: [2.6 * sc, 2.4 * sc, 2.6 * sc] });
    };
    ST_JAKOB_QUARTER.forEach((B, i) => {
      if (i % 2 === 0) leafyTree(B.maxX + 3, (B.minZ + B.maxZ) / 2, 0.8 + (i % 3) * 0.1, i);
      if (i % 3 === 0) for (let j = 0; j < 3; j++) {
        const x = B.minX + 1 + j * 2.6;
        if (x + 1.8 > B.maxX) break;
        box(x, x + 1.8, B.maxZ + 1.2, B.maxZ + 4.6, 0.1, 1.2, CARS[(i + j) % 5]!);
        box(x + 0.15, x + 1.65, B.maxZ + 1.8, B.maxZ + 4, 1.2, 1.7, "#1d2433");
      }
      if (i % 4 === 1) lamp(B.minX - 2.5, B.minZ - 2);
    });

    // The Klybeck campus: trees and benches on the green, trees along its lanes, a lit crown and
    // a glass entrance on the tall tower, lamps.
    {
      const C = KLYBECK_CAMPUS, Gr = C.green;
      for (let x = Gr.minX + 4, j = 0; x < Gr.maxX - 2; x += 7, j++) for (const z of [Gr.minZ + 3.5, Gr.maxZ - 3.5]) leafyTree(x + (j % 2) * 2, z, 0.85 + (j % 3) * 0.1, j);
      for (let x = Gr.minX + 8; x < Gr.maxX - 4; x += 14) box(x, x + 2.4, -526.4, -525.6, 0.1, 0.6, "#8a6a4a");
      C.buildings.forEach((B, i) => {
        if (i % 2 === 0) leafyTree(B.maxX + 3.5, B.maxZ + 3, 0.8, i);
        lamp(B.minX - 2, B.maxZ + 2);
      });
      const T = C.buildings[0]!;
      box(T.minX - 0.3, T.maxX + 0.3, T.minZ - 0.3, T.maxZ + 0.3, T.height, T.height + 2.4, "#3a3e48");
      box(T.minX + 1, T.maxX - 1, T.maxZ + 0.32, T.maxZ + 0.36, T.height + 0.6, T.height + 1.8, "#8fd3ff", glow);
      box(T.minX + 2, T.maxX - 2, T.maxZ, T.maxZ + 3, 3.6, 4, "#3a3e48");
      box(T.minX + 3, T.maxX - 3, T.maxZ + 0.04, T.maxZ + 0.08, 0.2, 3.4, "#9cc3dc", glow);
    }

    // The Schaulager: squat and earthen, a deep cut in its north-west corner for the forecourt,
    // the little white gatehouse in front, and two big screens on its face towards Oslo-Strasse.
    {
      const S = D.schaulager, cut = 10;
      box(S.minX + cut, S.maxX, S.minZ, S.maxZ, 0, S.height, "#7b7466");
      box(S.minX, S.minX + cut, S.minZ + cut, S.maxZ, 0, S.height, "#7b7466");
      box(S.minX + 0.4, S.maxX - 0.4, S.minZ + 0.4, S.maxZ - 0.4, S.height, S.height + 0.4, "#5d574c");
      // Ribbon slits of light cut irregularly into the walls.
      for (const [y, a, b] of [[4, 0.15, 0.55], [9, 0.4, 0.9], [13, 0.1, 0.35]] as const) {
        box(S.maxX + 0.03, S.maxX + 0.06, S.minZ + (S.maxZ - S.minZ) * a, S.minZ + (S.maxZ - S.minZ) * b, y, y + 0.9, WINDOW, glow);
        box(S.minX + cut + (S.maxX - S.minX - cut) * a, S.minX + cut + (S.maxX - S.minX - cut) * b, S.minZ - 0.06, S.minZ - 0.03, y, y + 0.9, WINDOW, glow);
      }
      // Two screens on the west face, by Oslo-Strasse.
      for (const [z0, z1, c] of [[S.minZ + cut + 2, S.minZ + cut + 12, "#8fd3ff"], [S.minZ + cut + 14, S.maxZ - 3, "#ff9a6a"]] as const) {
        box(S.minX - 0.12, S.minX - 0.02, z0 - 0.4, z1 + 0.4, 5.6, 13.4, "#1d1e24");
        box(S.minX - 0.16, S.minX - 0.12, z0, z1, 6, 13, c, glow);
      }
      // The gatehouse: a little white house with a pitched roof in the cut.
      const gx = S.minX + 4, gz = S.minZ + 4;
      box(gx - 2.5, gx + 2.5, gz - 2, gz + 2, 0, 3.2, "#efece4");
      k.push({ geometry: G.box, color: "#efece4", position: [gx, 3.2 + 1, gz], rotation: [0, 0, Math.PI / 4], scale: [3, 3, 4] });
      box(gx + 2.52, gx + 2.56, gz - 0.8, gz + 0.8, 0.6, 2.2, WINDOW, glow);
    }

    // Helsinki Dreispitz: slim and white, horizontal metal bands, flats behind ribbon windows.
    {
      const H = D.helsinki;
      box(H.minX, H.maxX, H.minZ, H.maxZ, 0, H.height, "#e6e8ea");
      for (let y = 3.6; y < H.height - 1; y += 3.2) {
        box(H.minX - 0.08, H.maxX + 0.08, H.minZ - 0.08, H.maxZ + 0.08, y, y + 0.35, "#b7bcc4");
      }
      windowsZ(H.minZ, H.maxZ, H.minX - 0.06, 1.2, H.height, 3.2);
      windowsZ(H.minZ, H.maxZ, H.maxX + 0.06, 1.2, H.height, 3.2);
      windowsX(H.minX, H.maxX, H.minZ - 0.06, 1.2, H.height, 3.2, 2);
      box(H.minX + 1, H.maxX - 1, H.minZ + 2, H.minZ + 8, H.height, H.height + 2, "#8d8f98");
    }

    // The Transitlager: a long concrete warehouse; on its roof the flats run in a zig-zag, their
    // sloping glazed fronts alternating, white against the grey.
    {
      const T = D.transitlager, cz = (T.minZ + T.maxZ) / 2;
      box(T.minX, T.maxX, T.minZ, T.maxZ, 0, T.height, "#a4a29c");
      for (let y = 1.2; y < T.height - 1; y += 3.4) box(T.minX - 0.05, T.maxX + 0.05, T.minZ - 0.05, T.maxZ + 0.05, y + 2.4, y + 2.7, "#8e8b84");
      windowsX(T.minX, T.maxX, T.maxZ + 0.06, 1.4, T.height, 3.4, 4);
      windowsX(T.minX, T.maxX, T.minZ - 0.06, 1.4, T.height, 3.4, 4);
      const seg = 10.25, n = Math.floor((T.maxX - T.minX) / seg);
      for (let i = 0; i < n; i++) {
        const x = T.minX + seg * (i + 0.5), a = i % 2 ? 0.42 : -0.42;
        k.push({ geometry: G.box, color: "#eceae4", position: [x, T.height + T.top / 2, cz], rotation: [0, a, 0], scale: [seg * 1.06, T.top, (T.maxZ - T.minZ) * 0.62] });
        for (let f = 0; f < 2; f++) {
          const y = T.height + 1.4 + f * 3.6, side = Math.sin(a) * (seg / 2);
          glow.push({ geometry: G.box, color: (i + f) % 3 ? WINDOW : "#9cc3dc", position: [x - side * 0.3, y + 0.9, cz + (T.maxZ - T.minZ) * 0.31 + 0.05], rotation: [0, a, 0], scale: [seg * 0.7, 1.8, 0.05] });
        }
      }
    }

    // Kunsthaus Baselland: a dark hall under a row of north-light sheds, the glazed faces glowing.
    {
      const K = D.kunsthaus, w = (K.maxX - K.minX) / K.sheds;
      box(K.minX, K.maxX, K.minZ, K.maxZ, 0, K.height, "#2f3038");
      for (let i = 0; i < K.sheds; i++) {
        const x0 = K.minX + i * w, rise = 4.2, run = w - 0.3;
        const len = Math.hypot(run, rise), ang = Math.atan2(rise, run);
        k.push({ geometry: G.box, color: "#3d3f4a", position: [x0 + run / 2, K.height + rise / 2, (K.minZ + K.maxZ) / 2], rotation: [0, 0, ang], scale: [len, 0.4, K.maxZ - K.minZ] });
        box(x0 + run - 0.1, x0 + run + 0.1, K.minZ + 0.4, K.maxZ - 0.4, K.height, K.height + rise, "#cfe6f2", glow);
      }
      box(K.minX + 4, K.minX + 16, K.minZ - 0.06, K.minZ - 0.02, 0.4, 3.6, "#f5e1b0", glow);
      box(K.minX + 4, K.minX + 16, K.minZ - 0.12, K.minZ - 0.07, 4.2, 5.2, "#e8e8e4");
    }

    // Warehouses: low and long, ribbed metal, loading docks with roll doors and a canopy, a few lorries.
    D.warehouses.forEach((W, i) => {
      box(W.minX, W.maxX, W.minZ, W.maxZ, 0, W.height, i % 2 ? "#8c929c" : "#9c958a");
      for (let x = W.minX + 0.8; x < W.maxX - 0.5; x += 1.6) for (const z of [W.minZ - 0.04, W.maxZ + 0.04]) box(x, x + 0.25, z - 0.02, z + 0.02, 0.3, W.height - 0.4, "#767c86");
      box(W.minX + 0.6, W.maxX - 0.6, W.minZ + 0.6, W.maxZ - 0.6, W.height, W.height + 0.3, "#6a6e78");
      box(W.minX, W.maxX, W.minZ - 3, W.minZ, 4.6, 4.9, "#3a3e48");
      for (let x = W.minX + 3; x < W.maxX - 4; x += 6.5) {
        box(x, x + 3.6, W.minZ - 0.08, W.minZ - 0.04, 0.9, 4.2, "#4a505c");
        glow.push({ geometry: G.box, color: "#ffe2a0", position: [x + 1.8, 4.4, W.minZ - 0.1], scale: [0.8, 0.15, 0.05] });
      }
    });
    for (const [x, z] of [[220, 459], [276, 459], [340, 462]] as const) {
      box(x, x + 2.6, z - 1.3, z + 1.3, 0.4, 3.4, "#d0a230");
      box(x + 2.8, x + 13, z - 1.3, z + 1.3, 0.6, 4, "#e6e8ea");
      for (const wx of [x + 1.3, x + 5, x + 11]) for (const s of [-1, 1]) k.push({ geometry: G.cyl, color: "#1d1e24", position: [wx, 0.5, z + s * 1.2], rotation: [Math.PI / 2, 0, 0], scale: [1, 0.4, 1] });
    }

    const greens = ["#3f7a4a", "#4f8a3c", "#2f6a44", "#5b9a4a"];
    const leafy = (x: number, z: number, s: number, g: number) => {
      k.push({ geometry: G.cyl, color: "#6b4f38", position: [x, 1.2 * s, z], scale: [0.22 * s, 2.4 * s, 0.22 * s] });
      k.push({ geometry: G.sphere, color: greens[g % 4]!, position: [x, 3.3 * s, z], scale: [2.6 * s, 2.4 * s, 2.6 * s] });
      k.push({ geometry: G.sphere, color: greens[(g + 1) % 4]!, position: [x + 0.8 * s, 4.1 * s, z - 0.5 * s], scale: [1.7 * s, 1.6 * s, 1.7 * s] });
    };

    // Murals on the warehouses' faces the camera sees, in big flat blocks of colour, and solar
    // panels in rows on their roofs.
    const mural = ["#ff5a7a", "#ffd23f", "#3fc1ff", "#7a5cff", "#3fd68a", "#ff8a3f"];
    [...D.warehouses, D.kunsthaus].forEach((W, i) => {
      const len = W.maxX - W.minX, hgt = W.height;
      for (let j = 0; j < 5; j++) {
        const a = W.minX + 1 + (len - 2) * (j / 5), b = a + (len - 2) / 5 - 0.3, top = 1 + (hgt - 2) * (0.45 + 0.5 * (((i + j) * 7) % 5) / 5);
        box(a, b, W.maxZ + 0.04, W.maxZ + 0.1, 0.8, top, mural[(i + j) % 6]!);
        if (j % 2 === 0) k.push({ geometry: G.sphere, color: mural[(i + j + 3) % 6]!, position: [(a + b) / 2, top * 0.6, W.maxZ + 0.1], scale: [(b - a) * 0.7, (b - a) * 0.7, 0.1] });
      }
      if (W === D.kunsthaus) return;
      for (let x = W.minX + 2; x < W.maxX - 3; x += 4) for (let z = W.minZ + 2; z < W.maxZ - 2; z += 3.4) {
        k.push({ geometry: G.box, color: "#26345a", position: [x + 1.5, hgt + 0.9, z + 1.2], rotation: [-0.35, 0, 0], scale: [3.2, 0.12, 2.2] });
      }
    });

    // The residential tower: timber-clad, a glass band every floor, deep balconies with plants.
    {
      const T = D.tower;
      box(T.minX, T.maxX, T.minZ, T.maxZ, 0, T.height, "#b98a5e");
      for (let y = 3.2; y < T.height - 1; y += 3.2) {
        box(T.minX - 0.9, T.maxX + 0.9, T.minZ - 0.9, T.maxZ + 0.9, y, y + 0.25, "#efece4");
        box(T.minX - 0.04, T.maxX + 0.04, T.minZ - 0.04, T.maxZ + 0.04, y + 0.6, y + 2.6, "#3c5068");
        for (let x = T.minX + 0.8; x < T.maxX - 1; x += 2.6) if (Math.floor(x * 5 + y) % 3) box(x, x + 1.8, T.maxZ + 0.06, T.maxZ + 0.1, y + 0.7, y + 2.5, WINDOW, glow);
        for (let z = T.minZ + 0.8; z < T.maxZ - 1; z += 2.6) if (Math.floor(z * 5 + y) % 3) box(T.minX - 0.1, T.minX - 0.06, z, z + 1.8, y + 0.7, y + 2.5, WINDOW, glow);
        if (Math.floor(y) % 2) for (const [x, z] of [[T.minX - 0.4, T.maxZ + 0.4], [T.maxX + 0.4, T.maxZ + 0.4]] as const) k.push({ geometry: G.sphere, color: "#4f8a3c", position: [x, y + 0.7, z], scale: [0.9, 0.8, 0.9] });
      }
      box(T.minX - 0.5, T.maxX + 0.5, T.minZ - 0.5, T.maxZ + 0.5, T.height, T.height + 0.5, "#efece4");
      for (const [x, z, sc] of [[T.minX - 4, T.maxZ + 4, 1.1], [T.maxX + 3, T.maxZ + 5, 0.9], [T.minX - 3, T.minZ + 2, 1]] as const) leafy(x, z, sc, Math.round(x));
    }

    // The container bar: stacked shipping containers in bright colours, a terrace with string
    // lights, tables and umbrellas.
    {
      const B = D.bar, cols = ["#d0243a", "#2f6b9a", "#f2c94c", "#3f9a6a", "#ff8a3f"];
      const container = (x: number, z: number, y: number, c: string, along = true) => {
        const [w, d] = along ? [12, 2.6] : [2.6, 12];
        box(x, x + w, z, z + d, y, y + 2.6, c);
        if (along) for (let t = x + 0.4; t < x + w; t += 0.8) box(t, t + 0.12, z + d + 0.01, z + d + 0.06, y + 0.1, y + 2.5, "#1d1e24");
        else for (let t = z + 0.4; t < z + d; t += 0.8) box(x - 0.06, x - 0.01, t, t + 0.12, y + 0.1, y + 2.5, "#1d1e24");
      };
      container(B.minX, B.minZ, 0, cols[0]!); container(B.minX, B.minZ + 2.8, 0, cols[1]!); container(B.minX + 2, B.minZ + 1.4, 2.6, cols[2]!);
      container(B.maxX - 2.6, B.minZ, 0, cols[3]!, false); container(B.maxX - 2.6, B.minZ, 2.6, cols[4]!, false);
      box(B.minX + 1, B.minX + 11, B.minZ + 5.45, B.minZ + 5.5, 0.6, 2, "#ffe2a0", glow);
      for (let x = B.minX + 2; x < B.maxX - 5; x += 5) for (const z of [B.minZ + 9, B.minZ + 14]) {
        k.push({ geometry: G.cyl, color: "#efece4", position: [x, 0.75, z], scale: [1.1, 0.08, 1.1] });
        k.push({ geometry: G.cyl, color: "#3a3e48", position: [x, 0.38, z], scale: [0.1, 0.76, 0.1] });
        k.push({ geometry: G.cyl, color: "#3a3e48", position: [x, 1.6, z], scale: [0.06, 1.8, 0.06] });
        k.push({ geometry: G.cone, color: cols[Math.floor(x + z) % 5]!, position: [x, 2.7, z], scale: [2.4, 0.6, 2.4] });
      }
      for (let x = B.minX + 1; x < B.maxX - 3; x += 1.4) glow.push({ geometry: G.sphere, color: "#ffd58f", position: [x, 3.2 - Math.sin(((x - B.minX) / 6) * Math.PI) * 0.35, B.minZ + 11.5], scale: [0.22, 0.22, 0.22] });
    }

    // The urban garden: raised beds of vegetables, a shed, a greenhouse; the court beside it.
    {
      const Gd = D.garden;
      box(Gd.minX, Gd.maxX, Gd.minZ, Gd.maxZ, 0.02, 0.08, "#7a6248");
      for (let x = Gd.minX + 1.5; x < Gd.maxX - 3; x += 4.5) for (let z = Gd.minZ + 1.5; z < Gd.maxZ - 8; z += 4) {
        box(x, x + 3.2, z, z + 2.6, 0.08, 0.7, "#8a6a4f");
        for (let t = 0; t < 3; t++) k.push({ geometry: G.sphere, color: ["#5b9a4a", "#3f7a4a", "#c3d94a"][(t + Math.floor(x)) % 3]!, position: [x + 0.6 + t, 0.95, z + 1.3], scale: [0.9, 0.6, 0.9] });
      }
      box(Gd.minX + 1.5, Gd.minX + 6, Gd.maxZ - 6, Gd.maxZ - 1.5, 0.08, 2.4, "#3f7a4a");
      k.push({ geometry: G.box, color: "#2f5a3a", position: [Gd.minX + 3.75, 2.9, Gd.maxZ - 3.75], rotation: [0, 0, Math.PI / 4], scale: [3.4, 3.4, 4.6] });
      box(Gd.maxX - 9, Gd.maxX - 1.5, Gd.maxZ - 6, Gd.maxZ - 1.5, 0.08, 2.8, "#cfe6f2", glow);
      const C = D.court;
      box(C.minX, C.maxX, C.minZ, C.maxZ, 0.02, 0.1, "#c0573a");
      box(C.minX + 1, C.maxX - 1, C.minZ + 1, C.maxZ - 1, 0.1, 0.12, "#3f7ab0");
      box(C.minX + 1, C.maxX - 1, (C.minZ + C.maxZ) / 2 - 0.05, (C.minZ + C.maxZ) / 2 + 0.05, 0.12, 0.14, "#f5f2e8");
      for (const z of [C.minZ + 1.6, C.maxZ - 1.6]) {
        box((C.minX + C.maxX) / 2 - 0.1, (C.minX + C.maxX) / 2 + 0.1, z - 0.1, z + 0.1, 0.1, 3.4, "#3a3e48");
        box((C.minX + C.maxX) / 2 - 0.9, (C.minX + C.maxX) / 2 + 0.9, z - 0.05, z + 0.05, 3.1, 4.1, "#f5f2e8");
      }
      for (const [a, b] of [[C.minZ, C.minZ + 0.08], [C.maxZ - 0.08, C.maxZ]] as const) box(C.minX, C.maxX, a, b, 0.1, 3, "#3a3e48");
      for (let z = C.minZ + 2; z < C.maxZ; z += 6) lamp(C.maxX + 1.5, z);
    }

    // Street trees on both sides of Oslo- and Florenz-Strasse, parked cars along Oslo-Strasse.
    for (let z = D.area.minZ + 30; z < D.area.maxZ - 4; z += 10) {
      if (Math.abs(z - D.florenz.z) < 9) continue;
      leafy(D.oslo.x - D.oslo.halfWidth - 1.8, z, 0.85, z);
      leafy(D.oslo.x + D.oslo.halfWidth + 1.8, z + 5, 0.85, z + 1);
    }
    for (let x = D.area.minX + 10; x < D.area.maxX - 4; x += 14) if (Math.abs(x - D.oslo.x) > 9 && x > D.tower.maxX + 6) leafy(x, D.florenz.z + D.florenz.halfWidth + 1.8, 0.85, x);
    const cars = ["#d0243a", "#e8e6df", "#2f6b9a", "#2b2c33", "#9aa0aa", "#f2c94c"];
    for (let z = D.florenz.z + 10, j = 0; z < D.area.maxZ - 6; z += 5.2, j++) {
      const x = D.oslo.x + D.oslo.halfWidth - 1.9;
      box(x - 0.9, x + 0.9, z, z + 4, 0.1, 1.2, cars[j % 6]!);
      box(x - 0.75, x + 0.75, z + 0.8, z + 3, 1.2, 1.7, "#1d2433");
    }

    // The street between the stadium and the Dreispitz, trees along its verge; the green strip along Gundeli.
    for (let x = D.link.minX + 6; x < D.link.maxX - 3; x += 11) {
      tree(x, D.link.z + D.link.halfWidth + 3.6, 0.95);
      if (x % 22 < 11) lamp(x + 5, D.link.z - D.link.halfWidth - 0.6);
    }
    for (let z = D.verge.minZ + 6; z < D.verge.maxZ - 2; z += 9) tree((D.verge.minX + D.verge.maxX) / 2, z, 0.9);

    // Trees round the edge of the quarter.
    for (let x = D.area.minX + 6; x < D.area.maxX; x += 16) if (Math.abs(x - D.oslo.x) > 8) tree(x, D.area.maxZ - 3, 0.8);
    for (let z = D.florenz.z + 10; z < D.area.maxZ - 6; z += 14) tree(D.area.minX + 4, z, 0.8);

    return { props: kit(k), glow: kit(glow) };
  }, [D]);

  return (
    <group>
      <mesh geometry={ground.yard} material={m.yard} receiveShadow />
      <mesh geometry={ground.platz} material={m.platz} receiveShadow />
      <mesh geometry={ground.lawn} material={m.lawn} receiveShadow />
      <mesh geometry={ground.parkLawn} material={m.lawn} receiveShadow />
      {ground.paths.map((g, i) => <mesh key={i} geometry={g} material={m.path} receiveShadow />)}
      <mesh geometry={ground.basin} material={m.water} receiveShadow />
      <mesh geometry={ground.oslo} material={m.road} receiveShadow />
      <mesh geometry={ground.florenz} material={m.roadX} receiveShadow />
      <mesh geometry={ground.rail} material={m.gravel} receiveShadow />
      <mesh geometry={ground.link} material={m.roadX} receiveShadow />
      <mesh geometry={ground.campus} material={m.platz} receiveShadow />
      <mesh geometry={ground.campusGreen} material={m.lawn} receiveShadow />
      <mesh geometry={ground.campusPath} material={m.path} receiveShadow />
      <mesh geometry={ground.florenzLink} material={m.roadX} receiveShadow />
      {ground.verges.map((g, i) => <mesh key={i} geometry={g} material={m.lawn} receiveShadow />)}
      <Inked geometry={geo.props} material={kitToon} />
      <mesh geometry={geo.glow}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
    </group>
  );
}
