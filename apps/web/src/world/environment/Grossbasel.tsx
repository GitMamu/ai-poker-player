import { useMemo } from "react";
import {
  GLOBUS, KOLLEGIENHAUS, KREUZGANG, MARKTPLATZ, MUENSTER, MUENSTER_ROW, MUENSTERPLATZ, PETERSKIRCHE, PETERSPLATZ, PFALZ, RATHAUS, SPALENTOR
} from "../layout.js";
import { G, kit, type Part } from "../kit.js";
import { grass } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { Inked } from "./common.js";
import { plate } from "./Ground.js";
import { rowHouses } from "./Klybeck.js";

type R = { minX: number; maxX: number; minZ: number; maxZ: number };
const rect = (r: R): [number, number][] => [[r.minX, r.minZ], [r.maxX, r.minZ], [r.maxX, r.maxZ], [r.minX, r.maxZ]];
const raised = (pts: [number, number][], top: number) => { const g = plate(pts, top); g.translate(0, top, 0); return g; };
const WINDOW = "#ffd58f";

/**
 * Grossbasel's centre round the landmarks: Globus and the market stalls on the Marktplatz, the
 * Münsterplatz with its chestnut trees, the Pisoni fountain and the patrician houses, the Pfalz
 * terrace over the Rhine, the Münster's cloister; in the west of the old town the Petersplatz
 * with the Peterskirche and the university, and the Spalentor.
 */
