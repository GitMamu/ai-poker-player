import { useMemo } from "react";
import * as THREE from "three";
import { altstadt, cafeTables, LANES, lanePath, SQUARES, type OldHouse } from "../altstadt.js";
import { G, kit, type Part } from "../kit.js";
import { paving } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { Inked } from "./common.js";
import { plate } from "./Ground.js";

/** A unit roof prism, ridge along x, base 1 wide (z) and 1 high, standing on y = 0. */
const gable = (() => {
  const shape = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  g.translate(0, 0, -0.5);
  g.rotateY(Math.PI / 2);
  return g;
})();

const LIT = "#ffcf7a", DARK = "#2a2f45", SHUTTER = ["#2f6b4f", "#3c5a7a", "#7a3b32", "#4d6b3a"] as const;

/** Every part of one old house, in world space: walls, roof, windows with shutters, a café below. */
function houseParts(h: OldHouse, seed: number): Part[] {
  const out: Part[] = [];
  const rotY = -h.angle, c = Math.cos(h.angle), s = Math.sin(h.angle);
  /** Local (x along the lane, y, z across) to world. */
  const at = (lx: number, y: number, lz: number): [number, number, number] => [h.cx + lx * c - lz * s, y, h.cz + lx * s + lz * c];
  const push = (color: string, lx: number, y: number, lz: number, sx: number, sy: number, sz: number, geometry: THREE.BufferGeometry = G.box) =>
    out.push({ geometry, color, position: at(lx, y, lz), rotation: [0, rotY, 0], scale: [sx, sy, sz] });
  let n = seed * 9301 + 49297;
  const rnd = () => ((n = (n * 16807) % 2147483647) / 2147483647);

  push(h.plaster, 0, h.h / 2, 0, h.w, h.h, h.d);
  // A darker plinth, and a band under the eaves.
  push("#6e625a", 0, 0.45, 0, h.w + 0.06, 0.9, h.d + 0.06);
  push("#f4ecdc", 0, h.h - 0.3, 0, h.w + 0.08, 0.35, h.d + 0.08);
  // The roof: steep, tiles, eaves over the lane.
  const rise = Math.min(h.d * 0.55, 6);
  push(h.tile, 0, h.h, 0, h.w + 0.5, rise, h.d + 0.9, gable);
  if (rnd() < 0.5) push(h.tile, h.w * 0.15, h.h + rise * 0.35, (h.front || 1) * h.d * 0.22, 1.2, 1.2, 1.4);

  // Windows with shutters on the lane side (both long sides for courtyard houses).
  const shutter = SHUTTER[seed % SHUTTER.length]!;
  const faces = h.front ? [h.front] : [1, -1];
  const cols = Math.max(1, Math.floor((h.w - 1) / 2.3));
  for (const f of faces) {
    const z = f * (h.d / 2 + 0.03);
    for (let y = 4.4; y < h.h - 1.4; y += 3) for (let i = 0; i < cols; i++) {
      const x = -h.w / 2 + (h.w / cols) * (i + 0.5);
      push(rnd() < 0.45 ? LIT : DARK, x, y, z, 0.85, 1.35, 0.06);
      push(shutter, x - 0.72, y, z + f * 0.02, 0.45, 1.4, 0.06);
      push(shutter, x + 0.72, y, z + f * 0.02, 0.45, 1.4, 0.06);
      push("#f4ecdc", x, y - 0.78, z + f * 0.05, 1.1, 0.12, 0.16);
    }
    // The ground floor: a door, and for a café a wide lit window, an awning and a sign.
    if (h.cafe && f === h.front) {
      push(LIT, -h.w * 0.12, 1.6, z, h.w * 0.55, 1.9, 0.07);
      const awn = ["#b8242f", "#2f6b4f", "#c98a2b", "#3c5a7a"][seed % 4]!;
      out.push({ geometry: G.box, color: awn, position: at(-h.w * 0.12, 2.95, z + f * 0.75), rotation: [f * 0.35, rotY, 0], scale: [h.w * 0.62, 0.1, 1.5] });
      push("#1d1e24", h.w * 0.3, 3.1, z + f * 0.04, 1.6, 0.5, 0.06);
      push(LIT, h.w * 0.3, 3.1, z + f * 0.08, 1.3, 0.28, 0.04);
    } else push("#5b3a2a", h.w * 0.25, 1.2, z, 1.1, 2.2, 0.08);
    // A wrought-iron lantern beside the door on some houses.
    if (rnd() < 0.35) push("#ffe2a0", h.w * 0.25 + 1, 3, z + f * 0.25, 0.25, 0.4, 0.25);
  }
  return out;
}

