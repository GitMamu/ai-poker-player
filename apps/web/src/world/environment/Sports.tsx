import { useMemo } from "react";
import { SPORTS } from "../layout.js";
import { G, kit, type Part } from "../kit.js";
import { paving } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { Inked } from "./common.js";
import { plate } from "./Ground.js";

type R = { minX: number; maxX: number; minZ: number; maxZ: number };
const rect = (r: R): [number, number][] => [[r.minX, r.minZ], [r.maxX, r.minZ], [r.maxX, r.maxZ], [r.minX, r.maxZ]];
const raised = (pts: [number, number][], top: number) => { const g = plate(pts, top); g.translate(0, top, 0); return g; };

/**
 * The sports ground on the Kleinbasel bank: a football pitch on artificial turf with goals, lines
 * and a ball fence, players mid-game; two tennis courts in red clay and blue hard court behind a
 * fence; and a calisthenics park on a rubber floor with pull-up bars, parallel bars, monkey bars
 * and rings, people training. Trees and lamps round it all.
 */
export function Sports() {
  const S = SPORTS;
  const m = useMemo(() => ({
    ground: toon({ map: paving([1 / 2.4, 1 / 2.4], "#cfc5b2") }),
    turf: toon({ color: "#3f9a4f" }),
    clay: toon({ color: "#c0603a" }),
    hard: toon({ color: "#2f6b9a" }),
    rubber: toon({ color: "#8a3a3a" })
  }), []);
  const ground = useMemo(() => ({
    area: raised(rect(S.area), 0.04),
    pitch: raised(rect(S.pitch), 0.08),
    courts: S.courts.map((c, i) => raised(rect({ minX: c.minX - 2, maxX: c.maxX + 2, minZ: c.minZ - 1.5, maxZ: c.maxZ + 1.5 }), 0.08 + i * 0.002)),
    gym: raised(rect(S.gym), 0.08)
  }), [S]);

  const geo = useMemo(() => {
    const k: Part[] = [], glow: Part[] = [];
    const box = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: string, to = k) =>
      to.push({ geometry: G.box, color, position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], scale: [x1 - x0, y1 - y0, z1 - z0] });
    const line = (x0: number, x1: number, z0: number, z1: number) => box(x0, x1, z0, z1, 0.08, 0.1, "#f2efe6");
    const person = (x: number, z: number, shirt: string, y = 0.08, arms = false) => {
      k.push({ geometry: G.box, color: "#2b2c33", position: [x, y + 0.4, z], scale: [0.36, 0.8, 0.26] });
      k.push({ geometry: G.box, color: shirt, position: [x, y + 1.15, z], scale: [0.44, 0.7, 0.3] });
      k.push({ geometry: G.sphere, color: "#e0b48a", position: [x, y + 1.72, z], scale: [0.34, 0.34, 0.34] });
      if (arms) box(x - 0.08, x + 0.08, z - 0.06, z + 0.06, y + 1.5, y + 2.3, "#e0b48a");
    };
    const tree = (x: number, z: number, s = 1) => {
      k.push({ geometry: G.cyl, color: "#6b4f38", position: [x, 1.1 * s, z], scale: [0.2 * s, 2.2 * s, 0.2 * s] });
      k.push({ geometry: G.sphere, color: "#3f7a4a", position: [x, 3 * s, z], scale: [2.4 * s, 2.2 * s, 2.4 * s] });
    };
    const lamp = (x: number, z: number, h = 4.6) => {
      k.push({ geometry: G.cyl, color: "#2b2c33", position: [x, h / 2, z], scale: [0.1, h, 0.1] });
      glow.push({ geometry: G.sphere, color: "#fff2c8", position: [x, h + 0.1, z], scale: [0.45, 0.45, 0.45] });
    };
    const fence = (r: R, h: number) => {
      for (const z of [r.minZ, r.maxZ]) box(r.minX, r.maxX, z - 0.04, z + 0.04, 0.1, h, "#4a5260");
      for (const x of [r.minX, r.maxX]) box(x - 0.04, x + 0.04, r.minZ, r.maxZ, 0.1, h, "#4a5260");
    };

    // Football: lines, centre circle as a ring of dashes, boxes, goals with nets, players, ball fence.
    {
      const P = S.pitch, cx = (P.minX + P.maxX) / 2, cz = (P.minZ + P.maxZ) / 2, i0 = 1.2;
      line(P.minX + i0, P.maxX - i0, P.minZ + i0, P.minZ + i0 + 0.15); line(P.minX + i0, P.maxX - i0, P.maxZ - i0 - 0.15, P.maxZ - i0);
      line(P.minX + i0, P.minX + i0 + 0.15, P.minZ + i0, P.maxZ - i0); line(P.maxX - i0 - 0.15, P.maxX - i0, P.minZ + i0, P.maxZ - i0);
      line(cx - 0.08, cx + 0.08, P.minZ + i0, P.maxZ - i0);
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) line(cx + Math.cos(a) * 4 - 0.25, cx + Math.cos(a) * 4 + 0.25, cz + Math.sin(a) * 4 - 0.25, cz + Math.sin(a) * 4 + 0.25);
      for (const [x0, s] of [[P.minX + i0, 1], [P.maxX - i0, -1]] as const) {
        const x1 = x0 + s * 8;
        line(Math.min(x0, x1), Math.max(x0, x1), cz - 8, cz - 7.85); line(Math.min(x0, x1), Math.max(x0, x1), cz + 7.85, cz + 8);
        line(x1 - 0.08, x1 + 0.08, cz - 8, cz + 8);
        // The goal: white posts and bar, a grey net behind.
        const gx = x0 - s * 0.1;
        for (const dz of [-3.6, 3.6]) box(gx - 0.1, gx + 0.1, cz + dz - 0.1, cz + dz + 0.1, 0.08, 2.4, "#f2efe6");
        box(gx - 0.1, gx + 0.1, cz - 3.6, cz + 3.6, 2.3, 2.45, "#f2efe6");
        box(gx - s * 1.4 - 0.03, gx - s * 1.4 + 0.03, cz - 3.6, cz + 3.6, 0.08, 2.2, "#c9ccd4");
      }
      fence({ minX: P.minX - 0.6, maxX: P.maxX + 0.6, minZ: P.minZ - 0.6, maxZ: P.maxZ + 0.6 }, 3.2);
      const kit1 = "#d0243a", kit2 = "#2f6b9a";
      for (const [x, z, c] of [[cx - 12, cz - 5, kit1], [cx - 6, cz + 6, kit1], [cx - 3, cz - 1, kit1], [cx - 20, cz + 2, kit1], [cx + 5, cz + 3, kit2], [cx + 10, cz - 6, kit2], [cx + 2, cz - 7, kit2], [cx + 18, cz + 1, kit2], [P.minX + 2.4, cz, "#f2c94c"], [P.maxX - 2.4, cz + 0.6, "#3fd68a"]] as const) person(x, z, c);
      k.push({ geometry: G.sphere, color: "#f2efe6", position: [cx - 1.6, 0.3, cz - 0.4], scale: [0.4, 0.4, 0.4] });
      for (const x of [P.minX - 0.6, P.maxX + 0.6]) for (const z of [P.minZ - 0.6, P.maxZ + 0.6]) lamp(x, z, 9);
    }

    // Tennis: two courts, white lines, a net across the middle, a player at each end, the fence.
    S.courts.forEach((C, i) => {
      const cx = (C.minX + C.maxX) / 2, cz = (C.minZ + C.maxZ) / 2;
      const surf = i === 0 ? "#c0603a" : "#2f6b9a";
      box(C.minX - 2, C.maxX + 2, C.minZ - 1.5, C.maxZ + 1.5, 0.08, 0.1, surf === "#c0603a" ? "#b0563a" : "#3a7aa8");
      line(C.minX, C.maxX, C.minZ, C.minZ + 0.12); line(C.minX, C.maxX, C.maxZ - 0.12, C.maxZ);
      line(C.minX, C.minX + 0.12, C.minZ, C.maxZ); line(C.maxX - 0.12, C.maxX, C.minZ, C.maxZ);
      line(C.minX + 1.4, C.minX + 1.52, C.minZ, C.maxZ); line(C.maxX - 1.52, C.maxX - 1.4, C.minZ, C.maxZ);
      for (const dz of [-6.4, 6.4]) line(C.minX + 1.4, C.maxX - 1.4, cz + dz - 0.06, cz + dz + 0.06);
      line(cx - 0.06, cx + 0.06, cz - 6.4, cz + 6.4);
      box(C.minX - 0.5, C.maxX + 0.5, cz - 0.03, cz + 0.03, 0.1, 1.0, "#e8e6df");
      for (const x of [C.minX - 0.5, C.maxX + 0.5]) box(x - 0.06, x + 0.06, cz - 0.06, cz + 0.06, 0.1, 1.1, "#3a3e48");
      person(cx - 2, C.minZ + 1.5, ["#f2efe6", "#f2c94c"][i]!); person(cx + 1.5, C.maxZ - 1.8, ["#2f8f4e", "#f2efe6"][i]!);
      k.push({ geometry: G.sphere, color: "#d8f03a", position: [cx + 0.6, 1.4, cz - 5], scale: [0.18, 0.18, 0.18] });
      fence({ minX: C.minX - 2, maxX: C.maxX + 2, minZ: C.minZ - 1.5, maxZ: C.maxZ + 1.5 }, 3);
      lamp(C.minX - 2, C.minZ - 1.5, 8); lamp(C.maxX + 2, C.maxZ + 1.5, 8);
    });

    // Calisthenics: pull-up bars of three heights, parallel bars, monkey bars, rings, a bench.
    {
      const Gm = S.gym, steel = "#3a3e48", bar = "#c9ccd4";
      const post = (x: number, z: number, h: number) => box(x - 0.1, x + 0.1, z - 0.1, z + 0.1, 0.08, h, steel);
      // Pull-up bars.
      [2.2, 2.6, 3].forEach((h, i) => {
        const x = Gm.minX + 3 + i * 3.2, z = Gm.minZ + 4;
        post(x, z, h); post(x + 2.4, z, h); box(x, x + 2.4, z - 0.05, z + 0.05, h - 0.1, h, bar);
      });
      person(Gm.minX + 7.4, Gm.minZ + 4, "#2b2c33", 1.1, true);
      // Monkey bars: two rails on four posts, rungs between.
      {
        const x0 = Gm.minX + 3, x1 = Gm.minX + 15, z = Gm.minZ + 12;
        for (const x of [x0, x1]) for (const dz of [-0.8, 0.8]) post(x, z + dz, 2.6);
        for (const dz of [-0.8, 0.8]) box(x0, x1, z + dz - 0.05, z + dz + 0.05, 2.5, 2.6, bar);
        for (let x = x0 + 0.6; x < x1; x += 0.9) box(x - 0.04, x + 0.04, z - 0.8, z + 0.8, 2.52, 2.6, bar);
        person(Gm.minX + 9, z, "#d0243a", 0.9, true);
      }
      // Parallel bars (dip station).
      for (let j = 0; j < 2; j++) {
        const x = Gm.minX + 20 + j * 6, z = Gm.minZ + 5;
        for (const dz of [-0.35, 0.35]) { post(x, z + dz, 1.3); post(x + 3, z + dz, 1.3); box(x, x + 3, z + dz - 0.04, z + dz + 0.04, 1.22, 1.3, bar); }
      }
      person(Gm.minX + 21.5, Gm.minZ + 5, "#2f6b9a", 0.5);
      // Rings hanging from a frame.
      {
        const x0 = Gm.minX + 20, x1 = Gm.minX + 30, z = Gm.minZ + 13;
        post(x0, z, 3.2); post(x1, z, 3.2); box(x0, x1, z - 0.06, z + 0.06, 3.1, 3.2, steel);
        for (const x of [x0 + 2.5, x0 + 3.3, x1 - 3.3, x1 - 2.5]) {
          box(x - 0.02, x + 0.02, z - 0.02, z + 0.02, 1.9, 3.1, "#e8e6df");
          k.push({ geometry: G.cyl, color: "#d0a230", position: [x, 1.8, z], rotation: [Math.PI / 2, 0, 0], scale: [0.25, 0.05, 0.25] });
        }
      }
      // Swedish wall ladder, bench, people resting.
      for (let y = 0.4; y < 2.8; y += 0.4) box(Gm.maxX - 4, Gm.maxX - 1, Gm.maxZ - 3.05, Gm.maxZ - 2.95, y, y + 0.06, bar);
      for (const x of [Gm.maxX - 4, Gm.maxX - 1]) post(x, Gm.maxZ - 3, 2.9);
      box(Gm.minX + 4, Gm.minX + 8, Gm.maxZ - 2.4, Gm.maxZ - 1.8, 0.08, 0.55, "#8a6a4a");
      person(Gm.minX + 5, Gm.maxZ - 2.1, "#f2c94c"); person(Gm.minX + 13, Gm.maxZ - 4, "#2f8f4e");
      lamp(Gm.minX, Gm.minZ); lamp(Gm.maxX, Gm.maxZ);
    }

    // Trees and benches round the edge.
    for (let x = S.area.minX + 2; x < S.area.maxX; x += 9) { tree(x, S.area.maxZ - 0.8, 0.85); }
    for (const x of [396, 432]) for (let z = S.area.minZ + 3; z < S.area.maxZ - 2; z += 7) tree(x, z, 0.8);
    return { props: kit(k), glow: kit(glow) };
  }, [S]);

  return (
    <group>
      <mesh geometry={ground.area} material={m.ground} receiveShadow />
      <mesh geometry={ground.pitch} material={m.turf} receiveShadow />
      <mesh geometry={ground.courts[0]} material={m.clay} receiveShadow />
      <mesh geometry={ground.courts[1]} material={m.hard} receiveShadow />
      <mesh geometry={ground.gym} material={m.rubber} receiveShadow />
      <Inked geometry={geo.props} material={kitToon} />
      <mesh geometry={geo.glow}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
    </group>
  );
}
