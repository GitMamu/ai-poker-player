import { useMemo } from "react";
import { INDUSTRY, INDUSTRY_HALLS, type Hall } from "../layout.js";
import { G, kit, type Part } from "../kit.js";
import { paving } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { Inked } from "./common.js";
import { plate } from "./Ground.js";

type R = { minX: number; maxX: number; minZ: number; maxZ: number };
const rect = (r: R): [number, number][] => [[r.minX, r.minZ], [r.maxX, r.minZ], [r.maxX, r.maxZ], [r.minX, r.maxZ]];
const raised = (pts: [number, number][], top: number) => { const g = plate(pts, top); g.translate(0, top, 0); return g; };

/**
 * The industrial zones: concrete yards, ribbed metal halls with flat, sawtooth or barrel roofs,
 * loading docks with roll doors and lit canopies, roof vents and a few chimneys, lorries at the docks.
 */
export function Industry() {
  const m = useMemo(() => ({ yard: toon({ map: paving([1 / 6, 1 / 6], "#8f8c86") }) }), []);
  const ground = useMemo(() => Object.values(INDUSTRY).map((r) => raised(rect({ minX: r.minX - 2, maxX: r.maxX + 2, minZ: r.minZ - 2, maxZ: r.maxZ + 2 }), 0.015)), []);

  const geo = useMemo(() => {
    const k: Part[] = [], glow: Part[] = [];
    const box = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: string, to = k) =>
      to.push({ geometry: G.box, color, position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], scale: [x1 - x0, y1 - y0, z1 - z0] });
    const lorry = (x: number, z: number, alongX: boolean, color: string) => {
      if (alongX) {
        box(x, x + 2.6, z - 1.3, z + 1.3, 0.4, 3.4, color);
        box(x + 2.8, x + 13, z - 1.3, z + 1.3, 0.6, 4, "#e6e8ea");
      } else {
        box(x - 1.3, x + 1.3, z, z + 2.6, 0.4, 3.4, color);
        box(x - 1.3, x + 1.3, z + 2.8, z + 13, 0.6, 4, "#e6e8ea");
      }
    };
    INDUSTRY_HALLS.forEach((H: Hall, i) => {
      const { minX: x0, maxX: x1, minZ: z0, maxZ: z1, height: h } = H, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      box(x0, x1, z0, z1, 0, h, H.color);
      // Ribs of the metal cladding on the two faces the camera sees, and a darker plinth.
      for (let x = x0 + 0.8; x < x1 - 0.4; x += 1.6) box(x, x + 0.22, z1 + 0.02, z1 + 0.06, 0.6, h - 0.3, "#5f6670");
      for (let z = z0 + 0.8; z < z1 - 0.4; z += 1.6) box(x0 - 0.06, x0 - 0.02, z, z + 0.22, 0.6, h - 0.3, "#5f6670");
      box(x0 - 0.05, x1 + 0.05, z0 - 0.05, z1 + 0.05, 0, 0.6, "#4a4f5c");
      // The roof.
      if (H.roof === "flat") {
        box(x0 + 0.4, x1 - 0.4, z0 + 0.4, z1 - 0.4, h, h + 0.35, "#5d616b");
        for (let j = 0; j < 3; j++) box(x0 + 3 + j * (w / 3), x0 + 5 + j * (w / 3), cz - 1.5, cz + 1.5, h + 0.35, h + 1.8, "#9aa0aa");
      } else if (H.roof === "shed") {
        const n = Math.max(2, Math.round(w / 7)), sw = w / n, rise = 3, ang = Math.atan2(rise, sw);
        for (let j = 0; j < n; j++) {
          const sx = x0 + j * sw;
          k.push({ geometry: G.box, color: "#5d616b", position: [sx + sw / 2, h + rise / 2, cz], rotation: [0, 0, ang], scale: [Math.hypot(sw, rise), 0.3, d] });
          box(sx + sw - 0.1, sx + sw + 0.1, z0 + 0.3, z1 - 0.3, h, h + rise, "#cfe6f2", glow);
        }
      } else {
        k.push({ geometry: G.cyl, color: "#6d727c", position: [cx, h, cz], rotation: [Math.PI / 2, 0, 0], scale: [w * 0.98, d, Math.min(w, 8) * 0.5] });
      }
      if (i % 6 === 2) {
        k.push({ geometry: G.cyl, color: "#9c4a32", position: [x0 + 3, h + 7, z0 + 3], scale: [1.4, 14, 1.4] });
        k.push({ geometry: G.cyl, color: "#e8e6df", position: [x0 + 3, h + 12.5, z0 + 3], scale: [1.5, 0.8, 1.5] });
      }
      // Loading docks with roll doors and lights under a canopy, on the dock side.
      const along = H.dock === "minZ" || H.dock === "maxZ", len = along ? w : d;
      for (let t = 3; t < len - 4; t += 6.5) {
        if (along) {
          const z = H.dock === "minZ" ? z0 - 0.06 : z1 + 0.02;
          box(x0 + t, x0 + t + 3.6, z, z + 0.04, 0.6, 4.2, "#3f4552");
          glow.push({ geometry: G.box, color: "#ffe2a0", position: [x0 + t + 1.8, 4.6, z], scale: [0.8, 0.15, 0.06] });
        } else {
          const x = H.dock === "minX" ? x0 - 0.06 : x1 + 0.02;
          box(x, x + 0.04, z0 + t, z0 + t + 3.6, 0.6, 4.2, "#3f4552");
          glow.push({ geometry: G.box, color: "#ffe2a0", position: [x, 4.6, z0 + t + 1.8], scale: [0.06, 0.15, 0.8] });
        }
      }
      if (H.dock === "minZ") box(x0, x1, z0 - 2.5, z0, 4.8, 5.1, "#3a3e48");
      else if (H.dock === "maxZ") box(x0, x1, z1, z1 + 2.5, 4.8, 5.1, "#3a3e48");
      else if (H.dock === "minX") box(x0 - 2.5, x0, z0, z1, 4.8, 5.1, "#3a3e48");
      else box(x1, x1 + 2.5, z0, z1, 4.8, 5.1, "#3a3e48");
      // A lorry backed up to every other hall, in the service road.
      if (i % 2 === 0) {
        const c = ["#d0a230", "#d0243a", "#2f6b9a", "#3f7a4a"][i % 4]!;
        // Parked along the service road, which is only a lane wide.
        if (H.dock === "minZ" && w > 18) lorry(x0 + 3, z0 - 4, true, c);
        else if (H.dock === "maxX" && d > 18) lorry(x1 + 3.5, z0 + 3, false, c);
        else if (H.dock === "minX" && d > 18) lorry(x0 - 4, z0 + 3, false, c);
      }
    });
    return { props: kit(k), glow: kit(glow) };
  }, []);

  return (
    <group>
      {ground.map((g, i) => <mesh key={i} geometry={g} material={m.yard} receiveShadow />)}
      <Inked geometry={geo.props} material={kitToon} />
      <mesh geometry={geo.glow}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
    </group>
  );
}
