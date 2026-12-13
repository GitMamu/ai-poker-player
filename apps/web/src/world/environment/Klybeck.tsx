import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { BADISCHER, RAIL_NS, CROSS_STREETS, KHAUS_ROW, KLYBECK, KLYBECK_QUARTER, KLYBECK_ROWS, type RowHouse, RHINE, STUECKI, TECHPARK, WIESE, WIESE_LINE } from "../layout.js";
import { G, kit, type Part } from "../kit.js";
import { grass, paving, riverWater } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { Inked } from "./common.js";
import { plate } from "./Ground.js";

type R = { minX: number; maxX: number; minZ: number; maxZ: number };
const rect = (r: R): [number, number][] => [[r.minX, r.minZ], [r.maxX, r.minZ], [r.maxX, r.maxZ], [r.minX, r.maxZ]];
const raised = (pts: [number, number][], top: number) => { const g = plate(pts, top); g.translate(0, top, 0); return g; };
const WINDOW = "#ffd58f";
const WATER_Y = 0.07;

/**
 * Houses wall to wall: a pitched roof along the row, eaves, lit windows on both long faces, and on
 * the street front a glass shopfront under a coloured awning where there's a shop.
 */
export function rowHouses(k: Part[], list: readonly RowHouse[]) {
  const box = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: string) =>
    k.push({ geometry: G.box, color, position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], scale: [x1 - x0, y1 - y0, z1 - z0] });
  for (const b of list) {
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2, h = b.height;
    box(b.minX, b.maxX, b.minZ, b.maxZ, 0, h, b.color);
    if (b.alongX) {
      const d = b.maxZ - b.minZ;
      k.push({ geometry: G.box, color: b.roof, position: [cx, h + d * 0.18, cz], rotation: [Math.PI / 4, 0, 0], scale: [b.maxX - b.minX, d / 1.45, d / 1.45] });
      box(b.minX, b.maxX, b.minZ - 0.3, b.maxZ + 0.3, h - 0.1, h + 0.25, "#3a3e48");
      for (let y = 4.2; y < h - 2; y += 3.3) for (let x = b.minX + 1.2; x < b.maxX - 1.2; x += 2.4) for (const z of [b.minZ - 0.05, b.maxZ + 0.05]) box(x, x + 1.2, z - 0.01, z + 0.01, y, y + 1.8, (Math.floor(x * 3 + y) % 5) ? WINDOW : "#2a3c60");
    } else {
      const d = b.maxX - b.minX;
      k.push({ geometry: G.box, color: b.roof, position: [cx, h + d * 0.18, cz], rotation: [0, 0, Math.PI / 4], scale: [d / 1.45, d / 1.45, b.maxZ - b.minZ] });
      box(b.minX - 0.3, b.maxX + 0.3, b.minZ, b.maxZ, h - 0.1, h + 0.25, "#3a3e48");
      for (let y = 4.2; y < h - 2; y += 3.3) for (let z = b.minZ + 1.2; z < b.maxZ - 1.2; z += 2.4) for (const x of [b.minX - 0.05, b.maxX + 0.05]) box(x - 0.01, x + 0.01, z, z + 1.2, y, y + 1.8, (Math.floor(z * 3 + y) % 5) ? WINDOW : "#2a3c60");
    }
    if (!b.front || !b.shop) continue;
    const f = b.front, s = f === "minX" || f === "minZ" ? -1 : 1;
    if (f === "minX" || f === "maxX") {
      const x = f === "minX" ? b.minX : b.maxX;
      box(x + s * 0.01, x + s * 0.07, b.minZ + 0.8, b.maxZ - 0.8, 0.3, 3, "#9cc3dc");
      k.push({ geometry: G.box, color: b.shop, position: [x + s * 0.65, 3.2, cz], rotation: [0, 0, s * 0.35], scale: [1.4, 0.1, b.maxZ - b.minZ - 1.4] });
    } else {
      const z = f === "minZ" ? b.minZ : b.maxZ;
      box(b.minX + 0.8, b.maxX - 0.8, z + s * 0.01, z + s * 0.07, 0.3, 3, "#9cc3dc");
      k.push({ geometry: G.box, color: b.shop, position: [cx, 3.2, z + s * 0.65], rotation: [-s * 0.35, 0, 0], scale: [b.maxX - b.minX - 1.4, 0.1, 1.4] });
    }
  }
}

/** The Wiese as a ribbon along its line, `half` either side. */
function ribbon(half: number): [number, number][] {
  const L = WIESE_LINE, left: [number, number][] = [], right: [number, number][] = [];
  for (let i = 0; i < L.length; i++) {
    const [ax, az] = L[Math.max(0, i - 1)]!, [bx, bz] = L[Math.min(L.length - 1, i + 1)]!;
    const len = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / len, nz = (bx - ax) / len;
    left.push([L[i]![0] + nx * half, L[i]![1] + nz * half]);
    right.push([L[i]![0] - nx * half, L[i]![1] - nz * half]);
  }
  return [...left, ...right.reverse()];
}

/**
 * Klybeck and Kleinhüningen: the Wiese and its bridges, the harbour basins and quays with the
 * Westquai's Hafenmuseum, Silo2, Sandoase and Dreiländereck pylon, the Nordstern moored on the
 * Rhine; Klybeckquai with its container bars and the marina; Stücki Park and the Technologiepark.
 */
