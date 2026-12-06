import { useMemo } from "react";
import * as THREE from "three";
import { MUENSTER, RATHAUS, STATION, TOWER } from "../layout.js";
import { G, kit, type Part } from "../kit.js";
import { PALETTE } from "../textures.js";
import { kitToon } from "../toon.js";
import { Inked } from "./common.js";

const WINDOW = "#ffcf7a";
const pyramid = new THREE.ConeGeometry(0.5 * Math.SQRT2, 1, 4);
/** A unit roof prism, its ridge along x: scale it by [length, height, width]. */
const gable = (() => {
  const shape = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  g.translate(0, -0.5, -0.5);
  g.rotateY(Math.PI / 2);
  return g;
})();

/** A row of lit windows along one face: [x0, x1] at z, or along z at x when `alongZ`. */
function windows(parts: Part[], from: number, to: number, at: number, y: number, size: [number, number], step: number, alongZ = false) {
  for (let t = from + step / 2; t < to; t += step) {
    parts.push({ geometry: G.box, color: WINDOW, position: alongZ ? [at, y, t] : [t, y, at], scale: alongZ ? [0.08, size[1], size[0]] : [size[0], size[1], 0.08] });
  }
}

/**
 * Basel's skyline in a few simple pieces: the red sandstone Münster with its two spires above the
 * river, the red Rathaus with its gold tower on the Marktplatz, the station's long hall with its
 * clock tower, and across the river a white stepped tower.
 */
