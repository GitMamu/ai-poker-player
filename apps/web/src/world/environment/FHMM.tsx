import { useMemo } from "react";
import * as THREE from "three";
import { FHMM, FHMM_BASE_HEIGHT } from "../layout.js";
import { G, kit, placements, type Part } from "../kit.js";
import { fhmmFacade, PALETTE, type PaintedFacade } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { boxMaterials, Inked, Instanced } from "./common.js";

/**
 * FHMM, after the new FHNW Campus Dreispitz: a very long, low bar of dark slatted bands and ribbon
 * windows, and rising from its middle a taller, thinner block with the "fh|mm" mark on its crown,
 * like a -T- seen from the street. The bar's roof either side of the tall block is a terrace with
 * glass rails and pergolas; big red planters with young trees line the forecourt.
 */

const facade = (f: PaintedFacade) => toon({ map: f.map, emissiveMap: f.emissive, emissiveIntensity: 0.7 });
const roof = toon({ color: "#4a4c56" });

export function FHMMCampus() {
  const [cx, cz] = FHMM.center;
  const L = FHMM.length, D = FHMM.depth, TL = FHMM.tower.length, TD = FHMM.tower.depth;
  const towerH = FHMM.towerStoreys.reduce((a, b) => a + b, 0);
  const north = cz - D / 2, south = cz + D / 2, towerZ = north + TD / 2;
  const doorU = (FHMM.door[0] - (cx - L / 2)) / L;

  const parts = useMemo(() => {
    const base = boxMaterials({
      north: facade(fhmmFacade("base-n", L, FHMM.baseStoreys, { glazedGround: true, door: doorU })),
      south: facade(fhmmFacade("base-s", L, FHMM.baseStoreys, { glazedGround: true })),
      east: facade(fhmmFacade("base-e", D, FHMM.baseStoreys, { glazedGround: true })),
      west: facade(fhmmFacade("base-w", D, FHMM.baseStoreys, { glazedGround: true })),
      top: roof
    });
    const tower = boxMaterials({
      north: facade(fhmmFacade("tower-n", TL, FHMM.towerStoreys, { crown: true, logo: true })),
      south: facade(fhmmFacade("tower-s", TL, FHMM.towerStoreys, { crown: true, logo: true })),
      east: facade(fhmmFacade("tower-e", TD, FHMM.towerStoreys, { crown: true })),
      west: facade(fhmmFacade("tower-w", TD, FHMM.towerStoreys, { crown: true })),
      top: roof
    });

    // The terraces on the long bar's roof.
    const y = FHMM_BASE_HEIGHT, rail = "#9fc0d8", steel = "#1d1e24";
    const t: Part[] = [];
    const deck = (x0: number, x1: number, z0: number, z1: number) =>
      t.push({ geometry: G.box, color: "#8a6a4f", position: [(x0 + x1) / 2, y + 0.05, (z0 + z1) / 2], scale: [x1 - x0, 0.1, z1 - z0] });
    const xW = cx - L / 2, xE = cx + L / 2, tW = cx - TL / 2, tE = cx + TL / 2;
    deck(xW + 0.3, tW, north + 0.3, south - 0.3);
    deck(tE, xE - 0.3, north + 0.3, south - 0.3);
    deck(tW, tE, north + TD, south - 0.3);
    // Glass rail round the whole roof edge.
    t.push(
      { geometry: G.box, color: rail, position: [cx, y + 0.6, north + 0.1], scale: [L, 1.1, 0.06] },
      { geometry: G.box, color: rail, position: [cx, y + 0.6, south - 0.1], scale: [L, 1.1, 0.06] },
      { geometry: G.box, color: rail, position: [xW + 0.1, y + 0.6, cz], scale: [0.06, 1.1, D] },
      { geometry: G.box, color: rail, position: [xE - 0.1, y + 0.6, cz], scale: [0.06, 1.1, D] }
    );
    // A black pergola over each wing, with tables beneath.
    for (const [x0, x1] of [[xW + 2, xW + 9], [xE - 9, xE - 2]] as const) {
      const z0 = south - 6.5, z1 = south - 1;
      for (const x of [x0, x1]) for (const z of [z0, z1]) t.push({ geometry: G.box, color: steel, position: [x, y + 1.5, z], scale: [0.16, 3, 0.16] });
      for (let x = x0; x <= x1 + 0.01; x += 0.7) t.push({ geometry: G.box, color: steel, position: [x, y + 3.05, (z0 + z1) / 2], scale: [0.1, 0.12, z1 - z0 + 0.4] });
      for (const z of [z0, z1]) t.push({ geometry: G.box, color: steel, position: [(x0 + x1) / 2, y + 2.95, z], scale: [x1 - x0 + 0.3, 0.18, 0.18] });
      for (let i = 0; i < 3; i++) {
        const x = x0 + 1.5 + i * 2.2;
        t.push({ geometry: G.box, color: "#c9b28c", position: [x, y + 0.8, (z0 + z1) / 2], scale: [1.2, 0.08, 1.2] });
        t.push({ geometry: G.box, color: steel, position: [x, y + 0.4, (z0 + z1) / 2], scale: [0.1, 0.8, 0.1] });
      }
    }
    // Planters along the street edge of the roof, either side of the tall block.
    for (let x = xW + 2; x < xE - 1; x += 3.6) {
      if (x > tW - 1.5 && x < tE + 1.5) continue;
      t.push({ geometry: G.box, color: "#3a3c44", position: [x, y + 0.35, north + 1], scale: [1.6, 0.6, 0.8] });
      t.push({ geometry: G.blob, color: PALETTE.foliage, position: [x, y + 0.9, north + 1], scale: [1.6, 0.8, 0.9] });
    }
    // Plant on the tall block's roof, and the entrance canopy.
    t.push({ geometry: G.box, color: "#7d808c", position: [cx - 3, y + towerH + 0.7, towerZ], scale: [5, 1.4, 3.5] });
    t.push({ geometry: G.box, color: "#7d808c", position: [cx + 5, y + towerH + 0.5, towerZ], scale: [2, 1, 2] });
    t.push({ geometry: G.box, color: steel, position: [FHMM.door[0], 4.5, north - 1.1], scale: [6, 0.3, 2.2] });
    return {
      base, tower,
      baseGeometry: new THREE.BoxGeometry(L, FHMM_BASE_HEIGHT, D),
      towerGeometry: new THREE.BoxGeometry(TL, towerH, TD),
      terrace: kit(t)
    };
  }, [cx, cz, L, D, TL, TD, north, south, towerH, towerZ, doorU]);

  return (
    <group>
      <Inked geometry={parts.baseGeometry} material={parts.base} position={[cx, FHMM_BASE_HEIGHT / 2, cz]} />
      <Inked geometry={parts.towerGeometry} material={parts.tower} position={[cx, FHMM_BASE_HEIGHT + towerH / 2, towerZ]} />
      <Inked geometry={parts.terrace} material={kitToon} />
      <Forecourt />
    </group>
  );
}

