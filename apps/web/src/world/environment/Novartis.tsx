import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { NOVARTIS } from "../layout.js";
import { G, kit, type Part } from "../kit.js";
import { grass, paving } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { Inked } from "./common.js";
import { plate } from "./Ground.js";

type R = { minX: number; maxX: number; minZ: number; maxZ: number };
const rect = (r: R): [number, number][] => [[r.minX, r.minZ], [r.maxX, r.minZ], [r.maxX, r.maxZ], [r.minX, r.maxZ]];
const raised = (pts: [number, number][], top: number) => { const g = plate(pts, top); g.translate(0, top, 0); return g; };
const WINDOW = "#ffd58f";

/**
 * The Novartis Campus: Fabrikstrasse with its trees, the Main Gate, and each building in its
 * architect's manner, the park along the Rhine, and the Pavillon whose LED skin slowly shifts colour.
 */
export function Novartis() {
  const m = useMemo(() => ({
    paving: toon({ map: paving([1 / 3, 1 / 3], "#d4ccbe") }),
    lawn: toon({ map: grass([1 / 4, 1 / 4]) })
  }), []);
  const led = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => { if (led.current) led.current.color.setHSL((clock.elapsedTime * 0.03) % 1, 0.7, 0.6); });

  const geo = useMemo(() => {
    const k: Part[] = [], glow: Part[] = [];
    const box = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: string, to = k) =>
      to.push({ geometry: G.box, color, position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], scale: [x1 - x0, y1 - y0, z1 - z0] });
    const tree = (x: number, z: number, s = 1, color = "#3f7a4a") => {
      k.push({ geometry: G.cyl, color: "#6b4f38", position: [x, 1.2 * s, z], scale: [0.22 * s, 2.4 * s, 0.22 * s] });
      k.push({ geometry: G.sphere, color, position: [x, 3.3 * s, z], scale: [2.6 * s, 2.6 * s, 2.6 * s] });
    };
    const N = NOVARTIS, sx = N.spine.x;
    /** Floor bands of lit windows round a block. */
    const floors = (r: R & { height: number }, step: number, glass: string, lit = 3) => {
      for (let y = 1; y < r.height - 1; y += step) {
        box(r.minX - 0.05, r.maxX + 0.05, r.minZ - 0.05, r.maxZ + 0.05, y, y + step * 0.6, glass);
        for (let x = r.minX + 1; x < r.maxX - 1; x += 2.4) for (const z of [r.minZ - 0.07, r.maxZ + 0.07]) if (Math.floor(x * 5 + y * 3) % lit === 0) box(x, x + 1.6, z - 0.01, z + 0.01, y + 0.2, y + step * 0.55, WINDOW);
        for (let z = r.minZ + 1; z < r.maxZ - 1; z += 2.4) for (const x of [r.minX - 0.07, r.maxX + 0.07]) if (Math.floor(z * 5 + y * 3) % lit === 0) box(x - 0.01, x + 0.01, z, z + 1.6, y + 0.2, y + step * 0.55, WINDOW);
      }
    };

    // Fabrikstrasse: two rows of trees down its length, lamps between them; the Main Gate.
    for (let z = N.area.minZ + 8; z < N.gate.z - 4; z += 9) for (const d of [-N.spine.halfWidth + 1.5, N.spine.halfWidth - 1.5]) tree(sx + d, z, 0.9);
    for (let z = N.area.minZ + 12; z < N.gate.z - 4; z += 18) for (const d of [-3, 3]) {
      k.push({ geometry: G.cyl, color: "#2b2c33", position: [sx + d, 2.2, z], scale: [0.12, 4.4, 0.12] });
      glow.push({ geometry: G.sphere, color: "#fff2c8", position: [sx + d, 4.5, z], scale: [0.45, 0.45, 0.45] });
    }
    box(sx - 16, sx - 9, N.gate.z - 6, N.gate.z, 0, 4, "#e8e8e4");
    box(sx - 16.5, sx + 9, N.gate.z - 6.5, N.gate.z + 0.5, 4, 4.5, "#3a3e48");
    box(sx - 8, sx + 8, N.gate.z - 1, N.gate.z - 0.7, 0.6, 1.2, "#c9ccd4");
    glow.push({ geometry: G.box, color: "#7fd1ff", position: [sx - 12.5, 3.2, N.gate.z + 0.05], scale: [5, 0.5, 0.05] });

    // SANAA: very thin and transparent, glass layered on glass, slim white floor slabs.
    {
      const S = N.sanaa;
      box(S.minX, S.maxX, S.minZ, S.maxZ, 0, S.height, "#cfe6f2");
      for (let y = 0; y <= S.height; y += 4) box(S.minX - 0.3, S.maxX + 0.3, S.minZ - 0.3, S.maxZ + 0.3, y, y + 0.25, "#f5f5f2");
      for (let y = 1; y < S.height; y += 4) box(S.minX + 1, S.maxX - 1, S.minZ - 0.06, S.maxZ + 0.06, y, y + 2.6, WINDOW);
    }
    // Forum 3: glass panels in many colours over its faces, some lit from inside.
    {
      const F = N.forum3, C = ["#d0243a", "#f28c1a", "#f2c94c", "#2f8f4e", "#2f6b9a", "#7a4a8a", "#e86da0", "#3fb0a8"];
      box(F.minX + 0.4, F.maxX - 0.4, F.minZ + 0.4, F.maxZ - 0.4, 0, F.height, "#2a3c60");
      let n = 0;
      for (let y = 0.5; y < F.height - 1; y += 2.2) {
        for (let x = F.minX; x < F.maxX - 1; x += 2) for (const z of [F.minZ, F.maxZ]) box(x + 0.1, x + 1.9, z - 0.15, z + 0.15, y, y + 1.9, C[(n++ * 7) % C.length]!, (n % 5) ? k : glow);
        for (let z = F.minZ + 1; z < F.maxZ - 1; z += 2) for (const x of [F.minX, F.maxX]) box(x - 0.15, x + 0.15, z + 0.1, z + 1.9, y, y + 1.9, C[(n++ * 5) % C.length]!, (n % 5) ? k : glow);
      }
    }
    // Gehry: glass boxes stacked and tilted against each other, none square to the grid.
    {
      const R = N.gehry, cx = (R.minX + R.maxX) / 2, cz = (R.minZ + R.maxZ) / 2;
      const pieces: [number, number, number, number, number, number, number][] = [
        [0, 0, 32, 30, 8, 0.05, 0], [1, 0.5, 28, 24, 7, -0.12, 0.06], [-1, -1, 24, 22, 6, 0.18, -0.05], [2, 1, 18, 16, 5, -0.25, 0.08]
      ];
      let y = 0;
      for (const [dx, dz, w, d, h, rot, tilt] of pieces) {
        k.push({ geometry: G.box, color: "#bcd8ea", position: [cx + dx, y + h / 2, cz + dz], rotation: [tilt, rot, -tilt], scale: [w, h, d] });
        glow.push({ geometry: G.box, color: "#ffe2a8", position: [cx + dx, y + h / 2, cz + dz], rotation: [tilt, rot, -tilt], scale: [w - 1.2, h - 2, d + 0.1] });
        k.push({ geometry: G.box, color: "#e8eef2", position: [cx + dx, y + h, cz + dz], rotation: [tilt, rot, -tilt], scale: [w + 0.4, 0.4, d + 0.4] });
        y += h - 0.6;
      }
    }
    // Moneo: pale stone, deep narrow vertical windows.
    {
      const R = N.moneo;
      box(R.minX, R.maxX, R.minZ, R.maxZ, 0, R.height, "#e6dfcf");
      for (let x = R.minX + 1.2; x < R.maxX - 1; x += 1.8) for (const z of [R.minZ - 0.06, R.maxZ + 0.06]) box(x, x + 0.6, z - 0.01, z + 0.01, 1, R.height - 1.5, (Math.floor(x) % 3) ? "#2a3c60" : WINDOW);
      for (let z = R.minZ + 1.2; z < R.maxZ - 1; z += 1.8) for (const x of [R.minX - 0.06, R.maxX + 0.06]) box(x - 0.01, x + 0.01, z, z + 0.6, 1, R.height - 1.5, (Math.floor(z) % 3) ? "#2a3c60" : WINDOW);
    }
    // Chipperfield: a tall colonnade of slender white piers round a glass body.
    {
      const R = N.chipperfield;
      box(R.minX + 1.4, R.maxX - 1.4, R.minZ + 1.4, R.maxZ - 1.4, 0, R.height, "#2a3c60");
      floors({ ...R, minX: R.minX + 1.4, maxX: R.maxX - 1.4, minZ: R.minZ + 1.4, maxZ: R.maxZ - 1.4 }, 4.4, "#3a5070", 2);
      for (let x = R.minX; x <= R.maxX; x += 2) for (const z of [R.minZ, R.maxZ]) box(x - 0.25, x + 0.25, z - 0.25, z + 0.25, 0, R.height, "#f2efe6");
      for (let z = R.minZ + 2; z < R.maxZ; z += 2) for (const x of [R.minX, R.maxX]) box(x - 0.25, x + 0.25, z - 0.25, z + 0.25, 0, R.height, "#f2efe6");
      box(R.minX - 0.3, R.maxX + 0.3, R.minZ - 0.3, R.maxZ + 0.3, R.height, R.height + 0.8, "#f2efe6");
    }
    // Ando: low smooth concrete with a long slot of glass, a pool before it.
    {
      const R = N.ando;
      box(R.minX, R.maxX, R.minZ, R.maxZ, 0, R.height, "#bdbab4");
      box(R.maxX, R.maxX + 0.06, R.minZ + 2, R.maxZ - 2, 3, 6, WINDOW);
      box(R.maxX + 1, R.maxX + 5, R.minZ + 2, R.maxZ - 2, 0, 0.25, "#5fa3d8");
    }
    // Forum 1: four wings round a courtyard of birches.
    {
      const F = N.forum1, w = F.wing;
      for (const r of [
        { minX: F.minX, maxX: F.maxX, minZ: F.minZ, maxZ: F.minZ + w }, { minX: F.minX, maxX: F.maxX, minZ: F.maxZ - w, maxZ: F.maxZ },
        { minX: F.minX, maxX: F.minX + w, minZ: F.minZ + w, maxZ: F.maxZ - w }, { minX: F.maxX - w, maxX: F.maxX, minZ: F.minZ + w, maxZ: F.maxZ - w }
      ]) { box(r.minX, r.maxX, r.minZ, r.maxZ, 0, F.height, "#d9d4ca"); floors({ ...r, height: F.height }, 3.6, "#4a6080"); }
      for (let x = F.minX + w + 2; x < F.maxX - w - 1; x += 3) for (let z = F.minZ + w + 2; z < F.maxZ - w - 1; z += 3) tree(x + ((z * 7) % 3) * 0.3, z, 0.75, "#9cc06a");
    }
    // The 503 high-rise: banded glass, a crown.
    {
      const T = N.tower;
      box(T.minX, T.maxX, T.minZ, T.maxZ, 0, T.height, "#7a9cc0");
      floors(T, 3.8, "#3a5070", 2);
      box(T.minX + 2, T.maxX - 2, T.minZ + 2, T.maxZ - 2, T.height, T.height + 3, "#4a4f5c");
    }
    for (const L of N.labs) { box(L.minX, L.maxX, L.minZ, L.maxZ, 0, L.height, "#e2e4e6"); floors(L, 4, "#8fb0cc", 3); }

    // The Pavillon's roof and plinth (its LED ring is drawn apart so it can shift colour).
    {
      const P = N.pavillon;
      k.push({ geometry: G.cyl, color: "#3a3e48", position: [P.x, P.height + 0.3, P.z], scale: [P.r * 2 + 1, 0.6, P.r * 2 + 1] });
      k.push({ geometry: G.cyl, color: "#2b2c33", position: [P.x, 0.2, P.z], scale: [P.r * 2 - 1, 0.4, P.r * 2 - 1] });
    }
    // The river park: trees in loose groups, paths, benches looking at the Rhine.
    {
      const P = N.park;
      for (let z = P.minZ + 6, i = 0; z < P.maxZ - 4; z += 7, i++) {
        tree(P.minX + 5 + ((i * 7) % 9), z, 1.1);
        if (i % 2) box(P.maxX - 3, P.maxX - 2.4, z, z + 2, 0.4, 0.55, "#6b4f38");
      }
    }
    return { props: kit(k), glow: kit(glow) };
  }, []);

  const N = NOVARTIS, P = N.pavillon;
  return (
    <group>
      <mesh geometry={useMemo(() => raised(rect(N.area), 0.12), [])} material={m.paving} receiveShadow />
      <mesh geometry={useMemo(() => raised(rect(N.park), 0.14), [])} material={m.lawn} receiveShadow />
      <mesh geometry={useMemo(() => raised(rect({ minX: N.forum1.minX + N.forum1.wing, maxX: N.forum1.maxX - N.forum1.wing, minZ: N.forum1.minZ + N.forum1.wing, maxZ: N.forum1.maxZ - N.forum1.wing }), 0.14), [])} material={m.lawn} receiveShadow />
      <Inked geometry={geo.props} material={kitToon} />
      <mesh geometry={geo.glow}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
      <mesh position={[P.x, P.height / 2 + 0.4, P.z]}>
        <cylinderGeometry args={[P.r, P.r, P.height - 0.4, 48, 1, true]} />
        <meshBasicMaterial ref={led} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
