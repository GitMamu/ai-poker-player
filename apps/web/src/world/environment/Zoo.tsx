import { useMemo } from "react";
import * as THREE from "three";
import { roadPath, ZOO, ZOO_PATHS } from "../layout.js";
import { G, kit, type Part } from "../kit.js";
import { grass, paving } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { Inked } from "./common.js";
import { plate } from "./Ground.js";

type R = { minX: number; maxX: number; minZ: number; maxZ: number };
const rect = (r: R): [number, number][] => [[r.minX, r.minZ], [r.maxX, r.minZ], [r.maxX, r.maxZ], [r.minX, r.maxZ]];
const circle = (x: number, z: number, r: number, n = 32): [number, number][] =>
  Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * r, z + Math.sin((i / n) * Math.PI * 2) * r * 0.8]);
const raised = (pts: [number, number][], top: number) => { const g = plate(pts, top); g.translate(0, top, 0); return g; };


/** An elephant facing +x, standing on y = 0. */
function elephant(out: Part[], x: number, z: number, turn: number, s = 1) {
  const c = Math.cos(turn), sn = Math.sin(turn);
  const at = (lx: number, y: number, lz: number): [number, number, number] => [x + (lx * c - lz * sn) * s, y * s, z + (lx * sn + lz * c) * s];
  const grey = "#8d8a93", dark = "#6f6c76";
  out.push(
    { geometry: G.sphere, color: grey, position: at(0, 2.1, 0), rotation: [0, -turn, 0], scale: [3.4 * s, 2.3 * s, 2.1 * s] },
    { geometry: G.sphere, color: grey, position: at(1.9, 2.6, 0), rotation: [0, -turn, 0], scale: [1.5 * s, 1.5 * s, 1.4 * s] },
    { geometry: G.box, color: dark, position: at(1.7, 2.6, 0.85), rotation: [0, -turn, 0], scale: [0.9 * s, 1.3 * s, 0.12 * s] },
    { geometry: G.box, color: dark, position: at(1.7, 2.6, -0.85), rotation: [0, -turn, 0], scale: [0.9 * s, 1.3 * s, 0.12 * s] },
    { geometry: G.cyl, color: grey, position: at(2.7, 1.5, 0), rotation: [0, -turn, 0.25], scale: [0.35 * s, 1.9 * s, 0.35 * s] },
    { geometry: G.cone, color: "#f3eee0", position: at(2.45, 2.0, 0.35), rotation: [0, -turn, -1.9], scale: [0.14 * s, 0.6 * s, 0.14 * s] },
    { geometry: G.cone, color: "#f3eee0", position: at(2.45, 2.0, -0.35), rotation: [0, -turn, -1.9], scale: [0.14 * s, 0.6 * s, 0.14 * s] }
  );
  for (const [lx, lz] of [[1, 0.6], [1, -0.6], [-1, 0.6], [-1, -0.6]]) out.push({ geometry: G.cyl, color: grey, position: at(lx!, 0.75, lz!), rotation: [0, -turn, 0], scale: [0.6 * s, 1.5 * s, 0.6 * s] });
}

/** A giraffe facing +x: spotted body, long neck, ossicones. */
function giraffe(out: Part[], x: number, z: number, turn: number) {
  const c = Math.cos(turn), sn = Math.sin(turn);
  const at = (lx: number, y: number, lz: number): [number, number, number] => [x + lx * c - lz * sn, y, z + lx * sn + lz * c];
  const coat = "#d9a441", spot = "#8a5a2b";
  out.push(
    { geometry: G.box, color: coat, position: at(0, 2.6, 0), rotation: [0, -turn, 0], scale: [2.2, 1.1, 0.9] },
    { geometry: G.box, color: coat, position: at(1.3, 4.1, 0), rotation: [0, -turn, -0.45], scale: [0.4, 2.8, 0.4] },
    { geometry: G.box, color: coat, position: at(1.95, 5.4, 0), rotation: [0, -turn, 0], scale: [0.9, 0.4, 0.38] },
    { geometry: G.cyl, color: spot, position: at(1.75, 5.75, 0.1), rotation: [0, -turn, 0], scale: [0.08, 0.35, 0.08] },
    { geometry: G.cyl, color: spot, position: at(1.75, 5.75, -0.1), rotation: [0, -turn, 0], scale: [0.08, 0.35, 0.08] }
  );
  for (const [lx, lz] of [[-0.6, 0.3], [0.2, -0.3], [0.7, 0.25]]) out.push({ geometry: G.box, color: spot, position: at(lx!, 2.65, lz! > 0 ? 0.46 : -0.46), rotation: [0, -turn, 0], scale: [0.45, 0.4, 0.02] });
  for (const [lx, lz] of [[0.85, 0.3], [0.85, -0.3], [-0.85, 0.3], [-0.85, -0.3]]) out.push({ geometry: G.box, color: coat, position: at(lx!, 1.05, lz!), rotation: [0, -turn, 0], scale: [0.18, 2.1, 0.18] });
}