/** Big red round planters with young trees along the forecourt, and bikes by the door. */
function Forecourt() {
  const { planter, bike, planters, bikes } = useMemo(() => {
    const planter = kit([
      { geometry: G.cyl, color: PALETTE.planter, position: [0, 0.5, 0], scale: [1.7, 1, 1.7] },
      { geometry: G.cyl, color: "#5a3e2e", position: [0, 1.0, 0], scale: [1.5, 0.04, 1.5] },
      { geometry: G.cyl, color: "#6b4a36", position: [0, 2.0, 0], scale: [0.14, 2.2, 0.14] },
      { geometry: G.blob, color: PALETTE.foliage, position: [0, 3.5, 0], scale: [1.9, 2.1, 1.9] },
      { geometry: G.blob, color: "#5f9a52", position: [0.35, 4.3, 0.2], scale: [1.2, 1.3, 1.2] }
    ]);
    const bike = kit([
      { geometry: G.torus, color: "#1d1e24", position: [-0.55, 0.36, 0], scale: [0.72, 0.72, 0.72] },
      { geometry: G.torus, color: "#1d1e24", position: [0.55, 0.36, 0], scale: [0.72, 0.72, 0.72] },
      { geometry: G.box, color: "#b8352f", position: [0, 0.6, 0], rotation: [0, 0, 0.4], scale: [1.1, 0.06, 0.06] },
      { geometry: G.box, color: "#b8352f", position: [-0.15, 0.6, 0], rotation: [0, 0, -0.9], scale: [0.6, 0.06, 0.06] },
      { geometry: G.box, color: "#1d1e24", position: [0.45, 0.98, 0], scale: [0.06, 0.06, 0.5] }
    ]);
    const z = FHMM.center[1] - FHMM.depth / 2 - 1.9;
    const planters = placements([-56, -50.5, -45, -23, -17.5, -12].map((x) => [x, 0.15, z] as const));
    const bikes = placements([0, 1, 2, 3, 4].map((i) => [FHMM.door[0] + 5 + i * 0.75, 0.15, z, Math.PI / 2] as const));
    return { planter, bike, planters, bikes };
  }, []);
  return (
    <>
      <Instanced geometry={planter} material={kitToon} matrices={planters} />
      <Instanced geometry={bike} material={kitToon} matrices={bikes} />
    </>
  );
}