export function Landmarks() {
  const geometry = useMemo(() => {
    const k: Part[] = [];
    const red = "#b5574a", redDark = "#8f3f37";

    // The Münster: a long nave with a steep patterned roof, two west towers with spires, facing the square.
    {
      const m = MUENSTER, cx = (m.minX + m.maxX) / 2, cz = (m.minZ + m.maxZ) / 2, w = m.maxX - m.minX, d = m.maxZ - m.minZ;
      k.push({ geometry: G.box, color: red, position: [cx + 3, m.height / 2, cz], scale: [w - 6, m.height, d] });
      k.push({ geometry: gable, color: "#4f7a5a", position: [cx + 3, m.height + 3.2, cz], scale: [w - 6, 6.4, d + 0.6] });
      for (let i = 0; i < 5; i++) k.push({ geometry: G.box, color: "#d9b04a", position: [cx - 4 + i * 4.4, m.height + 2.4, m.maxZ - 0.9], rotation: [Math.PI / 4.6, 0, Math.PI / 4], scale: [1.3, 1.3, 0.05] });
      for (const tz of [m.minZ + 2.6, m.maxZ - 2.6]) {
        k.push({ geometry: G.box, color: redDark, position: [m.minX + 3, (m.towers - 8) / 2, tz], scale: [6, m.towers - 8, 5.2] });
        k.push({ geometry: pyramid, color: red, position: [m.minX + 3, m.towers - 4, tz], rotation: [0, Math.PI / 4, 0], scale: [5.4, 8, 4.8] });
        k.push({ geometry: G.box, color: "#151a30", position: [m.minX - 0.01, m.height + 4, tz], scale: [0.1, 3, 1.4] });
      }
      k.push({ geometry: G.box, color: "#2a1d24", position: [m.minX - 0.02, 2.5, cz], scale: [0.1, 5, 3] });
      k.push({ geometry: G.cyl, color: WINDOW, position: [m.minX - 0.05, 8.5, cz], rotation: [0, 0, Math.PI / 2], scale: [2.6, 0.1, 2.6] });
      for (let x = m.minX + 9; x < m.maxX - 1; x += 3.6) k.push({ geometry: G.box, color: "#e8a64a", position: [x, 7.5, m.maxZ + 0.02], scale: [1.2, 4.6, 0.08] });
    }

    // The Rathaus: bright red facade, three arches, gold trim and a slim tower with a gold spire.
    {
      const r = RATHAUS, cx = (r.minX + r.maxX) / 2, cz = (r.minZ + r.maxZ) / 2, w = r.maxX - r.minX, d = r.maxZ - r.minZ;
      k.push({ geometry: G.box, color: "#d0392b", position: [cx, r.height / 2, cz], scale: [w, r.height, d] });
      k.push({ geometry: gable, color: PALETTE.tile, position: [cx, r.height + 2, cz], scale: [w + 0.4, 4, d + 0.4] });
      k.push({ geometry: G.box, color: "#e0b04f", position: [cx, r.height - 0.3, r.maxZ + 0.05], scale: [w, 0.5, 0.1] });
      for (let i = -1; i <= 1; i++) k.push({ geometry: G.box, color: "#2a1d24", position: [cx + i * 5, 2.4, r.maxZ + 0.04], scale: [3.4, 4.6, 0.1] });
      windows(k, r.minX, r.maxX, r.maxZ + 0.05, 8, [1.4, 2], 3.4);
      windows(k, r.minX, r.maxX, r.maxZ + 0.05, 12, [1.4, 1.8], 3.4);
      k.push({ geometry: G.box, color: "#c4352a", position: [r.maxX - 2.5, r.height + 6, r.maxZ - 3], scale: [3.4, 12, 3.4] });
      k.push({ geometry: pyramid, color: "#e0b04f", position: [r.maxX - 2.5, r.height + 14.5, r.maxZ - 3], rotation: [0, Math.PI / 4, 0], scale: [3.6, 5, 3.6] });
    }

    // The station (SBB): a long sandstone hall with tall arched windows and a clock tower; a glass shed over the tracks behind.
    {
      const s = STATION, cx = (s.minX + s.maxX) / 2, cz = (s.minZ + s.maxZ) / 2, w = s.maxX - s.minX, d = s.maxZ - s.minZ;
      k.push({ geometry: G.box, color: "#d8c3a0", position: [cx, s.height / 2, cz], scale: [w, s.height, d] });
      k.push({ geometry: G.box, color: "#5a6170", position: [cx, s.height + 0.4, cz], scale: [w + 0.6, 0.8, d + 0.6] });
      for (let x = s.minX + 4; x < s.maxX - 2; x += 5) k.push({ geometry: G.box, color: WINDOW, position: [x, 6.5, s.minZ - 0.05], scale: [2.4, 7, 0.08] });
      k.push({ geometry: G.box, color: "#d8c3a0", position: [s.minX + 6, s.height + 6, s.minZ + 3], scale: [5, 12, 5] });
      k.push({ geometry: G.cyl, color: "#f5f2e8", position: [s.minX + 6, s.height + 9, s.minZ + 0.45], rotation: [Math.PI / 2, 0, 0], scale: [3.2, 0.1, 3.2] });
      k.push({ geometry: G.box, color: "#2b2c33", position: [s.minX + 6, s.height + 9.3, s.minZ + 0.38], scale: [0.18, 1.3, 0.05] });
      k.push({ geometry: G.box, color: "#d8392b", position: [s.maxX - 8, s.height + 1.6, s.minZ + 0.5], scale: [6, 2.4, 0.3] });
      k.push({ geometry: G.box, color: "#f5f2e8", position: [s.maxX - 8, s.height + 1.6, s.minZ + 0.32], scale: [4.6, 0.5, 0.05] });
      k.push({ geometry: G.box, color: "#8fb3c9", position: [cx, 7, s.maxZ + 8], scale: [w + 20, 0.4, 12] });
      for (let x = s.minX - 8; x <= s.maxX + 8; x += 12) for (const z of [s.maxZ + 2.5, s.maxZ + 13.5]) k.push({ geometry: G.box, color: "#4a4f5c", position: [x, 3.5, z], scale: [0.4, 7, 0.4] });
    }

    // A white stepped tower: four setbacks, the Kleinbasel skyline's modern landmark.
    {
      const t = TOWER;
      let y = 0;
      t.steps.forEach((h, i) => {
        const shrink = i * 2.6;
        k.push({ geometry: G.box, color: "#eef0f2", position: [t.x + shrink / 2, y + h / 2, t.z], scale: [t.w - shrink, h, t.d - i * 1.2] });
        for (let f = 1.6; f < h - 0.5; f += 3.4) k.push({ geometry: G.box, color: "#3c4a68", position: [t.x + shrink / 2, y + f, t.z + (t.d - i * 1.2) / 2 + 0.03], scale: [t.w - shrink - 0.6, 1.1, 0.06] });
        y += h;
      });
    }
    return kit(k);
  }, []);
  return <Inked geometry={geometry} material={kitToon} />;
}
