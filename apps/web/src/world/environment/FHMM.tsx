import { useMemo } from "react";
import * as THREE from "three";
import { FHMM, FHMM_BASE_HEIGHT } from "../layout.js";
import { G, kit, placements, type Part } from "../kit.js";
import { fhmmFacade, PALETTE, type PaintedFacade } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { boxMaterials, Inked, Instanced } from "./common.js";

/**
 * FHMM, after the new FHNW Campus Dreispitz: one long bar of dark slatted bands and ribbon windows.
 * A wide five-storey base, and on it a thinner four-storey block running the full length, flush with
 * the street facade, so a long roof terrace with a pergola looks south over the gardens. Red planters with young trees
 * stand on the plaza at its east end.
 */

const facade = (f: PaintedFacade) => toon({ map: f.map, emissiveMap: f.emissive, emissiveIntensity: 0.7 });
const roof = toon({ color: "#4a4c56" });

export function FHMMCampus() {
  const [cx, cz] = FHMM.center;
  const L = FHMM.length, D = FHMM.depth, TD = FHMM.topDepth;
  const topH = FHMM.topStoreys.reduce((a, b) => a + b, 0);
  const north = cz - D / 2, south = cz + D / 2, topZ = north + TD / 2;
  const doorU = (FHMM.door[0] - (cx - L / 2)) / L;

  const parts = useMemo(() => {
    const base = boxMaterials({
      north: facade(fhmmFacade("base-n", L, FHMM.baseStoreys, { glazedGround: true, door: doorU })),
      south: facade(fhmmFacade("base-s", L, FHMM.baseStoreys, { glazedGround: true })),
      east: facade(fhmmFacade("base-e", D, FHMM.baseStoreys, { glazedGround: true })),
      west: facade(fhmmFacade("base-w", D, FHMM.baseStoreys, { glazedGround: true })),
      top: roof
    });
    const top = boxMaterials({
      north: facade(fhmmFacade("top-n", L, FHMM.topStoreys, { crown: true, logo: true })),
      south: facade(fhmmFacade("top-s", L, FHMM.topStoreys, { crown: true, logo: true })),
      east: facade(fhmmFacade("top-e", TD, FHMM.topStoreys, { crown: true, logo: true })),
      west: facade(fhmmFacade("top-w", TD, FHMM.topStoreys, { crown: true })),
      top: roof
    });
    // The terrace: decking, a glass rail, the black pergola at the east end, tables and planters.
    const terraceD = D - TD, tz = south - terraceD / 2, y = FHMM_BASE_HEIGHT, edge = south - 0.1;
    const t: Part[] = [
      { geometry: G.box, color: "#8a6a4f", position: [cx, y + 0.05, tz], scale: [L - 0.4, 0.1, terraceD - 0.2] },
      { geometry: G.box, color: "#9fc0d8", position: [cx, y + 0.6, edge], scale: [L, 1.1, 0.06] },
      { geometry: G.box, color: "#9fc0d8", position: [cx - L / 2 + 0.1, y + 0.6, tz], scale: [0.06, 1.1, terraceD] },
      { geometry: G.box, color: "#9fc0d8", position: [cx + L / 2 - 0.1, y + 0.6, tz], scale: [0.06, 1.1, terraceD] }
    ];
    const px0 = cx + L / 2 - 6.5, px1 = cx + L / 2 - 0.8, pz0 = south - terraceD + 0.4, pz1 = south - 0.8;
    for (const x of [px0, px1]) for (const z of [pz0, pz1]) t.push({ geometry: G.box, color: "#1d1e24", position: [x, y + 1.5, z], scale: [0.16, 3, 0.16] });
    for (let x = px0; x <= px1 + 0.01; x += 0.7) t.push({ geometry: G.box, color: "#1d1e24", position: [x, y + 3.05, (pz0 + pz1) / 2], scale: [0.1, 0.12, pz1 - pz0 + 0.4] });
    for (const z of [pz0, pz1]) t.push({ geometry: G.box, color: "#1d1e24", position: [(px0 + px1) / 2, y + 2.95, z], scale: [px1 - px0 + 0.3, 0.18, 0.18] });
    for (let i = 0; i < 4; i++) {
      const x = px0 + 1 + i * 1.4;
      t.push({ geometry: G.box, color: "#c9b28c", position: [x, y + 0.8, (pz0 + pz1) / 2], scale: [1, 0.08, 1] });
      t.push({ geometry: G.box, color: "#1d1e24", position: [x, y + 0.4, (pz0 + pz1) / 2], scale: [0.1, 0.8, 0.1] });
    }
    for (let x = cx - L / 2 + 2; x < px0 - 1; x += 4.5) {
      t.push({ geometry: G.box, color: "#3a3c44", position: [x, y + 0.35, south - 1], scale: [1.6, 0.6, 0.8] });
      t.push({ geometry: G.blob, color: PALETTE.foliage, position: [x, y + 0.9, south - 1], scale: [1.6, 0.8, 0.9] });
    }
    // Plant on the roof of the upper block.
    t.push({ geometry: G.box, color: "#7d808c", position: [cx - 6, FHMM_BASE_HEIGHT + topH + 0.7, topZ], scale: [4, 1.4, 3] });
    t.push({ geometry: G.box, color: "#7d808c", position: [cx + 4, FHMM_BASE_HEIGHT + topH + 0.5, topZ - 1], scale: [2, 1, 2] });
    // Entrance canopy.
    t.push({ geometry: G.box, color: "#1d1e24", position: [FHMM.door[0], 4.5, north - 1.1], scale: [5, 0.3, 2.2] });
    return {
      base, top,
      baseGeometry: new THREE.BoxGeometry(L, FHMM_BASE_HEIGHT, D),
      topGeometry: new THREE.BoxGeometry(L, topH, TD),
      terrace: kit(t)
    };
  }, [cx, L, D, TD, north, topH, topZ, doorU]);

  return (
    <group>
      <Inked geometry={parts.baseGeometry} material={parts.base} position={[cx, FHMM_BASE_HEIGHT / 2, cz]} />
      <Inked geometry={parts.topGeometry} material={parts.top} position={[cx, FHMM_BASE_HEIGHT + topH / 2, topZ]} />
      <Inked geometry={parts.terrace} material={kitToon} />
      <Planters />
    </group>
  );
}

/** The big red round planters with young trees, on the plaza and along the front; and the bikes. */
function Planters() {
  const { planter, bike, spots, bikes } = useMemo(() => {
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
    const p = FHMM.plaza, y = 0.17;
    const spots: [number, number, number][] = [];
    for (const x of [p.minX + 1.5, p.maxX - 1.5]) for (let z = p.minZ + 2; z < p.maxZ - 1; z += 4) spots.push([x, y, z]);
    for (const x of [FHMM.door[0] - 7, FHMM.door[0] - 13, FHMM.door[0] + 5.5]) spots.push([x, 0.15, FHMM.center[1] - FHMM.depth / 2 - 1.6]);
    const bikes = [0, 1, 2, 3].map((i) => [p.minX + 2.1 + i * 0.75, y, p.minZ + 10, Math.PI / 2] as const);
    return { planter, bike, spots, bikes };
  }, []);
  const planterMatrices = useMemo(() => placements(spots), [spots]);
  const bikeMatrices = useMemo(() => placements(bikes), [bikes]);
  return (
    <>
      <Instanced geometry={planter} material={kitToon} matrices={planterMatrices} />
      <Instanced geometry={bike} material={kitToon} matrices={bikeMatrices} />
    </>
  );
}
