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
 * Campus and the side street to Flughafenstrasse.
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
    avenue: raised(rect({ minX: S.avenue.x - S.avenue.halfWidth, maxX: S.avenue.x + S.avenue.halfWidth, minZ: A.minZ, maxZ: -388 }), 0.03),
    street: raised(rect({ minX: A.minX, maxX: S.avenue.x - S.avenue.halfWidth, minZ: S.street.z - S.street.halfWidth, maxZ: S.street.z + S.street.halfWidth }), 0.035),
    park: raised(rect(P), 0.05),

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

    void CASINO;
    return { props: kit(k), glow: kit(glow) };
  }, [A, P, S]);

  return (
    <group>
      <mesh geometry={ground.walk} material={m.walk} receiveShadow />
      <mesh geometry={ground.avenue} material={m.road} receiveShadow />
      <mesh geometry={ground.street} material={m.roadX} receiveShadow />
      <Inked geometry={geo.props} material={kitToon} />
      <mesh geometry={geo.glow}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
    </group>
  );
}