export function Grossbasel() {
  const m = useMemo(() => ({
    gravel: toon({ color: "#cdbd9c" }),
    lawn: toon({ map: grass([1 / 4, 1 / 4]) })
  }), []);
  const ground = useMemo(() => ({
    gravel: raised(rect({ minX: MUENSTERPLATZ.minX, maxX: MUENSTERPLATZ.maxX, minZ: MUENSTERPLATZ.minZ + 6, maxZ: MUENSTERPLATZ.maxZ - 1 }), 0.26),
    peters: raised(rect(PETERSPLATZ), 0.06),
    cloister: raised(rect({ minX: KREUZGANG.minX + 3, maxX: KREUZGANG.maxX - 3, minZ: KREUZGANG.minZ + 2.5, maxZ: KREUZGANG.maxZ - 2.5 }), 0.3)
  }), []);

  const geo = useMemo(() => {
    const k: Part[] = [], glow: Part[] = [];
    const box = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: string, to = k) =>
      to.push({ geometry: G.box, color, position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], scale: [x1 - x0, y1 - y0, z1 - z0] });
    const tree = (x: number, z: number, s = 1, color = "#3f7a4a") => {
      k.push({ geometry: G.cyl, color: "#6b4f38", position: [x, 1.2 * s, z], scale: [0.22 * s, 2.4 * s, 0.22 * s] });
      k.push({ geometry: G.sphere, color, position: [x, 3.4 * s, z], scale: [3 * s, 2.6 * s, 3 * s] });
    };
    const lamp = (x: number, z: number) => {
      k.push({ geometry: G.cyl, color: "#2b2c33", position: [x, 2, z], scale: [0.1, 4, 0.1] });
      glow.push({ geometry: G.box, color: "#fff2c8", position: [x, 4.1, z], scale: [0.5, 0.6, 0.5] });
    };

    // Globus: the department store on the Marktplatz's west side, a stone front with tall shop
    // windows, its name in lights, a flat roof.
    {
      const g = GLOBUS, f = g.maxX + 0.05;
      box(g.minX, g.maxX, g.minZ, g.maxZ, 0, g.height, "#d9c79a");
      box(g.minX - 0.1, g.maxX + 0.1, g.minZ - 0.1, g.maxZ + 0.1, g.height - 1, g.height, "#b9a57a");
      for (let z = g.minZ + 1.5; z < g.maxZ - 1.5; z += 4) {
        box(f, f + 0.05, z, z + 3, 0.4, 4.2, WINDOW, glow);
        for (let y = 6; y < g.height - 2; y += 3.2) box(f, f + 0.05, z + 0.5, z + 2.5, y, y + 1.8, (Math.floor(z + y) % 3) ? WINDOW : "#2a3c60");
      }
      // Its corner on the street: shop windows below, rows of windows above.
      for (let x = g.minX + 1; x < g.maxX - 2; x += 3.6) {
        box(x, x + 2.6, g.maxZ + 0.02, g.maxZ + 0.07, 0.4, 4.2, WINDOW, glow);
        for (let y = 6; y < g.height - 2; y += 3.2) box(x + 0.4, x + 2.2, g.maxZ + 0.02, g.maxZ + 0.07, y, y + 1.8, (Math.floor(x + y) % 3) ? WINDOW : "#2a3c60");
      }
      for (let z = g.minZ + 2; z < g.maxZ - 2; z += 3.6) for (let y = 6; y < g.height - 2; y += 3.2) box(g.minX - 0.07, g.minX - 0.02, z, z + 1.8, y, y + 1.8, (Math.floor(z + y) % 4) ? WINDOW : "#2a3c60");
      box(f + 0.06, f + 0.12, (g.minZ + g.maxZ) / 2 - 6, (g.minZ + g.maxZ) / 2 + 6, g.height - 3, g.height - 1.4, "#ffe2a0", glow);
      box(g.minX + 1, g.maxX - 1, g.minZ + 1, g.maxZ - 1, g.height, g.height + 0.4, "#8a8470");
    }

    // The market: stalls in rows under orange and white awnings, crates of fruit and vegetables.
    {
      const M = MARKTPLATZ, colors = ["#f28c1a", "#f4ecdc", "#d0243a", "#f2c94c"], fruit = ["#d0243a", "#f28c1a", "#3f7a4a", "#f2c94c", "#7a4a8a"];
      let i = 0;
      for (let x = M.minX + 5; x < M.maxX - 6; x += 7) for (let z = M.minZ + 6; z < M.maxZ - 9; z += 6) {
        const c = colors[i % colors.length]!;
        box(x, x + 4, z, z + 2.4, 0.2, 1.1, "#8a6a4f");
        for (let j = 0; j < 3; j++) box(x + 0.3 + j * 1.25, x + 1.3 + j * 1.25, z + 0.3, z + 2.1, 1.1, 1.45, fruit[(i + j) % fruit.length]!);
        for (const [px, pz] of [[x + 0.1, z + 0.1], [x + 3.9, z + 0.1], [x + 0.1, z + 2.3], [x + 3.9, z + 2.3]] as const) box(px - 0.05, px + 0.05, pz - 0.05, pz + 0.05, 0.2, 2.6, "#2b2c33");
        k.push({ geometry: G.box, color: c, position: [x + 2, 2.75, z + 1.2], rotation: [0.18, 0, 0], scale: [4.4, 0.12, 3] });
        i++;
      }
      // Lamps along the square's edges, benches by the Rathaus.
      for (let z = M.minZ + 4; z < M.maxZ - 2; z += 9) { lamp(M.minX + 1.2, z); lamp(M.maxX - 1.5, z); }
      for (let z = M.minZ + 8; z < M.maxZ - 4; z += 8) box(RATHAUS.minX - 3, RATHAUS.minX - 2.3, z, z + 2, 0.2, 0.65, "#8a6a4f");
    }

    // The Münsterplatz: chestnut trees in rows over the gravel, the Pisoni fountain, lamps; the
    // patrician houses on its north side; the Pfalz terrace behind the Münster with its railing and trees.
    {
      const P = MUENSTERPLATZ;
      for (let x = P.minX + 4; x < P.maxX - 3; x += 6) for (const z of [P.maxZ - 4, P.maxZ - 10]) if (Math.hypot(x - P.fountain.x, z - P.fountain.z) > 4) tree(x, z, 1, "#4f8a4a");
      const f = P.fountain;
      k.push({ geometry: G.cyl, color: "#a8a39a", position: [f.x, 0.6, f.z], scale: [3.2, 1, 3.2] });
      k.push({ geometry: G.cyl, color: "#4a78b0", position: [f.x, 1.12, f.z], scale: [2.8, 0.1, 2.8] });
      k.push({ geometry: G.cyl, color: "#c9b48a", position: [f.x, 2.2, f.z], scale: [0.5, 2.6, 0.5] });
      k.push({ geometry: G.sphere, color: "#c9b48a", position: [f.x, 3.7, f.z], scale: [0.9, 0.7, 0.9] });
      k.push({ geometry: G.cone, color: "#c9b48a", position: [f.x, 4.6, f.z], scale: [0.5, 1.2, 0.5] });
      for (const [x, z] of [[P.minX + 2, P.minZ + 2], [P.maxX - 2, P.minZ + 2], [P.minX + 2, P.maxZ - 2]] as const) lamp(x, z);
      rowHouses(k, MUENSTER_ROW);
      const T = PFALZ;
      for (let x = T.minX + 3; x < T.maxX - 1; x += 7) tree(x, (T.minZ + T.maxZ) / 2, 0.75);
      box(T.minX, T.maxX, T.minZ - 0.1, T.minZ + 0.2, 0.25, 1.4, "#8a7f6e");
    }

    // The Münster's cloister: low arcades round a little green court on its south side.
    {
      const C = KREUZGANG;
      for (const [x0, x1, z0, z1] of [[C.minX, C.maxX, C.minZ, C.minZ + 2.5], [C.minX, C.maxX, C.maxZ - 2.5, C.maxZ], [C.minX, C.minX + 3, C.minZ, C.maxZ], [C.maxX - 3, C.maxX, C.minZ, C.maxZ]] as const) {
        box(x0, x1, z0, z1, 3.4, C.height, "#b5574a");
        k.push({ geometry: G.box, color: "#7e3a30", position: [(x0 + x1) / 2, C.height + 0.6, (z0 + z1) / 2], scale: [x1 - x0 + 0.3, 1.2, z1 - z0 + 0.3] });
      }
      for (let x = C.minX + 1; x <= C.maxX - 1; x += 2.2) for (const z of [C.minZ + 0.4, C.maxZ - 0.4]) box(x - 0.25, x + 0.25, z - 0.25, z + 0.25, 0, 3.4, "#b5574a");
      tree((C.minX + C.maxX) / 2, (C.minZ + C.maxZ) / 2, 0.7);
      void MUENSTER;
    }

    // Petersplatz: a square of big old trees in rows, paths, benches and lamps.
    {
      const P = PETERSPLATZ;
      for (let x = P.minX + 3; x < P.maxX - 1; x += 6.5) for (let z = P.minZ + 3; z < P.maxZ - 1; z += 6.5) tree(x, z, 1.05, "#3a6e44");
      for (let x = P.minX + 6; x < P.maxX - 3; x += 13) lamp(x, (P.minZ + P.maxZ) / 2);
    }

    // The Kollegienhaus: the university's long stone building with its colonnade on the square.
    {
      const U = KOLLEGIENHAUS;
      box(U.minX, U.maxX, U.minZ, U.maxZ, 0, U.height, "#d8cfbd");
      box(U.minX - 0.1, U.maxX + 0.1, U.minZ - 0.1, U.maxZ + 0.1, U.height, U.height + 0.6, "#a59c8a");
      for (let z = U.minZ + 1; z < U.maxZ - 1; z += 2) box(U.maxX + 1.6, U.maxX + 2.2, z, z + 0.6, 0, 4.4, "#d8cfbd");
      box(U.maxX, U.maxX + 2.4, U.minZ, U.maxZ, 4.4, 4.9, "#a59c8a");
      for (let y = 2; y < U.height - 1.5; y += 3.2) {
        for (let z = U.minZ + 1; z < U.maxZ - 1.5; z += 2.2) box(U.minX - 0.07, U.minX - 0.03, z, z + 1.2, y, y + 1.8, (Math.floor(z * 3 + y) % 4) ? WINDOW : "#2a3c60");
        for (let x = U.minX + 1; x < U.maxX - 1; x += 2.2) box(x, x + 1.2, U.maxZ + 0.03, U.maxZ + 0.07, y, y + 1.8, WINDOW);
      }
      for (let y = 6; y < U.height - 1.5; y += 3.2) for (let z = U.minZ + 1; z < U.maxZ - 1.5; z += 2.2) box(U.maxX + 0.03, U.maxX + 0.07, z, z + 1.2, y, y + 1.8, (Math.floor(z * 3 + y) % 4) ? WINDOW : "#2a3c60");
    }

    // The Peterskirche: a Gothic church with a steep roof and a tower with a pointed spire.
    {
      const c = PETERSKIRCHE, cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2;
      box(c.minX, c.maxX, c.minZ + 3, c.maxZ, 0, c.height, "#c9b48a");
      k.push({ geometry: G.box, color: "#7e3a30", position: [cx, c.height + 2.5, cz + 1.5], rotation: [0, 0, Math.PI / 4], scale: [(c.maxX - c.minX) / 1.4, (c.maxX - c.minX) / 1.4, c.maxZ - c.minZ - 3] });
      box(cx - 2.2, cx + 2.2, c.minZ, c.minZ + 4.4, 0, c.height + 9, "#c9b48a");
      k.push({ geometry: G.cone, color: "#3f5f5a", position: [cx, c.height + 13, c.minZ + 2.2], scale: [3.4, 8, 3.4] });
      for (let z = c.minZ + 6; z < c.maxZ - 1; z += 3) for (const x of [c.minX - 0.05, c.maxX + 0.05]) box(x - 0.02, x + 0.02, z, z + 1, 3, 8.5, WINDOW, glow);
    }

    // The Spalentor: the gate tower over Spalenvorstadt, a steep roof of glazed green and yellow
    // tiles, and two round crenellated towers on its outer, western side.
    {
      const S = SPALENTOR, cx = (S.minX + S.maxX) / 2, cz = (S.minZ + S.maxZ) / 2;
      box(S.minX + 1.5, S.maxX, S.minZ, cz - 2, 0, S.height - 6, "#c4a982");
      box(S.minX + 1.5, S.maxX, cz + 2, S.maxZ, 0, S.height - 6, "#c4a982");
      box(S.minX + 1.5, S.maxX, cz - 2, cz + 2, 5.5, S.height - 6, "#c4a982");
      box(S.minX + 1.45, S.maxX + 0.05, cz - 1.9, cz + 1.9, 0, 5.5, "#2a1d24");
      k.push({ geometry: G.cone, color: "#3f7a4a", position: [(S.minX + 1.5 + S.maxX) / 2, S.height - 2, cz], rotation: [0, Math.PI / 4, 0], scale: [8.2, 8, 8.2] });
      for (let y = S.height - 5; y > S.height - 9; y -= 1.4) box(S.minX + 1.4, S.maxX + 0.1, cz - 4, cz + 4, y, y + 0.3, "#f2c94c");
      for (const z of [S.minZ + 1, S.maxZ - 1]) {
        k.push({ geometry: G.cyl, color: "#b89c74", position: [S.minX + 1, 6.5, z], scale: [3.2, 13, 3.2] });
        for (let a = 0; a < 6; a++) k.push({ geometry: G.box, color: "#b89c74", position: [S.minX + 1 + Math.cos(a) * 1.4, 13.5, z + Math.sin(a) * 1.4], scale: [0.6, 1, 0.6] });
      }
      glow.push({ geometry: G.box, color: "#ffcf7a", position: [S.maxX + 0.08, 12, cz], scale: [0.05, 1.6, 1.6] });
    }
    return { props: kit(k), glow: kit(glow) };
  }, []);

  return (
    <group>
      <mesh geometry={ground.gravel} material={m.gravel} receiveShadow />
      <mesh geometry={ground.peters} material={m.lawn} receiveShadow />
      <mesh geometry={ground.cloister} material={m.lawn} receiveShadow />
      <Inked geometry={geo.props} material={kitToon} />
      <mesh geometry={geo.glow}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
    </group>
  );
}