/** A flamingo: pink body, one thin leg, an S of a neck. */
function flamingo(out: Part[], x: number, z: number, turn: number) {
  const dx = Math.cos(turn) * 0.25, dz = Math.sin(turn) * 0.25;
  out.push(
    { geometry: G.cyl, color: "#d96d7f", position: [x, 0.55, z], scale: [0.04, 1.1, 0.04] },
    { geometry: G.sphere, color: "#f08ca0", position: [x, 1.2, z], rotation: [0, -turn, 0], scale: [0.7, 0.4, 0.38] },
    { geometry: G.cyl, color: "#f08ca0", position: [x + dx, 1.6, z + dz], scale: [0.06, 0.7, 0.06] },
    { geometry: G.sphere, color: "#f08ca0", position: [x + dx * 1.6, 1.95, z + dz * 1.6], scale: [0.18, 0.16, 0.16] },
    { geometry: G.cone, color: "#2a2b31", position: [x + dx * 2.3, 1.9, z + dz * 2.3], rotation: [0, 0, Math.PI / 2], scale: [0.06, 0.2, 0.06] }
  );
}

/**
 * Zoo Basel, the Zolli: a leafy park behind a fence, a gate on its corner, paths winding past a
 * sandy elephant yard and house, a grass savannah with giraffes and lone trees, the pink
 * flamingos in their pond, and a little duck pond.
 */
