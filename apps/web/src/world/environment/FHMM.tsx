import { useMemo } from "react";
import * as THREE from "three";
import { FHMM, FHMM_BLOCKS, FHMM_LOW_HEIGHT } from "../layout.js";
import { G, kit, placements, type Part } from "../kit.js";
import { fhmmFacade, PALETTE, type PaintedFacade } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { boxMaterials, Inked, Instanced } from "./common.js";

/**
 * FHMM, after the new FHNW Campus Dreispitz and drawn from the sketch: a long, tall bar in the middle
 * with a low bar of the same length along each side, stepping low–tall–low. The south bar's roof is a
 * terrace with pergolas, the north bar's a green roof. Dark slatted bands alternate with ribbon windows, the "fh|mm"
 * mark sits on the tall bar's crown, and big red planters with young trees stand on the plaza in front.
 */

const facade = (f: PaintedFacade) => toon({ map: f.map, emissiveMap: f.emissive, emissiveIntensity: 0.7 });
const roof = toon({ color: "#4a4c56" });

type Block = { key: string; minX: number; maxX: number; minZ: number; maxZ: number; storeys: readonly number[]; logo?: boolean; door?: number; crown?: boolean };

function blockMaterials(b: Block) {
  const L = b.maxX - b.minX, D = b.maxZ - b.minZ;
  return boxMaterials({
    north: facade(fhmmFacade(`${b.key}-n`, L, b.storeys, { glazedGround: true, crown: b.crown, logo: b.logo, door: b.door })),
    south: facade(fhmmFacade(`${b.key}-s`, L, b.storeys, { glazedGround: true, crown: b.crown, logo: b.logo })),
    east: facade(fhmmFacade(`${b.key}-e`, D, b.storeys, { glazedGround: true, crown: b.crown })),
    west: facade(fhmmFacade(`${b.key}-w`, D, b.storeys, { glazedGround: true, crown: b.crown })),
    top: roof
  });
}

