import { useMemo } from "react";
import * as THREE from "three";
import { COLLIDERS, FHMM, MAP, MARKTPLATZ, PARK, PROMENADE, RHINE, ROCHE } from "../layout.js";
import { basel, riverDistance, type Street } from "../streets.js";
import { kitToon } from "../toon.js";

/** Places a street must not be drawn over: buildings, squares, the park, the campus, FHMM's plaza. */
const KEEP: readonly { minX: number; maxX: number; minZ: number; maxZ: number }[] = [
  ...COLLIDERS.filter((b) => b.maxX - b.minX > 2),
  MARKTPLATZ, PARK, ROCHE.area,
  { minX: FHMM.plaza.minX, maxX: FHMM.plaza.maxX, minZ: FHMM.plaza.minZ, maxZ: FHMM.low.maxZ }
];
const blocked = (x: number, z: number) =>
  x < MAP.minX + 1 || x > MAP.maxX - 1 || z < MAP.minZ + 1 || z > MAP.maxZ - 1 ||
  riverDistance(x, z) < RHINE.width / 2 + PROMENADE - 0.5 ||
  KEEP.some((b) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ);

const COLORS = {
  road: new THREE.Color("#4a4f63").convertSRGBToLinear(),
  lane: new THREE.Color("#7b7480").convertSRGBToLinear(),
  walk: new THREE.Color("#a3a5b2").convertSRGBToLinear(),
  line: new THREE.Color("#d9d6cc").convertSRGBToLinear()
};

/**
 * Basel's street network drawn on the ground: asphalt for the rings, the Vorstädte and the quarter
 * streets, with pale pavements either side and a dashed centre line; cobbled grey for the old
 * town's lanes. Cut in short pieces so it can stop short of buildings, squares and the river.
 */
export function Streets() {
  const geometry = useMemo(() => {
    const pos: number[] = [], col: number[] = [];
    const quad = (cx: number, cz: number, ux: number, uz: number, len: number, half: number, y: number, color: THREE.Color) => {
      const nx = -uz, nz = ux, hl = len / 2;
      const p = [
        [cx - ux * hl + nx * half, cz - uz * hl + nz * half],
        [cx + ux * hl + nx * half, cz + uz * hl + nz * half],
        [cx + ux * hl - nx * half, cz + uz * hl - nz * half],
        [cx - ux * hl - nx * half, cz - uz * hl - nz * half]
      ];
      // Two triangles facing up.
      for (const i of [0, 1, 2, 0, 2, 3]) {
        pos.push(p[i]![0]!, y, p[i]![1]!);
        col.push(color.r, color.g, color.b);
      }
    };
    const draw = (st: Street) => {
      const lane = st.kind === "lane";
      for (let i = 0; i < st.points.length - 1; i++) {
        const [ax, az] = st.points[i]!, [bx, bz] = st.points[i + 1]!;
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 0.5) continue;
        const ux = (bx - ax) / len, uz = (bz - az) / len, n = Math.ceil(len / 3), step = len / n;
        for (let k = 0; k < n; k++) {
          const cx = ax + ux * step * (k + 0.5), cz = az + uz * step * (k + 0.5);
          if (blocked(cx, cz)) continue;
          if (!lane) quad(cx, cz, ux, uz, step + 1.2, st.half + 1.3, 0.03, COLORS.walk);
          quad(cx, cz, ux, uz, step + 0.8, st.half, 0.045, lane ? COLORS.lane : COLORS.road);
          if (!lane && k % 2 === 0) quad(cx, cz, ux, uz, step * 0.5, 0.12, 0.055, COLORS.line);
        }
      }
    };
    for (const st of basel()) draw(st);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  return <mesh geometry={geometry} material={kitToon} receiveShadow />;
}
