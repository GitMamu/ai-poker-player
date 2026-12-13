import { useMemo } from "react";
import * as THREE from "three";
import { CASINO, ST_JOHANN } from "../layout.js";
import { G, kit, type Part } from "../kit.js";
import { asphalt, grass, paving, riverWater } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { Inked } from "./common.js";
import { plate } from "./Ground.js";

type R = { minX: number; maxX: number; minZ: number; maxZ: number };
const rect = (r: R): [number, number][] => [[r.minX, r.minZ], [r.maxX, r.minZ], [r.maxX, r.maxZ], [r.minX, r.maxZ]];
const raised = (pts: [number, number][], top: number) => { const g = plate(pts, top); g.translate(0, top, 0); return g; };

/**
 * The west of St. Johann round the casino: the tree-lined avenue between it and the Novartis
 * Campus, the side street to Flughafenstrasse, and Kannenfeldpark to the south with its paths, pond, playground and old trees.
 */
export function StJohann() {
  const S = ST_JOHANN, A = S.area, P = S.park;
  const m = useMemo(() => ({
    road: toon({ map: asphalt([1, 12]) }),
    roadX: toon({ map: asphalt([12, 1]) }),
    walk: toon({ map: paving([1 / 2.4, 1 / 2.4], "#b9b2a4") }),
    lawn: toon({ map: grass([1 / 4, 1 / 4]) }),
    path: toon({ color: "#d8c89e" }),
    water: toon({ map: riverWater([1 / 8, 1 / 8]), emissive: new THREE.Color("#0e2446"), halftone: false })
  }), []);
  const ground = useMemo(() => ({
    walk: raised(rect(A), 0.012),
    avenue: raised(rect({ minX: S.avenue.x - S.avenue.halfWidth, maxX: S.avenue.x + S.avenue.halfWidth, minZ: A.minZ, maxZ: A.maxZ }), 0.03),
    street: raised(rect({ minX: A.minX, maxX: S.avenue.x - S.avenue.halfWidth, minZ: S.street.z - S.street.halfWidth, maxZ: S.street.z + S.street.halfWidth }), 0.035),
    park: raised(rect(P), 0.05),
    volta: raised(rect(S.voltamatte), 0.05),
    pitch: raised(rect({ minX: S.voltamatte.minX + 6, maxX: S.voltamatte.minX + 36, minZ: S.voltamatte.minZ + 8, maxZ: S.voltamatte.minZ + 26 }), 0.07),
    voltaPath: raised(rect({ minX: S.voltamatte.minX, maxX: S.voltamatte.maxX, minZ: S.voltamatte.maxZ - 14, maxZ: S.voltamatte.maxZ - 11.6 }), 0.07),
    paths: [
      raised(rect({ minX: P.minX, maxX: P.maxX, minZ: P.pond.z + P.pond.r + 2, maxZ: P.pond.z + P.pond.r + 4.5 }), 0.07),
      raised(rect({ minX: P.minX + 14, maxX: P.minX + 16.5, minZ: P.minZ, maxZ: P.maxZ }), 0.07),
      raised(rect({ minX: P.maxX - 18, maxX: P.maxX - 15.5, minZ: P.minZ, maxZ: P.maxZ }), 0.07)
    ],
    pond: (() => { const g = new THREE.CircleGeometry(P.pond.r, 28); g.rotateX(-Math.PI / 2); g.translate(P.pond.x, 0.09, P.pond.z); return g; })()
  }), [A, P, S]);

  const geo = useMemo(() => {
    const k: Part[] = [], glow: Part[] = [];
    const box = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: string, to = k) =>
      to.push({ geometry: G.box, color, position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], scale: [x1 - x0, y1 - y0, z1 - z0] });
    const tree = (x: number, z: number, s = 1, color = "#3f7a4a") => {
      k.push({ geometry: G.cyl, color: "#6b4f38", position: [x, 1.2 * s, z], scale: [0.22 * s, 2.4 * s, 0.22 * s] });
      k.push({ geometry: G.sphere, color, position: [x, 3.3 * s, z], scale: [2.6 * s, 2.6 * s, 2.6 * s] });
    };
    const lamp = (x: number, z: number) => {
      k.push({ geometry: G.cyl, color: "#2b2c33", position: [x, 2.3, z], scale: [0.11, 4.6, 0.11] });
      glow.push({ geometry: G.sphere, color: "#fff2c8", position: [x, 4.7, z], scale: [0.45, 0.45, 0.45] });
    };

    // The avenue: plane trees both sides the whole way, lamps between.
    for (let z = A.minZ + 5; z < A.maxZ - 2; z += 9) {
      if (Math.abs(z - S.street.z) < 6) continue;
      for (const s of [-1, 1]) tree(S.avenue.x + s * (S.avenue.halfWidth + 1.8), z, 0.95);
      lamp(S.avenue.x - S.avenue.halfWidth - 0.6, z + 4.5);
    }
    // The side street: trees on its north side.
    for (let x = A.minX + 6; x < S.avenue.x - 8; x += 10) tree(x, S.street.z - S.street.halfWidth - 1.6, 0.85);

    // Kannenfeldpark: old trees round the lawns, a ring of them round the pond, benches, a playground.
    for (let x = P.minX + 3; x < P.maxX - 1; x += 7) for (const z of [P.minZ + 3, P.maxZ - 3]) tree(x, z, 1.1, "#3a6e44");
    for (let z = P.minZ + 10; z < P.maxZ - 8; z += 8) for (const x of [P.minX + 3, P.maxX - 3]) tree(x, z, 1.1, "#3a6e44");
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 5) tree(P.pond.x + Math.cos(a) * (P.pond.r + 4), P.pond.z + Math.sin(a) * (P.pond.r + 4) - 1, 0.9, "#4f8a4a");
    for (const x of [P.minX + 24, P.minX + 32, P.maxX - 26]) box(x - 1.2, x + 1.2, P.pond.z + P.pond.r + 4.8, P.pond.z + P.pond.r + 5.4, 0.1, 0.55, "#8a6a4f");
    {
      const px = P.maxX - 8, pz = P.minZ + 14;
      box(px - 5, px + 5, pz - 4, pz + 4, 0.06, 0.12, "#e6cf98");
      box(px - 3, px - 2.8, pz - 1, pz - 0.8, 0, 2.6, "#d0243a");
      box(px + 1, px + 1.2, pz - 1, pz - 0.8, 0, 2.6, "#d0243a");
      box(px - 3, px + 1.2, pz - 1, pz - 0.8, 2.5, 2.7, "#d0243a");
      k.push({ geometry: G.box, color: "#2f6b9a", position: [px + 3, 0.9, pz + 2], rotation: [0.5, 0, 0], scale: [0.9, 0.1, 4] });
    }
    for (const [x, z] of [[P.minX + 15, P.minZ + 6], [P.maxX - 17, P.maxZ - 6], [P.minX + 40, P.pond.z + P.pond.r + 3]] as const) lamp(x, z);
    void CASINO;
    // The Voltamatte north of the casino: a fenced pitch with goals, big trees, a playground, benches.
    {
      const V = S.voltamatte, x0 = V.minX + 6, x1 = V.minX + 36, z0 = V.minZ + 8, z1 = V.minZ + 26;
      for (const [a, b] of [[z0, z0 + 0.1], [z1 - 0.1, z1]] as const) box(x0, x1, a, b, 0.07, 1.6, "#3a3e48");
      for (const [a, b] of [[x0, x0 + 0.1], [x1 - 0.1, x1]] as const) box(a, b, z0, z1, 0.07, 1.6, "#3a3e48");
      box((x0 + x1) / 2 - 0.05, (x0 + x1) / 2 + 0.05, z0, z1, 0.07, 0.1, "#f5f2e8");
      for (const x of [x0 + 1, x1 - 1.6]) box(x, x + 0.6, (z0 + z1) / 2 - 2, (z0 + z1) / 2 + 2, 0.07, 1.8, "#f5f2e8");
      const greens = ["#3f7a4a", "#4f8a3c", "#2f6a44", "#5b9a4a"];
      for (const [dx, dz, s] of [[44, 6, 1.3], [54, 14, 1.1], [64, 6, 1.2], [46, 26, 1], [68, 24, 1.25], [4, 40, 1.1], [16, 52, 1.2], [30, 40, 0.95], [58, 48, 1.15], [70, 40, 1]] as const) tree(V.minX + dx, V.minZ + dz, s, greens[(dx + dz) % 4]);
      const px = V.minX + 44, pz = V.maxZ - 6;
      box(px - 5, px + 5, pz - 3.5, pz + 3.5, 0.05, 0.12, "#d6b98a");
      box(px - 3, px - 2.8, pz - 1, pz + 1, 0.1, 2.8, "#2f6b9a");
      box(px - 1, px - 0.8, pz - 1, pz + 1, 0.1, 2.8, "#2f6b9a");
      box(px - 3.1, px - 0.7, pz - 1.1, pz + 1.1, 2.8, 3, "#2f6b9a");
      k.push({ geometry: G.box, color: "#d0243a", position: [px + 2.5, 0.9, pz], rotation: [0, 0, 0.45], scale: [4, 0.15, 1.1] });
      for (let x = V.minX + 8; x < V.maxX; x += 18) { box(x, x + 2.4, V.maxZ - 10.6, V.maxZ - 9.9, 0.1, 0.55, "#8a6a4f"); lamp(x + 6, V.maxZ - 15); }
    }
    return { props: kit(k), glow: kit(glow) };
  }, [A, P, S]);

  return (
    <group>
      <mesh geometry={ground.walk} material={m.walk} receiveShadow />
      <mesh geometry={ground.avenue} material={m.road} receiveShadow />
      <mesh geometry={ground.street} material={m.roadX} receiveShadow />
      <mesh geometry={ground.park} material={m.lawn} receiveShadow />
      <mesh geometry={ground.volta} material={m.lawn} receiveShadow />
      <mesh geometry={ground.pitch} material={m.lawn} receiveShadow />
      <mesh geometry={ground.voltaPath} material={m.path} receiveShadow />
      {ground.paths.map((g, i) => <mesh key={i} geometry={g} material={m.path} receiveShadow />)}
      <mesh geometry={ground.pond} material={m.water} />
      <Inked geometry={geo.props} material={kitToon} />
      <mesh geometry={geo.glow}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
    </group>
  );
}
