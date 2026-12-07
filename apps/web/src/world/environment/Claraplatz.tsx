import { useMemo } from "react";
import { CLARA_RIVER_ROW, CLARA_STORES, ROUNDABOUTS } from "../layout.js";
import { rowHouses } from "./Klybeck.js";
import { G, kit, type Part } from "../kit.js";
import { kitToon } from "../toon.js";
import { Inked } from "./common.js";

const WINDOW = "#ffd58f";

/**
 * Claraplatz's department stores: a glass ground floor under a canopy, bands of windows between
 * stone floor bands, a set-back glass top floor, a lit sign on the Clarastrasse front and a glass
 * corner towards the square; trees, benches and bike stands on the pavement before them.
 */
export function Claraplatz() {
  const geo = useMemo(() => {
    const k: Part[] = [], glow: Part[] = [];
    const box = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: string, to = k) =>
      to.push({ geometry: G.box, color, position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], scale: [x1 - x0, y1 - y0, z1 - z0] });
    const plaza = ROUNDABOUTS.find((o) => o.name === "Claraplatz")!;
    for (const s of CLARA_STORES) {
      const top = s.height - 4, front = s.side < 0 ? s.maxX : s.minX, out = s.side < 0 ? 1 : -1;
      box(s.minX, s.maxX, s.minZ, s.maxZ, 0, top, s.color);
      // Glass ground floor all round, a canopy over the street front.
      box(s.minX - 0.06, s.maxX + 0.06, s.minZ - 0.06, s.maxZ + 0.06, 0.3, 4.6, "#9cc3dc");
      box(s.minX - 0.07, s.maxX + 0.07, s.minZ - 0.07, s.maxZ + 0.07, 4.6, 5.4, "#4a4f5c");
      box(Math.min(front, front + out * 3), Math.max(front, front + out * 3), s.minZ + 1, s.maxZ - 1, 4.8, 5.1, "#3a3e48");
      // Window bands between stone bands, lit unevenly.
      for (let y = 6.6; y < top - 1.5; y += 3.6) {
        box(s.minX - 0.05, s.maxX + 0.05, s.minZ - 0.05, s.maxZ + 0.05, y, y + 2, "#2a3c60");
        for (let x = s.minX + 1; x < s.maxX - 1; x += 2.2) for (const z of [s.minZ - 0.08, s.maxZ + 0.08]) if ((Math.floor(x * 7 + y * 3) % 4) > 0) box(x, x + 1.6, z - 0.01, z + 0.01, y + 0.2, y + 1.8, WINDOW);
        for (let z = s.minZ + 1; z < s.maxZ - 1; z += 2.2) for (const x of [s.minX - 0.08, s.maxX + 0.08]) if ((Math.floor(z * 7 + y * 3) % 4) > 0) box(x - 0.01, x + 0.01, z, z + 1.6, y + 0.2, y + 1.8, WINDOW);
      }
      // The set-back top floor of glass, a parapet, plant on the roof.
      box(s.minX + 2, s.maxX - 2, s.minZ + 2, s.maxZ - 2, top, s.height, "#9cc3dc");
      box(s.minX + 2.5, s.maxX - 2.5, s.minZ + 2.5, s.maxZ - 2.5, top + 0.8, s.height - 0.8, WINDOW);
      box(s.minX, s.maxX, s.minZ, s.maxZ, top, top + 0.6, "#8d8f98");
      box(s.minX + 3, s.minX + 7, s.minZ + 3, s.minZ + 7, s.height, s.height + 2, "#8d8f98");
      // The glass corner nearest the square, and the lit sign over the street front.
      const cz = Math.abs(s.maxZ - plaza.z) < Math.abs(s.minZ - plaza.z) ? s.maxZ : s.minZ;
      box(front - (out > 0 ? 3 : 0), front + (out > 0 ? 0 : 3), cz - 3 * Math.sign(cz - plaza.z) * -1 - (cz > plaza.z ? 0 : 0) - 1.5, cz + 1.5, 0.3, top, "#9cc3dc");
      box(front + out * 0.1, front + out * 0.25, (s.minZ + s.maxZ) / 2 - 6, (s.minZ + s.maxZ) / 2 + 6, top - 4, top - 1.6, s.sign, glow);
      box(front + out * 0.26, front + out * 0.32, (s.minZ + s.maxZ) / 2 - 4.5, (s.minZ + s.maxZ) / 2 + 4.5, top - 3.4, top - 2.2, "#fff4e0", glow);
      // On the pavement before it: trees, a bench between each pair, bike stands.
      const px = front + out * 2.4;
      for (let z = s.minZ + 3; z < s.maxZ - 2; z += 7) {
        k.push({ geometry: G.cyl, color: "#6b4f38", position: [px, 1.2, z], scale: [0.22, 2.4, 0.22] });
        k.push({ geometry: G.sphere, color: "#3f7a4a", position: [px, 3.3, z], scale: [2.4, 2.2, 2.4] });
        box(px - 0.3, px + 0.3, z + 2.6, z + 4.4, 0.4, 0.55, "#6b4f38");
        box(px - 0.3 + out * 0.3, px + 0.3 + out * 0.3, z + 2.6, z + 4.4, 0.55, 1, "#6b4f38");
      }
      for (let i = 0; i < 5; i++) box(px - 0.9, px + 0.9, s.maxZ - 1.5 - i * 1.2, s.maxZ - 1.44 - i * 1.2, 0, 0.9, "#9aa0aa");
    }
    rowHouses(k, CLARA_RIVER_ROW);
    return { props: kit(k), glow: kit(glow) };
  }, []);
  return (
    <group>
      <Inked geometry={geo.props} material={kitToon} />
      <mesh geometry={geo.glow}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
    </group>
  );
}