/**
 * Basel's Old Town: cobbled lanes winding up from the main street, old houses in pastel plaster
 * with shutters and tiled roofs crowding them, two little squares with café tables under
 * umbrellas, strings of lights, a gothic spire fountain and a green Basilisk fountain.
 */
export function Altstadt() {
  const cobble = useMemo(() => toon({ map: paving([1 / 1.1, 1 / 1.1], "#9b8f80"), side: THREE.DoubleSide }), []);
  const { houses, props, lanes, squares } = useMemo(() => {
    const k: Part[] = [];
    altstadt().forEach((h, i) => k.push(...houseParts(h, i + 1)));

    const p: Part[] = [];
    // Fountains.
    for (const q of SQUARES) {
      if (q.fountain === "spire") {
        // After the Fischmarktbrunnen: an octagonal stone basin, a gothic pillar with pinnacles.
        p.push(
          { geometry: G.cyl, color: "#b9a58c", position: [q.x, 0.5, q.z], scale: [6.2, 1, 6.2] },
          { geometry: G.cyl, color: "#4f86c9", position: [q.x, 0.95, q.z], scale: [5.6, 0.08, 5.6] },
          { geometry: G.cyl, color: "#b9a58c", position: [q.x, 2.2, q.z], scale: [1.1, 3.4, 1.1] },
          { geometry: G.cyl, color: "#c4563f", position: [q.x, 3.9, q.z], scale: [1.8, 0.4, 1.8] },
          { geometry: G.cone, color: "#b9a58c", position: [q.x, 5.9, q.z], scale: [1.2, 3.6, 1.2] },
          { geometry: G.sphere, color: "#e8c35a", position: [q.x, 7.8, q.z], scale: [0.35, 0.35, 0.35] }
        );
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
          p.push({ geometry: G.cone, color: "#b9a58c", position: [q.x + Math.cos(a) * 0.8, 4.9, q.z + Math.sin(a) * 0.8], scale: [0.4, 1.6, 0.4] });
          p.push({ geometry: G.sphere, color: "#e8c35a", position: [q.x + Math.cos(a) * 0.8, 5.75, q.z + Math.sin(a) * 0.8], scale: [0.16, 0.16, 0.16] });
        }
      } else {
        // A Basilisk fountain: a green cast-iron pillar with the basilisk on top, over a stone trough.
        p.push(
          { geometry: G.box, color: "#b9a58c", position: [q.x, 0.4, q.z], scale: [2.6, 0.8, 1.4] },
          { geometry: G.box, color: "#4f86c9", position: [q.x, 0.82, q.z], scale: [2.3, 0.05, 1.1] },
          { geometry: G.cyl, color: "#2f6b4f", position: [q.x, 1.4, q.z - 0.9], scale: [0.5, 2.8, 0.5] },
          { geometry: G.cyl, color: "#2f6b4f", position: [q.x, 2.9, q.z - 0.9], scale: [0.9, 0.3, 0.9] },
          { geometry: G.sphere, color: "#2f6b4f", position: [q.x, 3.3, q.z - 0.9], scale: [0.6, 0.6, 0.8] },
          { geometry: G.cone, color: "#2f6b4f", position: [q.x, 3.85, q.z - 1.05], rotation: [0.4, 0, 0], scale: [0.25, 0.6, 0.25] },
          { geometry: G.box, color: "#2f6b4f", position: [q.x, 1.9, q.z - 0.45], scale: [0.12, 0.12, 0.6] }
        );
      }
      // Lanterns round the square, and a string of lights across it.
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.6, x = q.x + Math.cos(a) * (q.r - 0.6), z = q.z + Math.sin(a) * (q.r - 0.6);
        p.push({ geometry: G.cyl, color: "#2a2b31", position: [x, 1.8, z], scale: [0.12, 3.6, 0.12] }, { geometry: G.box, color: "#ffe2a0", position: [x, 3.8, z], scale: [0.45, 0.6, 0.45] });
        const b = a + Math.PI / 2, x2 = q.x + Math.cos(b) * (q.r - 0.6), z2 = q.z + Math.sin(b) * (q.r - 0.6);
        for (let t = 1; t < 10; t++) {
          const u = t / 10;
          p.push({ geometry: G.box, color: "#ffd27a", position: [x + (x2 - x) * u, 4 - Math.sin(u * Math.PI) * 0.9, z + (z2 - z) * u], scale: [0.14, 0.18, 0.14] });
        }
      }
    }
    // Café tables, chairs and umbrellas.
    cafeTables().forEach(([x, z], i) => {
      const umb = ["#b8242f", "#f1e6cf", "#2f6b4f", "#c98a2b"][i % 4]!;
      p.push(
        { geometry: G.cyl, color: "#3a3b42", position: [x, 0.38, z], scale: [0.08, 0.75, 0.08] },
        { geometry: G.cyl, color: "#e9e4da", position: [x, 0.77, z], scale: [0.9, 0.05, 0.9] },
        { geometry: G.cyl, color: "#3a3b42", position: [x, 1.3, z], scale: [0.06, 2.4, 0.06] },
        { geometry: G.cone, color: umb, position: [x, 2.5, z], scale: [2.4, 0.6, 2.4] }
      );
      for (const a of [0, Math.PI]) p.push({ geometry: G.box, color: "#7a4a32", position: [x + Math.cos(a + i) * 0.75, 0.45, z + Math.sin(a + i) * 0.75], scale: [0.45, 0.9, 0.45] });
    });

    // Cobbled lanes and squares, a little above the ground.
    const lanes = LANES.map((lane) => {
      const path = lanePath(lane), pos: number[] = [], uv: number[] = [];
      let run = 0;
      for (let i = 0; i < path.length - 1; i++) {
        const [ax, az] = path[i]!, [bx, bz] = path[i + 1]!, len = Math.hypot(bx - ax, bz - az);
        const nx = -(bz - az) / len, nz = (bx - ax) / len, w = lane.half + 0.3;
        const q = [[ax + nx * w, az + nz * w, w, run], [bx + nx * w, bz + nz * w, w, run + len], [bx - nx * w, bz - nz * w, -w, run + len], [ax - nx * w, az - nz * w, -w, run]];
        for (const k2 of [0, 2, 1, 0, 3, 2]) { pos.push(q[k2]![0]!, 0.06, q[k2]![1]!); uv.push(q[k2]![2]!, q[k2]![3]!); }
        run += len;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      return g;
    });
    const squares = SQUARES.map((q) => {
      const pts: [number, number][] = Array.from({ length: 40 }, (_, i) => [q.x + Math.cos((i / 40) * Math.PI * 2) * q.r, q.z + Math.sin((i / 40) * Math.PI * 2) * q.r]);
      const g = plate(pts, 0.07);
      g.translate(0, 0.07, 0);
      return g;
    });
    return { houses: kit(k), props: kit(p), lanes, squares };
  }, []);
  const cobbleSquare = useMemo(() => toon({ map: paving([1 / 1.1, 1 / 1.1], "#a39684") }), []);

  return (
    <group>
      {lanes.map((g, i) => <mesh key={i} geometry={g} material={cobble} receiveShadow />)}
      {squares.map((g, i) => <mesh key={i} geometry={g} material={cobbleSquare} receiveShadow />)}
      <Inked geometry={houses} material={kitToon} />
      <Inked geometry={props} material={kitToon} />
    </group>
  );
}
