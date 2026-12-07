import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { CROSS_STREETS, KLYBECK, RHINE, STUECKI, TECHPARK, WIESE, WIESE_LINE } from "../layout.js";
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
    lawn: toon({ map: grass([1 / 4, 1 / 4]) })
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
    for (const c of CROSS_STREETS) {
      let z = 0, best = Infinity;
      for (const [x, pz] of WIESE_LINE) if (Math.abs(x - c.x) < best) { best = Math.abs(x - c.x); z = pz; }
      const w = c.halfWidth + c.pavement, L = WIESE.half * 2 + 6;
      box(c.x - w, c.x + w, z - L / 2, z + L / 2, 0.05, 0.3, "#3d4150");
      for (const s of [-1, 1]) box(c.x + s * w - 0.2, c.x + s * w + 0.2, z - L / 2, z + L / 2, 0.3, 1.3, "#8d8f98");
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
      for (let z = Q.minZ + 8; z < Q.maxZ - 4; z += 14) { tree(Q.maxX - 3, z, 0.9); tree(Q.maxX - 18, z + 7, 0.8); };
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

    // Stücki Park: long and low with a flat roof (skylight bands and plant rooms, no cars), the
    // shop front of glass between fins onto the square, the taller Arena cinema at the north end
    // with its red sign, the orange Migros M over the south doors.
    {
      const M = STUECKI.mall, C = STUECKI.cinema, mx = (M.minX + M.maxX) / 2;
      box(M.minX, M.maxX, C.maxZ, M.maxZ, 0, M.height, "#d9d4ca");
      box(C.minX, C.maxX, C.minZ, C.maxZ, 0, C.height, "#4a4f5c");
      box(C.minX - 0.1, C.maxX + 0.1, C.minZ + 4, C.maxZ - 4, C.height - 5, C.height - 3.4, "#c0392b");
      for (let z = C.maxZ + 6; z < M.maxZ - 6; z += 10) {
        box(M.minX + 6, M.maxX - 6, z, z + 2.4, M.height, M.height + 0.9, "#9cc3dc");
        box(M.minX + 6.1, M.maxX - 6.1, z + 0.1, z + 2.3, M.height + 0.9, M.height + 1.1, "#e8e2d6");
      }
      box(M.minX + 4, M.minX + 10, C.maxZ + 3, C.maxZ + 8, M.height, M.height + 2.4, "#8d8f98");
      box(M.maxX - 10, M.maxX - 4, M.maxZ - 10, M.maxZ - 5, M.height, M.height + 2.4, "#8d8f98");
      // Fronts: glass between fins on the south and on the street side.
      box(M.minX + 6, M.maxX - 6, M.maxZ - 0.05, M.maxZ + 0.1, 0.4, M.height - 1.6, "#9cc3dc");
      for (let x = M.minX + 6; x <= M.maxX - 6; x += 2.5) box(x - 0.15, x + 0.15, M.maxZ, M.maxZ + 0.6, 0.4, M.height - 1, "#f2efe6");
      box(M.minX - 0.1, M.minX + 0.05, C.maxZ + 8, M.maxZ - 8, 1, M.height - 2, "#9cc3dc");
      for (let z = C.maxZ + 8; z <= M.maxZ - 8; z += 3) box(M.minX - 0.6, M.minX, z - 0.15, z + 0.15, 0.4, M.height - 1, "#f2efe6");
      box(mx - 12, mx + 12, M.maxZ, M.maxZ + 4, M.height - 2, M.height - 1.4, "#4a4f5c");
      box(mx - 2.6, mx + 2.6, M.maxZ + 0.6, M.maxZ + 0.8, M.height - 0.8, M.height + 4.4, "#f28c1a", glow);
      box(mx - 1.6, mx + 1.6, M.maxZ + 0.8, M.maxZ + 0.9, M.height, M.height + 3.6, "#fff4e0", glow);
      // The square: trees in planters, benches, bike stands, the tram shelter on Clarastrasse.
      const Sq = STUECKI.square;
      for (let x = Sq.minX + 14; x < Sq.maxX - 4; x += 10) {
        k.push({ geometry: G.cyl, color: "#8a7a62", position: [x, 0.35, Sq.minZ + 9], scale: [1.6, 0.7, 1.6] });
        tree(x, Sq.minZ + 9, 0.85);
        box(x + 3, x + 5, Sq.minZ + 9, Sq.minZ + 9.6, 0.4, 0.55, "#6b4f38");
      }
      for (let i = 0; i < 8; i++) box(Sq.maxX - 14 + i * 1.3, Sq.maxX - 13.94 + i * 1.3, Sq.maxZ - 4, Sq.maxZ - 3, 0, 0.9, "#9aa0aa");
      box(Sq.minX + 0.4, Sq.minX + 2.6, Sq.minZ + 3, Sq.maxZ - 3, 3, 3.2, "#3a3e48");
      box(Sq.minX + 2.4, Sq.minX + 2.5, Sq.minZ + 4, Sq.maxZ - 4, 0.4, 2.9, "#9fc0d8");
    }

    // The Technologiepark: the old dye works' brick hall with a sawtooth roof of north lights, the
    // glass lab blocks with their bands of floors, the tower, a lawn and trees between.
    {
      const H = TECHPARK.hall;
      box(H.minX, H.maxX, H.minZ, H.maxZ, 0, H.height, "#a3503a");
      for (let z = H.minZ; z < H.maxZ - 1; z += 4) {
        k.push({ geometry: G.box, color: "#6d4a3a", position: [(H.minX + H.maxX) / 2, H.height + 1.3, z + 2], rotation: [0.6, 0, 0], scale: [H.maxX - H.minX, 0.25, 4.6] });
        box(H.minX + 0.5, H.maxX - 0.5, z + 3.6, z + 3.8, H.height, H.height + 2.5, "#9cc3dc");
      }
      for (let x = H.minX + 3; x < H.maxX - 2; x += 4) box(x, x + 2, H.maxZ, H.maxZ + 0.08, 2, H.height - 2.5, WINDOW);
      k.push({ geometry: G.cyl, color: "#a3503a", position: [H.minX + 3, 15, H.minZ + 3], scale: [2.2, 30, 2.2] });
      for (const L of [...TECHPARK.labs, TECHPARK.tower]) {
        box(L.minX, L.maxX, L.minZ, L.maxZ, 0, L.height, "#8fb0cc");
        for (let y = 4; y < L.height - 1; y += 3.6) box(L.minX - 0.06, L.maxX + 0.06, L.minZ - 0.06, L.maxZ + 0.06, y, y + 0.6, "#e8eef2");
        for (let y = 5.2; y < L.height - 1.5; y += 3.6) box(L.minX - 0.07, L.minX + (L.maxX - L.minX) * 0.55, L.maxZ - 0.07, L.maxZ + 0.07, y, y + 1.4, WINDOW);
        box(L.minX + 0.4, L.maxX - 0.4, L.minZ + 0.4, L.maxZ - 0.4, L.height, L.height + 0.5, "#3a3e48");
      }
      const T = TECHPARK.tower;
      box(T.minX + 3, T.maxX - 3, T.minZ + 3, T.maxZ - 3, T.height + 0.5, T.height + 4, "#4a4f5c");
      for (const [x, z] of [[108, -402], [108, -380], [150, -405], [86, -448], [100, -452], [118, -452], [64.5, -380], [64.5, -420]] as const) tree(x, z, 1.1);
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
      square: raised(rect(STUECKI.square), 0.15),
      lawn: raised(rect(TECHPARK.campus), 0.1)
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
      <Inked geometry={geo.props} material={kitToon} />
      <mesh geometry={geo.glow}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
      <mesh position={[S.x + S.half - 1.35, RHINE.water + 7.8, (S.minZ + S.maxZ) / 2]}>
        <boxGeometry args={[0.1, 1, S.maxZ - S.minZ - 22]} />
        <meshBasicMaterial ref={neon} toneMapped={false} />
      </mesh>
    </group>
  );
}
