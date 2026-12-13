import { useMemo } from "react";
import { INDUSTRY, INDUSTRY_HALLS, OFFICES, ST_JAKOBSHALLE, ST_JOHANN, type Hall } from "../layout.js";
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
  const ground = useMemo(() => [...Object.values(INDUSTRY), ST_JOHANN.business].map((r) => raised(rect({ minX: r.minX - 2, maxX: r.maxX + 2, minZ: r.minZ - 2, maxZ: r.maxZ + 2 }), 0.015)), []);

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
    // The offices between the casino and Novartis: glass bands between pale floor slabs, lit
    // floors, a recessed glass ground floor, plant and a company sign on the roof; trees and
    // parked cars in the yard.
    OFFICES.forEach((O, i) => {
      const { minX: x0, maxX: x1, minZ: z0, maxZ: z1, height: h } = O;
      box(x0 + 0.8, x1 - 0.8, z0 + 0.8, z1 - 0.8, 0, 4.2, O.glass);
      box(x0 + 0.9, x1 - 0.9, z0 + 0.75, z1 - 0.75, 0.5, 3.6, "#ffe9b8", glow);
      for (let y = 4.2; y < h; y += 3.6) {
        box(x0, x1, z0, z1, y, y + 0.7, O.color);
        box(x0 + 0.2, x1 - 0.2, z0 + 0.2, z1 - 0.2, y + 0.7, Math.min(h, y + 3.6), O.glass);
        // Lit offices: runs of warm light behind the glass on the faces the camera sees.
        for (let x = x0 + 1; x < x1 - 2; x += 4) if ((Math.floor(x * 3 + y) + i) % 3) box(x, x + 3.2, z1 - 0.19, z1 - 0.15, y + 1, y + 3.2, "#ffe2a0", glow);
        for (let z = z0 + 1; z < z1 - 2; z += 4) if ((Math.floor(z * 3 + y) + i) % 3) box(x0 + 0.15, x0 + 0.19, z, z + 3.2, y + 1, y + 3.2, "#ffe2a0", glow);
      }
      box(x0, x1, z0, z1, h, h + 0.6, O.color);
      box(x0 + 3, x0 + 9, z0 + 3, z0 + 8, h + 0.6, h + 2.6, "#8d8f98");
      box((x0 + x1) / 2 - 4, (x0 + x1) / 2 + 4, z1 - 0.3, z1 + 0.1, h + 0.8, h + 2.2, ["#8fd3ff", "#ff9a6a", "#c3ff8f"][i % 3]!, glow);
      for (let x = x0 + 2; x < x1 - 1; x += 7) {
        k.push({ geometry: G.cyl, color: "#6b4f38", position: [x, 1.1, z1 + 3], scale: [0.2, 2.2, 0.2] });
        k.push({ geometry: G.sphere, color: "#3f7a4a", position: [x, 3, z1 + 3], scale: [2.2, 2.2, 2.2] });
      }
    });
    {
      const B = ST_JOHANN.business, cars = ["#d0243a", "#e8e6df", "#2f6b9a", "#2b2c33", "#9aa0aa", "#f2c94c"];
      for (let z = B.minZ + 3, j = 0; z < B.maxZ - 3; z += 3.2, j++) {
        box(-355, -351, z, z + 1.8, 0.1, 1.2, cars[j % 6]!);
        box(-354.6, -351.4, z + 0.15, z + 1.65, 1.2, 1.7, "#1d2433");
        box(-355.3, -350.7, z - 0.1, z - 0.04, 0.02, 0.04, "#f5f2e8");
      }
    }
    // In the scattered yards south of the arena: a tree or two beside each hall, cars parked in front.
    INDUSTRY_HALLS.filter((H) => H.minX >= INDUSTRY.stJakob.minX && H.minZ >= ST_JAKOBSHALLE.maxZ).forEach((H, i) => {
      for (const dz of i % 2 ? [2, (H.maxZ - H.minZ) - 2] : [(H.maxZ - H.minZ) / 2]) {
        k.push({ geometry: G.cyl, color: "#6b4f38", position: [H.maxX + 2.6, 1.1, H.minZ + dz], scale: [0.2, 2.2, 0.2] });
        k.push({ geometry: G.sphere, color: ["#3f7a4a", "#4f8a3c", "#2f6a44"][i % 3]!, position: [H.maxX + 2.6, 3, H.minZ + dz], scale: [2.3, 2.2, 2.3] });
      }
      const cars = ["#d0243a", "#e8e6df", "#2f6b9a", "#2b2c33", "#9aa0aa"];
      for (let j = 0; j < 2 + (i % 3); j++) {
        const x = H.minX + 1 + j * 2.6;
        box(x, x + 1.8, H.minZ - 4.4, H.minZ - 0.8, 0.1, 1.2, cars[(i + j) % 5]!);
        box(x + 0.15, x + 1.65, H.minZ - 3.8, H.minZ - 1.6, 1.2, 1.7, "#1d2433");
      }
    });

    // The St. Jakobshalle: pale concrete under a deep dark roof that overhangs all round, a band of
    // lit glass at its foot, tall slit windows above, the entrance canopy and sign on its west face,
    // a forecourt with trees and lamps.
    {
      const J = ST_JAKOBSHALLE, h = J.height, cz = (J.minZ + J.maxZ) / 2;
      box(J.minX, J.maxX, J.minZ, J.maxZ, 0, h, "#d8d4cc");
      box(J.minX + 0.4, J.maxX - 0.4, J.minZ - 0.05, J.maxZ + 0.05, 0.4, 4.2, "#9cc3dc", glow);
      box(J.minX - 0.05, J.maxX + 0.05, J.minZ + 0.4, J.maxZ - 0.4, 0.4, 4.2, "#9cc3dc", glow);
      for (let x = J.minX + 3; x < J.maxX - 2; x += 4) for (const z of [J.minZ - 0.07, J.maxZ + 0.03]) box(x, x + 1, z, z + 0.04, 5.5, h - 2.5, "#ffe2a0", glow);
      box(J.minX - 3, J.maxX + 3, J.minZ - 3, J.maxZ + 3, h, h + 1.6, "#3a3e48");
      box(J.minX - 2.6, J.maxX + 2.6, J.minZ - 2.6, J.maxZ + 2.6, h - 0.4, h, "#e8e6df");
      box(J.minX + 8, J.maxX - 8, J.minZ + 6, J.maxZ - 6, h + 1.6, h + 3.2, "#5d616b");
      // Entrance: canopy, glass doors, the name lit along the roof's west edge.
      box(J.minX - 8, J.minX, cz - 9, cz + 9, 4.6, 5.1, "#3a3e48");
      for (const dz of [-8, 8]) box(J.minX - 7.6, J.minX - 7.2, cz + dz - 0.2, cz + dz + 0.2, 0, 4.6, "#3a3e48");
      box(J.minX - 0.08, J.minX - 0.04, cz - 7, cz + 7, 0.3, 4.2, "#ffe9b8", glow);
      box(J.minX - 3.1, J.minX - 3.04, cz - 12, cz + 12, h + 0.3, h + 1.3, "#ffffff", glow);
      box(J.maxX - 30, J.maxX - 4, J.maxZ + 3.06, J.maxZ + 3.1, h + 0.3, h + 1.3, "#ffffff", glow);
      for (const [x, z] of [[J.minX - 12, J.minZ + 2], [J.minX - 12, J.maxZ - 2], [J.minX - 18, cz - 6], [J.minX - 18, cz + 6]] as const) {
        k.push({ geometry: G.cyl, color: "#6b4f38", position: [x, 1.2, z], scale: [0.22, 2.4, 0.22] });
        k.push({ geometry: G.sphere, color: "#3f7a4a", position: [x, 3.3, z], scale: [2.6, 2.6, 2.6] });
      }
    }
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