export function Klybeck() {
  const m = useMemo(() => ({
    water: toon({ map: riverWater([1 / 12, 1 / 12]), emissive: new THREE.Color("#0e2446"), halftone: false }),
    quay: toon({ map: paving([1 / 4, 1 / 4], "#a8a39a") }),
    sand: toon({ color: "#e6cf98" }),
    square: toon({ map: paving([1 / 2.4, 1 / 2.4], "#c4b8a6") }),
    lawn: toon({ map: grass([1 / 4, 1 / 4]) }),
    road: toon({ color: "#3d4150" })
  }), []);
  const neon = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => { if (neon.current) neon.current.color.setHSL(0.9 + Math.sin(clock.elapsedTime * 0.8) * 0.06, 1, 0.62); });

  const geo = useMemo(() => {
    const k: Part[] = [], glow: Part[] = [];
    const box = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: string, to = k) =>
      to.push({ geometry: G.box, color, position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], scale: [x1 - x0, y1 - y0, z1 - z0] });
    const tree = (x: number, z: number, s = 1) => {
      k.push({ geometry: G.cyl, color: "#6b4f38", position: [x, 1.2 * s, z], scale: [0.25 * s, 2.4 * s, 0.25 * s] });
      k.push({ geometry: G.sphere, color: "#3f7a4a", position: [x, 3.4 * s, z], scale: [3 * s, 2.8 * s, 3 * s] });
    };
    const K = KLYBECK;

    // Quay walls: a dark stone edge round each basin.
    for (const b of [K.basin1, K.basin2]) {
      box(b.minX - 0.4, b.minX, b.minZ, b.maxZ, 0, 0.4, "#6d6f78");
      box(b.maxX, b.maxX + 0.4, b.minZ, b.maxZ, 0, 0.4, "#6d6f78");
      box(b.minX, b.maxX, b.maxZ, b.maxZ + 0.4, 0, 0.4, "#6d6f78");
    }
    // Bridges where Clarastrasse and the street by the Technologiepark cross the Wiese.
    for (const c of [...CROSS_STREETS, BADISCHER.street, { x: -74, halfWidth: 5, pavement: 0.5 }]) {
      let z = 0, best = Infinity;
      for (const [x, pz] of WIESE_LINE) if (Math.abs(x - c.x) < best) { best = Math.abs(x - c.x); z = pz; }
      const w = c.halfWidth + c.pavement, L = WIESE.half * 2 + 6;
      box(c.x - w, c.x + w, z - L / 2, z + L / 2, 0.05, 0.3, "#3d4150");
      for (const s of [-1, 1]) box(c.x + s * w - 0.2, c.x + s * w + 0.2, z - L / 2, z + L / 2, 0.3, 1.3, "#8d8f98");
    }
    // The railway crosses on a steel bridge: a deck under the two tracks, girders either side.
    {
      let z = 0, best = Infinity;
      const x = (RAIL_NS.minX + RAIL_NS.maxX) / 2;
      for (const [px, pz] of WIESE_LINE) if (Math.abs(px - x) < best) { best = Math.abs(px - x); z = pz; }
      const L = WIESE.half * 2 + 6;
      box(RAIL_NS.minX, RAIL_NS.maxX, z - L / 2, z + L / 2, 0.05, 0.3, "#4a4f5c");
      for (const gx of [RAIL_NS.minX - 0.3, RAIL_NS.maxX + 0.3]) box(gx - 0.3, gx + 0.3, z - L / 2, z + L / 2, 0, 1.6, "#2f6b9a");
    }
    // A footbridge over the Wiese's mouth on the Rhine promenade.
    {
      const [x, z] = WIESE_LINE[3]!;
      box(x - 4, x + 4, z - WIESE.half - 2, z + WIESE.half + 2, 0.1, 0.35, "#8d8f98");
      for (const s of [-4, 4]) box(x + s - 0.1, x + s + 0.1, z - WIESE.half - 2, z + WIESE.half + 2, 0.35, 1.3, "#2b2c33");
    }

    // The Westquai: the Hafenmuseum (a low hall with an anchor out front), Silo2 (concrete cells,
    // a glass restaurant on top), the Sandoase, the Dreiländereck pylon at the tip.
    {
      const M = K.museum;
      box(M.minX, M.maxX, M.minZ, M.maxZ, 0, M.height, "#b0543c");
      box(M.minX - 0.5, M.maxX + 0.5, M.minZ - 0.5, M.maxZ + 0.5, M.height, M.height + 0.6, "#3a3e48");
      box(M.maxX, M.maxX + 0.08, M.minZ + 3, M.maxZ - 3, 1, 3.5, WINDOW);
      k.push({ geometry: G.box, color: "#2b2c33", position: [M.maxX + 3, 1.2, (M.minZ + M.maxZ) / 2], scale: [0.4, 2.4, 0.4] });
      k.push({ geometry: G.box, color: "#2b2c33", position: [M.maxX + 3, 0.4, (M.minZ + M.maxZ) / 2], rotation: [Math.PI / 2, 0, 0], scale: [0.4, 2.2, 0.4] });
      const S = K.silo, cells = 4, d = (S.maxZ - S.minZ) / cells, w = S.maxX - S.minX;
      for (let i = 0; i < cells; i++) k.push({ geometry: G.cyl, color: "#cfc8bb", position: [(S.minX + S.maxX) / 2, S.height / 2, S.minZ + d * (i + 0.5)], scale: [w * 0.95, S.height, d * 1.02] });
      box(S.minX + 1, S.maxX - 1, S.minZ + 2, S.maxZ - 2, S.height, S.height + 5, "#9cc3dc");
      box(S.minX + 1.05, S.maxX - 1.05, S.minZ + 2.05, S.maxZ - 2.05, S.height + 1, S.height + 4, WINDOW);
      box(S.minX + 0.5, S.maxX - 0.5, S.minZ + 1.5, S.maxZ - 1.5, S.height + 5, S.height + 5.4, "#3a3e48");
      const P = K.pylon;
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; k.push({ geometry: G.box, color: "#c9ccd4", position: [P.x + Math.cos(a) * 0.9, 9, P.z + Math.sin(a) * 0.9], rotation: [0, -a, 0], scale: [0.5, 18, 2.4] }); }
      k.push({ geometry: G.cone, color: "#c9ccd4", position: [P.x, 19.5, P.z], scale: [2, 3, 2] });
      k.push({ geometry: G.cyl, color: "#8d8f98", position: [P.x, 0.3, P.z], scale: [8, 0.6, 8] });
      for (const [fx, c] of [[-3, "#d0243a"], [0, "#e8e2d6"], [3, "#f2c94c"]] as const) {
        k.push({ geometry: G.cyl, color: "#c9ccd4", position: [P.x + fx, 3.5, P.z + 6], scale: [0.08, 7, 0.08] });
        k.push({ geometry: G.box, color: c, position: [P.x + fx + 0.8, 6.3, P.z + 6], scale: [1.6, 1, 0.05] });
      }
    }
    // The Sandoase on the Westquai: container bar, deck chairs, parasols, palms, string lights.
    {
      const S = K.sandoase;
      box(S.maxX - 2.6, S.maxX - 0.2, S.minZ + 8, S.maxZ - 8, 0.15, 2.75, "#2f8f4e");
      box(S.maxX - 2.65, S.maxX - 2.55, S.minZ + 10, S.maxZ - 10, 1.1, 2.1, WINDOW);
      for (let z = S.minZ + 3; z < S.maxZ - 2; z += 3) for (const x of [S.minX + 4, S.minX + 8]) {
        const c = ["#d0243a", "#2f6b9a", "#f2c94c", "#2f8f4e"][Math.floor(z + x) & 3]!;
        k.push({ geometry: G.box, color: c, position: [x, 0.45, z], rotation: [0, 0, 0.5], scale: [1.6, 0.08, 0.7] });
      }
      for (let z = S.minZ + 4; z < S.maxZ - 2; z += 8) {
        k.push({ geometry: G.cyl, color: "#3a3e48", position: [S.minX + 12, 1.3, z], scale: [0.06, 2.6, 0.06] });
        k.push({ geometry: G.cone, color: z % 16 < 8 ? "#f2efe6" : "#d0243a", position: [S.minX + 12, 2.6, z], scale: [3, 0.7, 3] });
      }
      for (const [x, z] of [[S.minX + 2, S.minZ + 1.5], [S.minX + 2, S.maxZ - 1.5], [S.maxX - 4, S.minZ + 2]] as const) {
        k.push({ geometry: G.cyl, color: "#7a5a3a", position: [x, 2.6, z], rotation: [0, 0, 0.08], scale: [0.28, 5.2, 0.28] });
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.push({ geometry: G.box, color: "#3f8a4a", position: [x + Math.cos(a) * 1.3, 5.1, z + Math.sin(a) * 1.3], rotation: [0, -a, -0.45], scale: [2.8, 0.08, 0.6] }); }
      }
      for (let z = S.minZ + 2; z <= S.maxZ - 2; z += 2) glow.push({ geometry: G.sphere, color: "#ffe08a", position: [S.minX + 6, 3.2 - Math.abs(((z - S.minZ) % 8) - 4) * 0.12, z], scale: [0.3, 0.3, 0.3] });
    }
    // The east quay: two cranes on rails with their jibs over Hafenbecken 1, stacked containers,
    // and along the Südquai long warehouses.
    {
      const Q = K.eastQuay;
      for (const x of [Q.minX + 2, Q.minX + 10]) box(x - 0.1, x + 0.1, Q.minZ, Q.maxZ, 0, 0.18, "#4a4f5c");
      for (const z of K.cranes) {
        const x0 = Q.minX + 2, x1 = Q.minX + 10;
        for (const x of [x0, x1]) for (const dz of [-3, 3]) box(x - 0.4, x + 0.4, z + dz - 0.4, z + dz + 0.4, 0, 13, "#d08a2a");
        box(x0 - 0.5, x1 + 0.5, z - 3.6, z + 3.6, 13, 15, "#d08a2a");
        box(x0 + 2, x1 - 2, z - 2, z + 2, 15, 18, "#e0a040");
        k.push({ geometry: G.box, color: "#d08a2a", position: [x0 - 6, 18.5, z], rotation: [0, 0, -0.2], scale: [18, 0.8, 1] });
        box(x0 - 12.2, x0 - 11.9, z - 0.15, z + 0.15, 8, 20, "#2b2c33");
      }
      const C = K.containers, colors = ["#c0392b", "#2f6b9a", "#2f8f4e", "#d08a2a", "#7a4a8a", "#3a8a8a"];
      let n = 0;
      for (let x = C.minX; x < C.maxX - 2; x += 2.7) for (let z = C.minZ; z < C.maxZ - 5; z += 6.4) for (let y = 0; y < 1 + ((n * 7) % 3); y++) box(x, x + 2.5, z, z + 6.1, y * 2.6, y * 2.6 + 2.55, colors[n++ % colors.length]!);
      const S = K.suedquai;
      for (let x = S.minX + 14; x < S.maxX - 20; x += 34) {
        if (CROSS_STREETS.some((c) => Math.abs(c.x - x - 10) < 18)) continue;
        box(x, x + 22, S.minZ + 1, S.maxZ + 14, 0, 8, "#a89c8a");
        box(x - 0.3, x + 22.3, S.minZ + 0.7, S.maxZ + 14.3, 8, 8.6, "#6d4a3a");
      }
    }
    // The Nordstern: a long river ship moored on the Rhine side of the Westquai.
    {
      const S = K.ship, wl = RHINE.water;
      const w = (y0: number, y1: number, inset: number, color: string) => box(S.x - S.half + inset, S.x + S.half - inset, S.minZ + inset * 2, S.maxZ - inset * 2, y0, y1, color);
      w(wl - 0.6, wl + 1.8, 0, "#1d2a4a");
      k.push({ geometry: G.cone, color: "#1d2a4a", position: [S.x, wl + 0.6, S.minZ - 2.4], rotation: [-Math.PI / 2, 0, 0], scale: [S.half * 1.4, 5, 2.4] });
      w(wl + 1.8, wl + 2, 0, "#f2efe6");
      w(wl + 2, wl + 4.4, 0.6, "#f2efe6");
      w(wl + 4.4, wl + 6.4, 1.4, "#e8e2d6");
      w(wl + 6.4, wl + 6.7, 1.1, "#2b2c33");
      for (let z = S.minZ + 3; z < S.maxZ - 2; z += 2.2) for (const x of [S.x - S.half - 0.02, S.x + S.half + 0.02]) k.push({ geometry: G.sphere, color: WINDOW, position: [x, wl + 1, z], scale: [0.15, 0.55, 0.55] });
      box(S.x - S.half + 0.55, S.x + S.half - 0.55, S.minZ + 2, S.maxZ - 2, wl + 2.8, wl + 3.8, WINDOW);
      box(S.x - S.half + 1.35, S.x + S.half - 1.35, S.minZ + 4, S.maxZ - 4, wl + 5, wl + 5.9, "#9cc3dc");
      box(S.x + S.half - 1.5, S.x + S.half - 1.3, S.minZ + 10, S.maxZ - 10, wl + 6.7, wl + 7.3, "#2b2c33");
      box(S.x - 0.12, S.x + 0.12, S.minZ + 2.8, S.minZ + 3.2, wl + 6.7, wl + 11, "#2b2c33");
      glow.push({ geometry: G.sphere, color: "#ffe08a", position: [S.x, wl + 11.3, S.minZ + 3], scale: [0.8, 0.8, 0.8] });
      k.push({ geometry: G.box, color: "#8d8f98", position: [(S.x + S.half + K.peninsula.minX) / 2, wl + 2.4, (S.minZ + S.maxZ) / 2], rotation: [0, 0, 0.22], scale: [K.peninsula.minX - S.x - S.half + 0.6, 0.15, 1.6] });
    }
    // Klybeckquai: container bars with string lights, picnic tables, young trees; the marina's
    // pontoon in the river with small boats.
    {
      const Q = K.quay;
      for (const [z, c] of [[-430, "#c0392b"], [-404, "#2f6b9a"], [-378, "#f2c94c"]] as const) {
        box(Q.maxX - 26, Q.maxX - 23.6, z, z + 6.1, 0.15, 2.75, c);
        box(Q.maxX - 26.05, Q.maxX - 25.95, z + 1, z + 5, 1.1, 2.1, WINDOW);
        for (const dz of [-4, 3, 9]) {
          box(Q.maxX - 36, Q.maxX - 33, z + dz, z + dz + 1.2, 0.7, 0.8, "#8a6a4a");
          for (const s of [-1, 1]) box(Q.maxX - 36, Q.maxX - 33, z + dz + 0.6 + s * 1.1 - 0.2, z + dz + 0.6 + s * 1.1 + 0.2, 0.4, 0.48, "#8a6a4a");
        }
        for (let dz = -6; dz <= 12; dz += 2) glow.push({ geometry: G.sphere, color: "#ffe08a", position: [Q.maxX - 30, 3 - Math.abs((dz % 6) - 3) * 0.1, z + dz], scale: [0.28, 0.28, 0.28] });
      }
      for (let z = Q.minZ + 8; z < Q.maxZ - 16; z += 14) tree(-70, z, 0.9);
      // The kHaus: three storeys of pale stone with a slate roof, rows of tall windows, a
      // crenellated tower at each end and a gateway arch in the middle.
      {
        const H = K.khaus, h = H.height, mz = (H.minZ + H.maxZ) / 2;
        box(H.minX, H.maxX, H.minZ + 6, H.maxZ - 6, 0, h, "#d8c49a");
        k.push({ geometry: G.box, color: "#4a4f5c", position: [(H.minX + H.maxX) / 2, h + 1.8, mz], rotation: [0, 0, Math.PI / 4], scale: [(H.maxX - H.minX) / 1.45, (H.maxX - H.minX) / 1.45, H.maxZ - H.minZ - 12] });
        for (let z = H.minZ + 8; z < H.maxZ - 8; z += 3) for (const y of [1.4, 5.6, 9.8]) {
          if (y === 1.4 && Math.abs(z + 1 - mz) < 3) continue;
          for (const x of [H.minX - 0.05, H.maxX + 0.05]) box(x - 0.01, x + 0.01, z, z + 1.4, y, y + 2.4, WINDOW);
        }
        box(H.minX - 0.1, H.minX + 0.05, mz - 2, mz + 2, 0, 4, "#3a3028");
        box(H.minX - 0.6, H.minX, mz - 3, mz + 3, 4, 5, "#c8b48a");
        for (const z0 of [H.minZ, H.maxZ - 8]) {
          box(H.minX - 1, H.maxX + 1, z0, z0 + 8, 0, h + 5, "#cdb88c");
          for (let i = 0; i < 4; i++) for (const [x, z] of [[H.minX - 1 + i * ((H.maxX - H.minX + 2) / 4), z0], [H.minX - 1 + i * ((H.maxX - H.minX + 2) / 4), z0 + 7.4]] as const) box(x, x + 2, z, z + 0.6, h + 5, h + 6.4, "#cdb88c");
          for (let i = 0; i < 3; i++) for (const x of [H.minX - 1, H.maxX + 0.4]) box(x, x + 0.6, z0 + i * 2.8, z0 + i * 2.8 + 1.6, h + 5, h + 6.4, "#cdb88c");
          for (const y of [2, 6.2, 10.4, 14.6]) for (const x of [H.minX - 1.05, H.maxX + 1.05]) box(x - 0.01, x + 0.01, z0 + 3, z0 + 5, y, y + 2.2, WINDOW);
        }
        // The row it stands in: houses wall to wall with pitched roofs, shops on the ground floor.
        rowHouses(k, KHAUS_ROW);
        // Café tables out front on the Rhine side.
        for (let z = H.minZ + 12; z < H.maxZ - 12; z += 6) {
          k.push({ geometry: G.cyl, color: "#e8e2d6", position: [H.minX - 5, 0.75, z], scale: [0.9, 0.06, 0.9] });
          k.push({ geometry: G.cone, color: "#d0243a", position: [H.minX - 5, 2.6, z], scale: [2.4, 0.6, 2.4] });
          k.push({ geometry: G.cyl, color: "#3a3e48", position: [H.minX - 5, 1.4, z], scale: [0.05, 2.6, 0.05] });
        }
      };
      // The swimming steps: broad stone treads from the promenade down under the water, people
      // sitting on them with towels, swimmers drifting downstream holding their Wickelfisch bags.
      {
        const St = K.steps, bank = RHINE.path.at(-1)![0] + RHINE.width / 2;
        for (let i = 0; i < St.count; i++) {
          const x1 = bank + 0.6 - i * St.tread, top = 0.15 - i * 0.42;
          box(x1 - St.tread, x1, St.minZ, St.maxZ, RHINE.bed, top, i % 2 ? "#b9ad98" : "#c6baa4");
        }
        for (const z of [St.minZ + 0.4, St.maxZ - 0.4]) box(bank - St.count * St.tread, bank + 0.6, z - 0.4, z + 0.4, RHINE.bed, 0.5, "#a89c86");
        for (let z = St.minZ + 6; z < St.maxZ - 4; z += 10) { box(bank - 3.2, bank - 3.1, z, z + 0.08, -1.5, 0.9, "#c9ccd4"); }
        const towel = ["#d0243a", "#f2c94c", "#2f6b9a", "#2f8f4e", "#e86da0", "#f2efe6"];
        for (let i = 0; i < 9; i++) {
          const z = St.minZ + 3 + i * 3.7, row = i % 3, x = bank - 0.1 - row * St.tread, y = 0.15 - row * 0.42;
          box(x - 1, x - 0.1, z - 0.9, z + 0.9, y, y + 0.05, towel[i % towel.length]!);
          if (i % 2 === 0) { k.push({ geometry: G.box, color: "#e0b48a", position: [x - 0.5, y + 0.45, z], scale: [0.4, 0.8, 0.5] }); k.push({ geometry: G.sphere, color: "#e0b48a", position: [x - 0.5, y + 1.05, z], scale: [0.36, 0.36, 0.36] }); }
        }
        const bag = ["#2f8f4e", "#f2c94c", "#d0243a", "#2f6b9a", "#f28c1a"];
        for (let i = 0; i < 7; i++) {
          const x = bank - 9 - (i * 5.3) % 14, z = St.minZ - 30 + i * 13;
          k.push({ geometry: G.sphere, color: "#e0b48a", position: [x, RHINE.water + 0.2, z], scale: [0.36, 0.36, 0.36] });
          k.push({ geometry: G.sphere, color: bag[i % bag.length]!, position: [x + 0.7, RHINE.water + 0.25, z + 0.5], scale: [0.7, 0.55, 1.1] });
        }
      }
      const P = K.marina, wl = RHINE.water;
      box(P.x - 1.2, P.x + 1.2, P.minZ, P.maxZ, wl + 0.1, wl + 0.5, "#8a6a4a");
      box(P.x + 1.2, Q.minX, (P.minZ + P.maxZ) / 2 - 1, (P.minZ + P.maxZ) / 2 + 1, wl + 0.4, wl + 0.6, "#8a6a4a");
      for (let z = P.minZ + 4, i = 0; z < P.maxZ - 3; z += 9, i++) {
        const x = P.x - 4.2, c = ["#f2efe6", "#2f6b9a", "#d0243a", "#f2efe6"][i % 4]!;
        box(x - 1.3, x + 1.3, z - 3, z + 3, wl - 0.2, wl + 0.7, c);
        box(x - 0.8, x + 0.8, z - 1, z + 1.4, wl + 0.7, wl + 1.5, "#e8e2d6");
        if (i % 2 === 0) box(x - 0.06, x + 0.06, z - 0.06, z + 0.06, wl + 0.7, wl + 8, "#c9ccd4");
      }
    }

    // Stücki Park's shopping centre: long and low; on the Wiese side a green wall of climbing
    // plants on a trellis, on the east side white with rows of window openings; a flat roof with
    // skylight bands and plant rooms. Its two entrance towers are crowned by LED "bar code"
    // screens of vertical coloured slats, lit; glass doors under a canopy onto the forecourt.
    {
      const M = STUECKI.mall, h = M.height, mx = (M.minX + M.maxX) / 2;
      box(M.minX, M.maxX, M.minZ, M.maxZ, 0, h, "#eeeae2");
      box(M.minX - 0.35, M.minX, M.minZ + 2, M.maxZ - 2, 0.3, h - 0.4, "#4f8a4a");
      for (let z = M.minZ + 3; z < M.maxZ - 2; z += 2.2) k.push({ geometry: G.sphere, color: (Math.floor(z) & 1) ? "#3f7a42" : "#5f9a52", position: [M.minX - 0.5, 1 + ((z * 7) % 9), z], scale: [0.5, 2.6, 1.8] });
      for (let z = M.minZ + 4; z < M.maxZ - 4; z += 6) for (const y of [2.2, 6.6]) box(M.maxX, M.maxX + 0.06, z, z + 2.6, y, y + 2.2, WINDOW);
      for (let z = M.minZ + 8; z < M.maxZ - 8; z += 9) {
        box(M.minX + 6, M.maxX - 6, z, z + 2.2, h, h + 0.9, "#9cc3dc");
        box(M.minX + 6.1, M.maxX - 6.1, z + 0.1, z + 2.1, h + 0.9, h + 1.05, "#e8e2d6");
      }
      box(M.maxX - 12, M.maxX - 4, M.minZ + 6, M.minZ + 14, h, h + 2.6, "#8d8f98");
      box(M.minX + 4, M.minX + 11, mx - 3, mx + 3, h, h + 2.2, "#8d8f98");
      // South front: glass between white fins, a canopy, the Migros M, the Stücki name.
      box(M.minX + 4, M.maxX - 4, M.maxZ - 0.05, M.maxZ + 0.1, 0.4, h - 2, "#9cc3dc");
      for (let x = M.minX + 4; x <= M.maxX - 4; x += 2.4) box(x - 0.15, x + 0.15, M.maxZ, M.maxZ + 0.6, 0.4, h - 1.2, "#f2efe6");
      box(mx - 14, mx + 14, M.maxZ, M.maxZ + 4.5, 4.2, 4.6, "#4a4f5c");
      box(M.maxX - 9, M.maxX - 4, M.maxZ + 0.6, M.maxZ + 0.8, h - 4.6, h - 0.4, "#f28c1a", glow);
      box(M.maxX - 8.2, M.maxX - 4.8, M.maxZ + 0.8, M.maxZ + 0.9, h - 4, h - 1, "#fff4e0", glow);
      box(M.minX + 5, M.minX + 17, M.maxZ + 0.6, M.maxZ + 0.75, h - 3.2, h - 1.2, "#2b2c33");
      box(M.minX + 5.6, M.minX + 16.4, M.maxZ + 0.75, M.maxZ + 0.85, h - 2.8, h - 1.6, "#f5f2e8", glow);
      const BAR = ["#ff4f7a", "#ffd23f", "#3fd2ff", "#7cff6b", "#b06bff", "#ff8a3f"];
      for (const T of STUECKI.towers) {
        box(T.minX, T.maxX, T.minZ, T.maxZ, 0, T.height - 15, "#d9d4ca");
        box(T.minX - 0.1, T.minX + 0.05, T.minZ + 2, T.maxZ - 2, 0.4, 6, "#9cc3dc");
        box(T.minX, T.maxX, T.minZ, T.maxZ, T.height - 15, T.height, "#1d2233");
        let n = 0;
        for (const [ax, az, along] of [[T.minX - 0.08, T.minZ, true], [T.maxX + 0.08, T.minZ, true]] as const) {
          for (let d = 0.3; d < T.maxZ - T.minZ - 0.3; d += 0.75) { const c = BAR[(n++ * 5 + (along ? 0 : 3)) % BAR.length]!; box(ax - 0.05, ax + 0.05, az + d, az + d + 0.45, T.height - 14.5 + (n % 3), T.height - 0.6 - ((n * 2) % 3), c, glow); }
        }
        for (const az of [T.minZ - 0.08, T.maxZ + 0.08]) for (let d = 0.3; d < T.maxX - T.minX - 0.3; d += 0.75) { const c = BAR[(n++ * 5) % BAR.length]!; box(T.minX + d, T.minX + d + 0.45, az - 0.05, az + 0.05, T.height - 14.5 + (n % 3), T.height - 0.6 - ((n * 2) % 3), c, glow); }
      }
      // The forecourt: trees in a grid, benches, bike stands, the bus shelter.
      const Sq = STUECKI.square;
      for (let x = Sq.minX + 6; x < Sq.maxX - 2; x += 8) for (const z of [Sq.minZ + 6, Sq.minZ + 13]) {
        if (Math.abs(x - 122) < 6 && z > Sq.minZ + 10) continue;
        tree(x, z, 0.8);
        box(x + 1.6, x + 3.4, z - 0.3, z + 0.3, 0.4, 0.55, "#6b4f38");
      }
      for (let i = 0; i < 10; i++) box(Sq.minX + 2 + i * 1.3, Sq.minX + 2.06 + i * 1.3, Sq.minZ + 1, Sq.minZ + 2, 0, 0.9, "#9aa0aa");
      box(116, 128, Sq.maxZ - 1.6, Sq.maxZ - 0.4, 3, 3.2, "#3a3e48");
    }

    // The street between the mall and the Technologiepark, trees along both sides.
    {
      const St = STUECKI.street;
      for (let z = St.minZ + 6; z < St.maxZ - 4; z += 12) for (const x of [St.x - St.halfWidth - 1.4, St.x + St.halfWidth + 1.4]) tree(x, z, 0.85);
    }
    // The Technologiepark: one long linear office building, five linked houses A–E, each a little
    // taller with its own glass stair hall; bands of floors and windows down its length.
    {
      const B = TECHPARK.building, h = B.height;
      box(B.minX, B.maxX, B.minZ, B.maxZ, 0, h, "#c8ccd2");
      for (let y = 3.6; y < h - 1; y += 3.4) {
        box(B.minX - 0.06, B.maxX + 0.06, B.minZ, B.maxZ, y, y + 0.5, "#7a8494");
        for (let z = B.minZ + 1; z < B.maxZ - 1; z += 3) for (const x of [B.minX - 0.07, B.maxX + 0.07]) box(x - 0.01, x + 0.01, z, z + 2, y + 0.9, y + 2.6, (Math.floor(z / 3) + y) % 4 < 2.5 ? WINDOW : "#2a3c60");
      }
      TECHPARK.houses.forEach((z, i) => {
        box(B.minX - 1, B.maxX + 1, z, z + 6, 0, h + 3.5, "#2a3c60");
        box(B.minX - 1.06, B.maxX + 1.06, z + 0.6, z + 5.4, 1, h + 2.5, "#9cc3dc");
        box(B.maxX + 1.1, B.maxX + 1.2, z + 1.5, z + 4.5, h + 0.3, h + 2.3, "#f5f2e8", glow);
        k.push({ geometry: G.box, color: "#2b2c33", position: [B.maxX + 1.25, h + 1.3, z + 3], scale: [0.05, 1.2, 1.2 + i * 0] });
      });
      box(B.minX + 0.4, B.maxX - 0.4, B.minZ + 0.4, B.maxZ - 0.4, h, h + 0.5, "#4a4f5c");
      // Stücki Park II: four white lab buildings in a row, glass bands with white fins, lawns and trees between.
      const L = TECHPARK.lab;
      const lab = (x0: number, x1: number, z0: number, z1: number, hh: number) => {
        box(x0, x1, z0, z1, 0, hh, "#e8ecef");
        for (let y = 4; y < hh - 1; y += 4) box(x0 - 0.06, x1 + 0.06, z0 - 0.06, z1 + 0.06, y, y + 2.2, "#9cc3dc");
        for (let y = 4.4; y < hh - 1; y += 4) box(x0 - 0.07, x0 + (x1 - x0) * 0.4, z0 - 0.07, z1 + 0.07, y, y + 1.4, WINDOW);
        box(x0 + 1, x1 - 1, z0 + 1, z1 - 1, hh, hh + 1.6, "#8d8f98");
      };
      for (const z of TECHPARK.labs) lab(L.minX, L.maxX, z, z + L.depth, L.height);
      for (let i = 0; i < TECHPARK.labs.length - 1; i++) {
        const z0 = TECHPARK.labs[i]! + L.depth, z1 = TECHPARK.labs[i + 1]!;
        box(L.minX + 1, L.maxX - 1, z0 + 1, z1 - 1, 0.1, 0.25, "#4f8a4a");
        for (const x of [L.minX + 6, (L.minX + L.maxX) / 2, L.maxX - 6]) tree(x, (z0 + z1) / 2, 0.9);
      }
      for (let z = -580; z < -470; z += 12) tree((L.maxX + B.minX) / 2, z, 0.85);
      for (const z of [-474, -588]) for (let x = 100; x < 216; x += 14) tree(x, z, 0.9);
    }
    // The Klybeck quarter: its blocks, Horburgpark with trees round the edge, crossing paths, a
    // playground and benches; trees in the courtyards and along the cross street.
    {
      const Q = KLYBECK_QUARTER, P = Q.park;
      rowHouses(k, KLYBECK_ROWS);
      for (let x = P.minX + 2; x <= P.maxX - 2; x += 5) for (const z of [P.minZ + 2, P.maxZ - 2]) tree(x, z, 0.9);
      for (let z = P.minZ + 7; z <= P.maxZ - 7; z += 6) for (const x of [P.minX + 2, P.maxX - 2]) tree(x, z, 0.9);
      const px = (P.minX + P.maxX) / 2, pz = (P.minZ + P.maxZ) / 2;
      box(P.minX + 6, P.minX + 15, pz + 4, pz + 12, 0.1, 0.22, "#e6cf98");
      box(P.minX + 7, P.minX + 7.2, pz + 6, pz + 6.2, 0, 2.6, "#d0243a");
      box(P.minX + 11, P.minX + 11.2, pz + 6, pz + 6.2, 0, 2.6, "#d0243a");
      box(P.minX + 7, P.minX + 11.2, pz + 6, pz + 6.2, 2.5, 2.7, "#d0243a");
      k.push({ geometry: G.box, color: "#2f6b9a", position: [P.minX + 13, 0.9, pz + 9], rotation: [0.5, 0, 0], scale: [0.9, 0.1, 4] });
      k.push({ geometry: G.cyl, color: "#f2c94c", position: [P.minX + 9, 0.4, pz + 10], scale: [1.6, 0.4, 1.6] });
      for (const [x, z] of [[px - 6, pz - 1.8], [px + 6, pz - 1.8], [px - 1.8, pz - 8], [px + 1.8, pz + 14]] as const) box(x - 1, x + 1, z - 0.3, z + 0.3, 0.4, 0.55, "#6b4f38");
      tree(px + 8, pz - 9, 1.3); tree(px - 2, pz - 12, 1.2);
      for (const b of Q.blocks) {
        const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
        if (b.maxZ - b.minZ > 24) for (let z = b.minZ + 14; z < b.maxZ - 12; z += 9) tree(cx, z, 0.8);
        else tree(cx, cz, 0.7);
      }
      for (let x = Q.area.minX + 4; x < Q.area.maxX - 2; x += 9) if (Math.abs(x - Q.lane.x) > 5) for (const z of [Q.street.z - Q.street.halfWidth - 1.2, Q.street.z + Q.street.halfWidth + 1.2]) tree(x, z, 0.7);
    }
    return { props: kit(k), glow: kit(glow) };
  }, []);

  const paved = useMemo(() => {
    const K = KLYBECK;
    return {
      water: [K.basin1, K.basin2].map((b) => raised(rect(b), WATER_Y)).concat(raised(ribbon(WIESE.half), WATER_Y)),
      banks: raised(ribbon(WIESE.half + 2.5), 0.05),
      quays: [K.peninsula, K.eastQuay, K.suedquai, K.quay].map((r) => raised(rect(r), 0.15)),
      sand: raised(rect(K.sandoase), 0.2),
      square: raised(rect(STUECKI.square), 0.16),
      lawn: raised(rect(STUECKI.campus), 0.1),
      park: raised(rect(KLYBECK_QUARTER.park), 0.12),
      courts: KLYBECK_QUARTER.blocks.map((b) => raised(rect({ minX: b.minX + 10, maxX: b.maxX - 10, minZ: b.minZ + 10, maxZ: b.maxZ - 10 }), 0.08)),
      paths: [
        raised(rect({ minX: KLYBECK_QUARTER.park.minX, maxX: KLYBECK_QUARTER.park.maxX, minZ: (KLYBECK_QUARTER.park.minZ + KLYBECK_QUARTER.park.maxZ) / 2 - 1, maxZ: (KLYBECK_QUARTER.park.minZ + KLYBECK_QUARTER.park.maxZ) / 2 + 1 }), 0.14),
        raised(rect({ minX: (KLYBECK_QUARTER.park.minX + KLYBECK_QUARTER.park.maxX) / 2 - 1, maxX: (KLYBECK_QUARTER.park.minX + KLYBECK_QUARTER.park.maxX) / 2 + 1, minZ: KLYBECK_QUARTER.park.minZ, maxZ: KLYBECK_QUARTER.park.maxZ }), 0.14)
      ],
      qroads: [
        raised(rect({ minX: KLYBECK_QUARTER.area.minX, maxX: KLYBECK_QUARTER.area.maxX, minZ: KLYBECK_QUARTER.street.z - KLYBECK_QUARTER.street.halfWidth, maxZ: KLYBECK_QUARTER.street.z + KLYBECK_QUARTER.street.halfWidth }), 0.03),
        raised(rect({ minX: KLYBECK_QUARTER.lane.x - KLYBECK_QUARTER.lane.halfWidth, maxX: KLYBECK_QUARTER.lane.x + KLYBECK_QUARTER.lane.halfWidth, minZ: KLYBECK_QUARTER.blocks[0].minZ, maxZ: KLYBECK_QUARTER.area.maxZ }), 0.025)
      ],
      walk: raised(rect(KLYBECK_QUARTER.area), 0.01),
      street: raised(rect({ minX: STUECKI.street.x - STUECKI.street.halfWidth, maxX: STUECKI.street.x + STUECKI.street.halfWidth, minZ: STUECKI.street.minZ, maxZ: STUECKI.street.maxZ }), 0.13)
    };
  }, []);
  const S = KLYBECK.ship;
  return (
    <group>
      <mesh geometry={paved.banks} material={m.lawn} receiveShadow />
      {paved.water.map((g, i) => <mesh key={i} geometry={g} material={m.water} />)}
      {paved.quays.map((g, i) => <mesh key={i} geometry={g} material={m.quay} receiveShadow />)}
      <mesh geometry={paved.sand} material={m.sand} receiveShadow />
      <mesh geometry={paved.square} material={m.square} receiveShadow />
      <mesh geometry={paved.lawn} material={m.lawn} receiveShadow />
      <mesh geometry={paved.street} material={m.road} receiveShadow />
      <mesh geometry={paved.walk} material={m.square} receiveShadow />
      <mesh geometry={paved.park} material={m.lawn} receiveShadow />
      {paved.courts.map((g, i) => <mesh key={i} geometry={g} material={m.lawn} receiveShadow />)}
      {paved.paths.map((g, i) => <mesh key={i} geometry={g} material={m.sand} receiveShadow />)}
      {paved.qroads.map((g, i) => <mesh key={i} geometry={g} material={m.road} receiveShadow />)}
      <Inked geometry={geo.props} material={kitToon} />
      <mesh geometry={geo.glow}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
      <mesh position={[S.x + S.half - 1.35, RHINE.water + 7.8, (S.minZ + S.maxZ) / 2]}>
        <boxGeometry args={[0.1, 1, S.maxZ - S.minZ - 22]} />
        <meshBasicMaterial ref={neon} toneMapped={false} />
      </mesh>
    </group>
  );
}
