import { useMemo } from "react";
import * as THREE from "three";
import { CASINO, FHMM, FOUNTAIN, ISLAND, PARK, RHINE, SIDE_STREET, STREET } from "../layout.js";
import { G, kit } from "../kit.js";
import { ashlar, asphalt, grass, paving, PALETTE, strata } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { Inked } from "./common.js";

const KERB = 0.15;

/** A flat slab of ground with its top painted and its sides inked: road, pavement, lawn. */
function Slab({ minX, maxX, minZ, maxZ, height, top, side = PALETTE.kerb, y = 0 }: {
  minX: number; maxX: number; minZ: number; maxZ: number; height: number; top: THREE.Material; side?: string; y?: number;
}) {
  const geometry = useMemo(() => new THREE.BoxGeometry(maxX - minX, height, maxZ - minZ), [minX, maxX, minZ, maxZ, height]);
  const materials = useMemo(() => {
    const s = toon({ color: side });
    return [s, s, top, s, s, s];
  }, [top, side]);
  return <Inked geometry={geometry} material={materials} position={[(minX + maxX) / 2, y + height / 2, (minZ + maxZ) / 2]} shadows={false} />;
}

export function Ground() {
  const m = useMemo(() => {
    const w = ISLAND.maxX - ISLAND.minX, d = ISLAND.maxZ - ISLAND.minZ;
    const side = toon({ map: strata([w / 12, 1]), halftone: false });
    const sideZ = toon({ map: strata([d / 12, 1]), halftone: false });
    return {
      // Two banks either side of the Rhine; the walls facing the river are stone quays.
      east: [sideZ, toon({ map: ashlar([d / 4, 1]) }), toon({ map: grass([w / 6, d / 6]) }), sideZ, side, side],
      west: [toon({ map: ashlar([d / 4, 1]) }), sideZ, toon({ map: grass([2, d / 6]) }), sideZ, side, side],
      road: toon({ map: asphalt([(STREET.maxX - STREET.minX) / 8, 10 / 8]) }),
      pavement: toon({ map: paving([(STREET.maxX - STREET.minX) / 2.4, 1]) }),
      backyard: toon({ map: paving([40, 2], "#8d8f9a") }),
      plaza: toon({ map: paving([(FHMM.plaza.maxX - FHMM.plaza.minX) / 3, (FHMM.plaza.maxZ - FHMM.plaza.minZ) / 3], PALETTE.plaza) }),
      sideRoad: toon({ map: asphalt([1, (SIDE_STREET.maxZ - SIDE_STREET.minZ) / 8]) }),
      sidePavement: toon({ map: paving([0.5, (SIDE_STREET.maxZ - SIDE_STREET.minZ) / 2.4]) }),
      forecourt: toon({ map: paving([10, 10], "#b8b2a8") }),
      lawn: toon({ map: grass([3, 3]) }),
      path: toon({ map: paving([1, 4], PALETTE.plaza) })
    };
  }, []);

  const banks = useMemo(() => ({
    east: new THREE.BoxGeometry(ISLAND.maxX - RHINE.maxX, ISLAND.depth, ISLAND.maxZ - ISLAND.minZ),
    west: new THREE.BoxGeometry(RHINE.minX - ISLAND.minX, ISLAND.depth, ISLAND.maxZ - ISLAND.minZ)
  }), []);

  /** Tram tracks: two pairs of rails set into the road, and zebra crossings. */
  const markings = useMemo(() => {
    const length = STREET.maxX - STREET.minX - 1, cx = (STREET.minX + STREET.maxX) / 2;
    const rails = [-2.2, -1.2, 1.2, 2.2].map((z) => ({ geometry: G.box, color: "#c9ccd6", position: [cx, 0.02, z] as const, scale: [length, 0.03, 0.12] as const }));
    const zebra = (x: number) => Array.from({ length: 7 }, (_, i) => ({ geometry: G.box, color: "#f2efe6", position: [x, 0.015, -4.2 + i * 1.4] as const, scale: [3, 0.02, 0.7] as const }));
    return kit([...rails, ...zebra(FHMM.door[0] + 4), ...zebra(22)]);
  }, []);

  const south = STREET.halfWidth, north = -STREET.halfWidth, pave = STREET.pavement;
  return (
    <group>
      <Inked geometry={banks.east} material={m.east} position={[(ISLAND.maxX + RHINE.maxX) / 2, -ISLAND.depth / 2, 0]} shadows={false} />
      <Inked geometry={banks.west} material={m.west} position={[(ISLAND.minX + RHINE.minX) / 2, -ISLAND.depth / 2, 0]} shadows={false} />
      {/* The road, then a kerb-high pavement on each side. */}
      <Slab minX={STREET.minX} maxX={STREET.maxX} minZ={north} maxZ={south} height={0.02} top={m.road} />
      <mesh geometry={markings} material={kitToon} receiveShadow />
      <Slab minX={STREET.minX} maxX={STREET.maxX} minZ={south} maxZ={south + pave + 0.6} height={KERB} top={m.pavement} />
      <Slab minX={STREET.minX} maxX={STREET.maxX} minZ={north - pave - 0.6} maxZ={north} height={KERB} top={m.pavement} />
      {/* Behind the north row: a paved yard to the back blocks. */}
      <Slab minX={RHINE.maxX} maxX={CASINO.center[0] - CASINO.depth / 2} minZ={-24.5} maxZ={-21.6} height={0.05} top={m.backyard} />
      <Slab minX={RHINE.maxX} maxX={ISLAND.maxX} minZ={-42.5} maxZ={-34.5} height={0.05} top={m.backyard} />
      {/* The side street running north. */}
      <Slab minX={SIDE_STREET.minX + 1.5} maxX={SIDE_STREET.maxX - 1.5} minZ={SIDE_STREET.minZ} maxZ={SIDE_STREET.maxZ} height={0.02} top={m.sideRoad} />
      <Slab minX={SIDE_STREET.minX} maxX={SIDE_STREET.minX + 1.5} minZ={SIDE_STREET.minZ} maxZ={SIDE_STREET.maxZ} height={KERB} top={m.sidePavement} />
      <Slab minX={SIDE_STREET.maxX - 1.5} maxX={SIDE_STREET.maxX} minZ={SIDE_STREET.minZ} maxZ={SIDE_STREET.maxZ} height={KERB} top={m.sidePavement} />
      {/* FHMM's forecourt by the river, and the plaza with the red planters in front of the tall bar. */}
      <Slab minX={RHINE.maxX} maxX={FHMM.plaza.minX} minZ={south + pave + 0.6} maxZ={FHMM.wing.minZ} height={KERB} top={m.pavement} />
      <Slab minX={FHMM.plaza.minX} maxX={FHMM.plaza.maxX} minZ={FHMM.plaza.minZ} maxZ={FHMM.plaza.maxZ} height={KERB + 0.02} top={m.plaza} />
      {/* The park: lawn with a cross of paths and the fountain in the middle. */}
      <Slab minX={PARK.minX} maxX={PARK.maxX} minZ={PARK.minZ} maxZ={PARK.maxZ} height={0.2} top={m.lawn} side={PALETTE.sandstone} />
      <Slab minX={PARK.minX + 0.2} maxX={PARK.maxX - 0.2} minZ={FOUNTAIN.z - 1} maxZ={FOUNTAIN.z + 1} height={0.22} top={m.path} />
      <Slab minX={FOUNTAIN.x - 1} maxX={FOUNTAIN.x + 1} minZ={PARK.minZ + 0.2} maxZ={PARK.maxZ - 0.2} height={0.22} top={m.path} />
      {/* The casino's forecourt closes the street. */}
      <Slab minX={STREET.maxX} maxX={ISLAND.maxX} minZ={-16} maxZ={16} height={KERB} top={m.forecourt} />
    </group>
  );
}