export function FHMMCampus() {
  const blocks = useMemo(() => {
    const list: Block[] = [
      { key: "tall", minX: FHMM.minX, maxX: FHMM.maxX, ...FHMM.tall, crown: true, logo: true },
      { key: "low", minX: FHMM.minX, maxX: FHMM.maxX, ...FHMM.low },
      { key: "wing", ...FHMM.wing, door: (FHMM.door[0] - FHMM.minX) / (FHMM.maxX - FHMM.minX) }
    ];
    return list.map((b, i) => {
      const box = FHMM_BLOCKS[i]!;
      return {
        key: b.key,
        geometry: new THREE.BoxGeometry(b.maxX - b.minX, box.height, b.maxZ - b.minZ),
        material: blockMaterials(b),
        position: [(b.minX + b.maxX) / 2, box.height / 2, (b.minZ + b.maxZ) / 2] as const
      };
    });
  }, []);

  const terrace = useMemo(() => {
    const y = FHMM_LOW_HEIGHT, rail = "#9fc0d8", steel = "#1d1e24";
    const { minZ, maxZ } = FHMM.low;
    const t: Part[] = [
      { geometry: G.box, color: "#8a6a4f", position: [(FHMM.minX + FHMM.maxX) / 2, y + 0.05, (minZ + maxZ) / 2], scale: [FHMM.maxX - FHMM.minX - 0.6, 0.1, maxZ - minZ - 0.6] },
      { geometry: G.box, color: rail, position: [(FHMM.minX + FHMM.maxX) / 2, y + 0.6, maxZ - 0.1], scale: [FHMM.maxX - FHMM.minX, 1.1, 0.06] },
      { geometry: G.box, color: rail, position: [FHMM.minX + 0.1, y + 0.6, (minZ + maxZ) / 2], scale: [0.06, 1.1, maxZ - minZ] },
      { geometry: G.box, color: rail, position: [FHMM.maxX - 0.1, y + 0.6, (minZ + maxZ) / 2], scale: [0.06, 1.1, maxZ - minZ] }
    ];
    // Pergolas over the low bar's terrace, with tables underneath.
    for (const x0 of [FHMM.minX + 3, (FHMM.minX + FHMM.maxX) / 2 - 4, FHMM.maxX - 11]) {
      const x1 = x0 + 8, z0 = minZ + 1.2, z1 = maxZ - 1.2;
      for (const x of [x0, x1]) for (const z of [z0, z1]) t.push({ geometry: G.box, color: steel, position: [x, y + 1.5, z], scale: [0.16, 3, 0.16] });
      for (let x = x0; x <= x1 + 0.01; x += 0.7) t.push({ geometry: G.box, color: steel, position: [x, y + 3.05, (z0 + z1) / 2], scale: [0.1, 0.12, z1 - z0 + 0.4] });
      for (const z of [z0, z1]) t.push({ geometry: G.box, color: steel, position: [(x0 + x1) / 2, y + 2.95, z], scale: [x1 - x0 + 0.3, 0.18, 0.18] });
      for (let i = 0; i < 3; i++) {
        const x = x0 + 1.6 + i * 2.4;
        t.push({ geometry: G.box, color: "#c9b28c", position: [x, y + 0.8, (z0 + z1) / 2], scale: [1.2, 0.08, 1.2] });
        t.push({ geometry: G.box, color: steel, position: [x, y + 0.4, (z0 + z1) / 2], scale: [0.1, 0.8, 0.1] });
      }
    }
    // Planters along the terrace edge between the pergolas.
    for (let x = FHMM.minX + 13; x < FHMM.maxX - 12; x += 3.6) {
      if (Math.abs(x - (FHMM.minX + FHMM.maxX) / 2) < 6) continue;
      t.push({ geometry: G.box, color: "#3a3c44", position: [x, y + 0.35, maxZ - 1], scale: [1.6, 0.6, 0.8] });
      t.push({ geometry: G.blob, color: PALETTE.foliage, position: [x, y + 0.9, maxZ - 1], scale: [1.6, 0.8, 0.9] });
    }
    // The north bar's roof: a green roof with a rail.
    const w = FHMM.wing, wy = FHMM_BLOCKS[2]!.height;
    t.push({ geometry: G.box, color: "#5f8a52", position: [(w.minX + w.maxX) / 2, wy + 0.08, (w.minZ + w.maxZ) / 2], scale: [w.maxX - w.minX - 0.6, 0.16, w.maxZ - w.minZ - 0.6] });
    t.push({ geometry: G.box, color: rail, position: [(w.minX + w.maxX) / 2, wy + 0.6, w.minZ + 0.1], scale: [w.maxX - w.minX, 1.1, 0.06] });
    // Plant on the tall bar's roof, and the entrance canopy.
    const top = FHMM_BLOCKS[0]!.height, tz = (FHMM.tall.minZ + FHMM.tall.maxZ) / 2;
    for (const [x, l] of [[FHMM.minX + 14, 6], [FHMM.maxX - 16, 4]] as const) t.push({ geometry: G.box, color: "#7d808c", position: [x, top + 0.75, tz], scale: [l, 1.5, 4] });
    t.push({ geometry: G.box, color: steel, position: [FHMM.door[0], 4.5, FHMM.door[1] - 1.2], scale: [7, 0.3, 2.4] });
    return kit(t);
  }, []);

  return (
    <group>
      {blocks.map((b) => <Inked key={b.key} geometry={b.geometry} material={b.material} position={b.position} />)}
      <Inked geometry={terrace} material={kitToon} />
      <Plaza />
    </group>
  );
}

/** Big red round planters with young trees on the plaza, and bikes by the door. */
function Plaza() {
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
    const p = FHMM.plaza;
    const spots: (readonly [number, number, number])[] = [];
    for (let x = p.minX + 4; x < p.maxX - 2; x += 6) {
      if (Math.abs(x - FHMM.door[0]) < 5) continue;
      spots.push([x, 0.17, (p.minZ + p.maxZ) / 2 + 0.2]);
    }
    const bikes = placements([0, 1, 2, 3, 4, 5].map((i) => [FHMM.door[0] + 5.5 + i * 0.75, 0.17, p.maxZ - 1.2, Math.PI / 2] as const));
    return { planter, bike, planters: placements(spots), bikes };
  }, []);
  return (
    <>
      <Instanced geometry={planter} material={kitToon} matrices={planters} />
      <Instanced geometry={bike} material={kitToon} matrices={bikes} />
    </>
  );
}
