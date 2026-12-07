import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { KLYBECK, RHINE, STUECKI } from "../layout.js";
import { G, kit, type Part } from "../kit.js";
import { paving } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { Inked } from "./common.js";
import { plate } from "./Ground.js";

type R = { minX: number; maxX: number; minZ: number; maxZ: number };
const rect = (r: R): [number, number][] => [[r.minX, r.minZ], [r.maxX, r.minZ], [r.maxX, r.maxZ], [r.minX, r.maxZ]];
const raised = (pts: [number, number][], top: number) => { const g = plate(pts, top); g.translate(0, top, 0); return g; };
const WINDOW = "#ffd58f";

/**
 * Klybeck: the harbour quay with its silo, cranes and containers; the Sandoase beach bar on it;
 * the Nordstern club ship moored alongside, its neon name pulsing; and Stücki Park inland.
 */
export function Klybeck() {
  const m = useMemo(() => ({
    quay: toon({ map: paving([1 / 4, 1 / 4], "#a8a39a") }),
    sand: toon({ color: "#e6cf98" }),
    square: toon({ map: paving([1 / 2.4, 1 / 2.4], "#c4b8a6") })
  }), []);
  const neon = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => { if (neon.current) neon.current.color.setHSL(0.9 + Math.sin(clock.elapsedTime * 0.8) * 0.06, 1, 0.62); });

  const geo = useMemo(() => {
    const k: Part[] = [], glow: Part[] = [];
    const box = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: string, to = k) =>
      to.push({ geometry: G.box, color, position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], scale: [x1 - x0, y1 - y0, z1 - z0] });
    const Q = KLYBECK.quay;

    // The quay's edge: a stone kerb and mooring bollards along the water.
    box(Q.minX - 0.4, Q.minX + 0.4, Q.minZ, Q.maxZ, 0, 0.5, "#8d8f98");
    for (let z = Q.minZ + 4; z < Q.maxZ; z += 12) k.push({ geometry: G.cyl, color: "#2b2c33", position: [Q.minX + 1.2, 0.5, z], scale: [0.5, 0.8, 0.5] });

    // The grain silo: tall concrete cells in a row, a headhouse on top with a band of windows.
    {
      const S = KLYBECK.silo, cells = 4, d = (S.maxZ - S.minZ) / cells, w = S.maxX - S.minX;
      for (let i = 0; i < cells; i++) k.push({ geometry: G.cyl, color: "#cfc8bb", position: [(S.minX + S.maxX) / 2, S.height / 2, S.minZ + d * (i + 0.5)], scale: [w * 0.95, S.height, d * 1.02] });
      box(S.minX + 2, S.maxX - 2, S.minZ + 3, S.maxZ - 3, S.height, S.height + 7, "#bdb6a8");
      box(S.minX + 1.9, S.maxX - 1.9, S.minZ + 4, S.maxZ - 4, S.height + 3, S.height + 4.4, WINDOW);
      box(S.minX - 0.05, S.minX + 0.05, S.minZ + 6, S.maxZ - 6, S.height - 6, S.height - 2, "#2f6b9a");
    }
    // Two harbour cranes on rails along the quay, jibs out over the water.
    for (const z of KLYBECK.cranes) {
      const x0 = Q.minX + 3, x1 = Q.minX + 13;
      for (const x of [x0, x1]) for (const dz of [-3, 3]) box(x - 0.4, x + 0.4, z + dz - 0.4, z + dz + 0.4, 0, 14, "#d08a2a");
      box(x0 - 0.5, x1 + 0.5, z - 3.6, z + 3.6, 14, 16, "#d08a2a");
      box(x0 + 2, x1 - 2, z - 2, z + 2, 16, 19, "#e0a040");
      k.push({ geometry: G.box, color: "#d08a2a", position: [x0 - 8, 19.5, z], rotation: [0, 0, -0.22], scale: [22, 0.8, 1] });
      box(x0 - 16, x0 - 15.7, z - 0.15, z + 0.15, 9, 22, "#2b2c33");
    }
    // Stacked containers.
    {
      const C = KLYBECK.containers, colors = ["#c0392b", "#2f6b9a", "#2f8f4e", "#d08a2a", "#7a4a8a", "#3a8a8a"];
      let n = 0;
      for (let x = C.minX; x < C.maxX - 2; x += 2.7) for (let z = C.minZ; z < C.maxZ - 5; z += 6.4) for (let y = 0; y < 1 + ((n * 7) % 3); y++) {
        box(x, x + 2.5, z, z + 6.1, y * 2.6, y * 2.6 + 2.55, colors[n++ % colors.length]!);
      }
    }
    // The Sandoase: a container bar with a lit hatch, deck chairs, parasols, palms in tubs, string lights.
    {
      const S = KLYBECK.sandoase;
      box(S.maxX - 3, S.maxX - 0.6, S.minZ + 14, S.maxZ - 14, 0.15, 2.75, "#2f8f4e");
      box(S.maxX - 3.05, S.maxX - 2.95, S.minZ + 16, S.maxZ - 16, 1.1, 2.1, WINDOW);
      box(S.maxX - 5, S.maxX - 3, S.minZ + 14, S.maxZ - 14, 2.6, 2.8, "#f2efe6");
      const chair: [number, number][] = [];
      for (let z = S.minZ + 3; z < S.maxZ - 3; z += 3.2) for (const x of [S.minX + 4, S.minX + 8]) chair.push([x, z]);
      chair.forEach(([x, z], i) => {
        const c = ["#d0243a", "#2f6b9a", "#f2c94c", "#2f8f4e"][i % 4]!;
        k.push({ geometry: G.box, color: c, position: [x, 0.45, z], rotation: [0, 0, 0.5], scale: [1.6, 0.08, 0.7] });
        k.push({ geometry: G.box, color: "#8a6a4a", position: [x + 0.2, 0.25, z], scale: [1.4, 0.4, 0.7] });
      });
      for (let z = S.minZ + 5; z < S.maxZ - 3; z += 9) {
        k.push({ geometry: G.cyl, color: "#3a3e48", position: [S.minX + 12, 1.3, z], scale: [0.06, 2.6, 0.06] });
        k.push({ geometry: G.cone, color: ["#f2efe6", "#d0243a"][Math.floor(z) % 2 === 0 ? 0 : 1]!, position: [S.minX + 12, 2.6, z], scale: [3, 0.7, 3] });
      }
      for (const [x, z] of [[S.minX + 2, S.minZ + 1.5], [S.minX + 2, S.maxZ - 1.5], [S.maxX - 6, S.minZ + 2], [S.maxX - 6, S.maxZ - 2]] as const) {
        k.push({ geometry: G.cyl, color: "#8a6a4a", position: [x, 0.4, z], scale: [0.9, 0.8, 0.9] });
        k.push({ geometry: G.cyl, color: "#7a5a3a", position: [x, 3, z], rotation: [0, 0, 0.08], scale: [0.28, 4.6, 0.28] });
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.push({ geometry: G.box, color: "#3f8a4a", position: [x + Math.cos(a) * 1.3, 5.1, z + Math.sin(a) * 1.3], rotation: [0, -a, -0.45], scale: [2.8, 0.08, 0.6] }); }
      }
      for (let z = S.minZ + 2; z <= S.maxZ - 2; z += 2) for (const x of [S.minX + 6, S.maxX - 6]) glow.push({ geometry: G.sphere, color: "#ffe08a", position: [x, 3.4 - Math.abs(((z - S.minZ) % 8) - 4) * 0.12, z], scale: [0.3, 0.3, 0.3] });
    }

    // The Nordstern: a long river ship moored at the quay, dark hull, white decks, lit portholes.
    {
      const S = KLYBECK.ship, w = (y0: number, y1: number, inset: number, color: string, to = k) => box(S.x - S.half + inset, S.x + S.half - inset, S.minZ + inset * 2, S.maxZ - inset * 2, y0, y1, color, to);
      const wl = RHINE.water;
      w(wl - 0.6, wl + 1.8, 0, "#1d2a4a");
      k.push({ geometry: G.cone, color: "#1d2a4a", position: [S.x, wl + 0.6, S.minZ - 2.4], rotation: [-Math.PI / 2, 0, 0], scale: [S.half * 1.4, 5, 2.4] });
      w(wl + 1.8, wl + 2, 0, "#f2efe6");
      w(wl + 2, wl + 4.4, 0.6, "#f2efe6");
      w(wl + 4.4, wl + 6.4, 1.4, "#e8e2d6");
      w(wl + 6.4, wl + 6.7, 1.1, "#2b2c33");
      for (let z = S.minZ + 3; z < S.maxZ - 2; z += 2.2) for (const x of [S.x - S.half - 0.02, S.x + S.half + 0.02]) k.push({ geometry: G.sphere, color: WINDOW, position: [x, wl + 1, z], scale: [0.15, 0.55, 0.55] });
      box(S.x - S.half + 0.55, S.x + S.half - 0.55, S.minZ + 2, S.maxZ - 2, wl + 2.8, wl + 3.8, WINDOW);
      box(S.x - S.half + 1.35, S.x + S.half - 1.35, S.minZ + 4, S.maxZ - 4, wl + 5, wl + 5.9, "#9cc3dc");
      // The neon NORDSTERN sign along the top deck, and a star on the bow mast.
      // (The sign itself is drawn apart so its neon can pulse.)
      box(S.x + S.half - 1.5, S.x + S.half - 1.3, S.minZ + 10, S.maxZ - 10, wl + 6.7, wl + 7.3, "#2b2c33");
      box(S.x - 0.12, S.x + 0.12, S.minZ + 2.8, S.minZ + 3.2, wl + 6.7, wl + 11, "#2b2c33");
      glow.push({ geometry: G.sphere, color: "#ffe08a", position: [S.x, wl + 11.3, S.minZ + 3], scale: [0.8, 0.8, 0.8] });
      // A gangway to the quay.
      k.push({ geometry: G.box, color: "#8d8f98", position: [(S.x + S.half + KLYBECK.quay.minX) / 2, wl + 2.4, (S.minZ + S.maxZ) / 2], rotation: [0, 0, 0.22], scale: [KLYBECK.quay.minX - S.x - S.half + 0.6, 0.15, 1.6] });
    }

    // Stücki Park: a long low mall with a tall glass front onto its square, cars parked on the roof,
    // the name lit over the doors; an office tower behind; trees and benches on the square.
    {
      const M = STUECKI.mall, T = STUECKI.tower, mx = (M.minX + M.maxX) / 2;
      box(M.minX, M.maxX, M.minZ, M.maxZ, 0, M.height, "#d9d4ca");
      box(M.minX + 8, M.maxX - 8, M.maxZ - 0.05, M.maxZ + 0.1, 1, M.height - 2, "#9cc3dc");
      for (let x = M.minX + 8; x <= M.maxX - 8; x += 3) box(x - 0.1, x + 0.1, M.maxZ + 0.1, M.maxZ + 0.2, 1, M.height - 2, "#4a4f5c");
      box(M.minX + 6, M.maxX - 6, M.maxZ, M.maxZ + 4, M.height - 1.8, M.height - 1.2, "#4a4f5c");
      box(mx - 10, mx + 10, M.maxZ + 0.2, M.maxZ + 0.35, M.height - 1, M.height + 1, "#c0392b");
      box(mx - 8.5, mx + 8.5, M.maxZ + 0.35, M.maxZ + 0.45, M.height - 0.6, M.height + 0.6, "#f5f2e8");
      // Roof parking: marked bays and cars.
      const carC = ["#c0392b", "#2f6b9a", "#e8e2d6", "#2b2c33", "#7a8a9a", "#d08a2a"];
      let n = 0;
      for (let x = M.minX + 4; x < M.maxX - 4; x += 3.2) for (const z of [M.minZ + 8, M.minZ + 20, M.maxZ - 20, M.maxZ - 8]) {
        box(x - 0.06, x + 0.06, z - 2.6, z + 2.6, M.height, M.height + 0.03, "#f2efe6");
        if ((n++ * 5) % 7 < 4) { box(x + 0.4, x + 2.6, z - 2.1, z + 2.1, M.height, M.height + 1.1, carC[n % carC.length]!); box(x + 0.6, x + 2.4, z - 1, z + 1.2, M.height + 1.1, M.height + 1.7, "#2b3550"); }
      }
      // The office tower, banded glass.
      box(T.minX, T.maxX, T.minZ, T.maxZ, 0, T.height, "#7590b8");
      for (let y = 4; y < T.height - 1; y += 3.4) box(T.minX - 0.05, T.maxX + 0.05, T.minZ - 0.05, T.maxZ + 0.05, y, y + 0.5, "#2a3c60");
      for (let y = 5.6; y < T.height - 2; y += 3.4) box(T.minX - 0.06, T.maxX + 0.06, T.maxZ - 6, T.maxZ + 0.06, y, y + 1.2, WINDOW);
      // The square: trees in planters, benches, bike stands, a tram shelter on Clarastrasse.
      const Sq = STUECKI.square;
      for (let x = Sq.minX + 12; x < Sq.maxX - 4; x += 10) {
        k.push({ geometry: G.cyl, color: "#8a7a62", position: [x, 0.35, (Sq.minZ + Sq.maxZ) / 2], scale: [1.6, 0.7, 1.6] });
        k.push({ geometry: G.cyl, color: "#6b4f38", position: [x, 1.6, (Sq.minZ + Sq.maxZ) / 2], scale: [0.25, 2.2, 0.25] });
        k.push({ geometry: G.sphere, color: "#3f7a4a", position: [x, 3.6, (Sq.minZ + Sq.maxZ) / 2], scale: [3.2, 2.8, 3.2] });
        box(x + 3, x + 5, Sq.minZ + 5, Sq.minZ + 5.6, 0.4, 0.55, "#6b4f38");
      }
      box(Sq.minX + 0.4, Sq.minX + 2.6, Sq.minZ + 4, Sq.maxZ - 4, 0.15, 0.4, "#b7b2a8");
      box(Sq.minX + 0.4, Sq.minX + 2.6, Sq.minZ + 6, Sq.maxZ - 6, 3, 3.2, "#3a3e48");
      box(Sq.minX + 2.4, Sq.minX + 2.5, Sq.minZ + 7, Sq.maxZ - 7, 0.4, 2.9, "#9fc0d8");
    }
    return { props: kit(k), glow: kit(glow) };
  }, []);

  const S = KLYBECK.ship;
  return (
    <group>
      <mesh geometry={useMemo(() => raised(rect(KLYBECK.quay), 0.16), [])} material={m.quay} receiveShadow />
      <mesh geometry={useMemo(() => raised(rect(KLYBECK.sandoase), 0.2), [])} material={m.sand} receiveShadow />
      <mesh geometry={useMemo(() => raised(rect(STUECKI.square), 0.15), [])} material={m.square} receiveShadow />
      <Inked geometry={geo.props} material={kitToon} />
      <mesh geometry={geo.glow}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
      <mesh position={[S.x + S.half - 1.35, RHINE.water + 7.8, (S.minZ + S.maxZ) / 2]}>
        <boxGeometry args={[0.1, 1, S.maxZ - S.minZ - 22]} />
        <meshBasicMaterial ref={neon} toneMapped={false} />
      </mesh>
    </group>
  );
}