export function Zoo() {
  const m = useMemo(() => ({
    lawn: toon({ map: grass([1 / 4, 1 / 4]) }),
    savannah: toon({ color: "#9fae5e" }),
    sand: toon({ color: "#cdb27a" }),
    water: new THREE.MeshBasicMaterial({ color: "#3d7fc4" }),
    path: toon({ map: paving([1 / 1.6, 1 / 1.6], "#c9b99a"), side: THREE.DoubleSide })
  }), []);

  const geo = useMemo(() => {
    const ground = raised(rect(ZOO), 0.12);
    const savannah = raised(rect(ZOO.savannah), 0.14);
    const sand = raised(rect(ZOO.elephants), 0.14);
    const ponds = [raised(circle(ZOO.flamingos.x, ZOO.flamingos.z, ZOO.flamingos.r), 0.17), raised(circle(ZOO.ducks.x, ZOO.ducks.z, ZOO.ducks.r), 0.17)];
    // Paths as ribbons.
    const paths = ZOO_PATHS.map((pts) => {
      const p = roadPath(pts, 1), pos: number[] = [], uv: number[] = [];
      let run = 0;
      for (let i = 0; i < p.length - 1; i++) {
        const [ax, az] = p[i]!, [bx, bz] = p[i + 1]!, len = Math.hypot(bx - ax, bz - az) || 1;
        const nx = -(bz - az) / len * 1.3, nz = (bx - ax) / len * 1.3;
        const q = [[ax + nx, az + nz, 0, run], [bx + nx, bz + nz, 0, run + len], [bx - nx, bz - nz, 2.6, run + len], [ax - nx, az - nz, 2.6, run]];
        for (const k of [0, 2, 1, 0, 3, 2]) { pos.push(q[k]![0]!, 0.16, q[k]![1]!); uv.push(q[k]![2]!, q[k]![3]!); }
        run += len;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      return g;
    });

    const k: Part[] = [];
    // The fence round the zoo, open at the gate; low walls round the enclosures.
    const fence = (r: R, h: number, color: string, gap?: { x: number; z: number }) => {
      const edges: [number, number, number, number][] = [[r.minX, r.minZ, r.maxX, r.minZ], [r.maxX, r.minZ, r.maxX, r.maxZ], [r.maxX, r.maxZ, r.minX, r.maxZ], [r.minX, r.maxZ, r.minX, r.minZ]];
      for (const [ax, az, bx, bz] of edges) {
        const len = Math.hypot(bx - ax, bz - az);
        for (let t = 0; t < len; t += 2.5) {
          const x = ax + ((bx - ax) * t) / len, z = az + ((bz - az) * t) / len;
          if (gap && Math.hypot(x - gap.x, z - gap.z) < 4) continue;
          k.push({ geometry: G.box, color, position: [x, h / 2 + 0.12, z], scale: [0.12, h, 0.12] });
          const nx = ax + ((bx - ax) * Math.min(len, t + 2.5)) / len, nz = az + ((bz - az) * Math.min(len, t + 2.5)) / len;
          if (gap && Math.hypot(nx - gap.x, nz - gap.z) < 4) continue;
          k.push({ geometry: G.box, color, position: [(x + nx) / 2, h * 0.85 + 0.12, (z + nz) / 2], rotation: [0, -Math.atan2(nz - z, nx - x), 0], scale: [Math.hypot(nx - x, nz - z), 0.1, 0.08] });
        }
      }
    };
    fence(ZOO, 1.8, "#2f4a3a", ZOO.gate);
    fence(ZOO.elephants, 1.2, "#8a7a62");
    fence(ZOO.savannah, 1.4, "#6b5a44");
    // The gate: two stone pillars and a green beam with lights.
    for (const dx of [-3.5, 3.5]) k.push({ geometry: G.box, color: "#b9a58c", position: [ZOO.gate.x + dx, 2.2, ZOO.gate.z], scale: [1.2, 4.4, 1.2] });
    k.push({ geometry: G.box, color: "#2f6b4f", position: [ZOO.gate.x, 4.6, ZOO.gate.z], scale: [8.6, 1.1, 0.8] });
    k.push({ geometry: G.box, color: "#ffd58f", position: [ZOO.gate.x, 4.6, ZOO.gate.z - 0.42], scale: [6, 0.5, 0.04] });
    // The elephant house: a low hall with a rounded green roof and lit windows.
    const H = ZOO.house, hx = (H.minX + H.maxX) / 2, hz = (H.minZ + H.maxZ) / 2;
    k.push({ geometry: G.box, color: "#c9b48e", position: [hx, H.height / 2, hz], scale: [H.maxX - H.minX, H.height, H.maxZ - H.minZ] });
    k.push({ geometry: G.sphere, color: "#5f8a5a", position: [hx, H.height, hz], scale: [H.maxX - H.minX + 1, 5, H.maxZ - H.minZ + 1] });
    k.push({ geometry: G.box, color: "#ffd58f", position: [hx, 3, H.minZ - 0.05], scale: [H.maxX - H.minX - 4, 2.4, 0.1] });
    // The animals.
    elephant(k, -104, 302, 0.3);
    elephant(k, -86, 312, 2.6);
    elephant(k, -80, 298, -0.8, 0.6);
    giraffe(k, -190, 304, 0.2);
    giraffe(k, -172, 320, 2.8);
    giraffe(k, -154, 306, -1.2);
    giraffe(k, -162, 334, 1.4);
    for (let i = 0; i < 22; i++) {
      const a = i * 2.39996, r = 2 + (i % 5) * 1.7;
      flamingo(k, ZOO.flamingos.x + Math.cos(a) * r, ZOO.flamingos.z + Math.sin(a) * r * 0.8, a + 1);
    }
    // Ducks on the little pond.
    for (let i = 0; i < 6; i++) k.push({ geometry: G.sphere, color: i % 2 ? "#f3eee0" : "#4f6b3a", position: [ZOO.ducks.x + Math.cos(i * 1.7) * 3.2, 0.35, ZOO.ducks.z + Math.sin(i * 1.7) * 2.2], scale: [0.45, 0.3, 0.3] });
    return { ground, savannah, sand, ponds, paths, props: kit(k) };
  }, []);

  return (
    <group>
      <mesh geometry={geo.ground} material={m.lawn} receiveShadow />
      <mesh geometry={geo.savannah} material={m.savannah} receiveShadow />
      <mesh geometry={geo.sand} material={m.sand} receiveShadow />
      {geo.ponds.map((g, i) => <mesh key={i} geometry={g} material={m.water} />)}
      {geo.paths.map((g, i) => <mesh key={i} geometry={g} material={m.path} receiveShadow />)}
      <Inked geometry={geo.props} material={kitToon} />
    </group>
  );
}
