import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { BRIDGE, ISLAND, RHINE } from "../layout.js";
import { G, kit, type Part } from "../kit.js";
import { ashlar, bridgeSide, PALETTE, riverWater } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { Inked } from "./common.js";

/**
 * The Rhine and the Mittlere Brücke, at the west end of the street. The river runs across the whole
 * diorama, cut open at its edges like the tiles in the concept art; the bridge carries the road and
 * the tram over six stone arches, with the little chapel on its parapet.
 */
export function Rhine() {
  const W = RHINE.maxX - RHINE.minX, D = ISLAND.maxZ - ISLAND.minZ;
  const span = W + 1, cx = (RHINE.minX + RHINE.maxX) / 2, deck = RHINE.bed;
  const height = -deck; // from the riverbed up to the street

  const parts = useMemo(() => {
    const waterTop = toon({ map: riverWater([W / 10, D / 10]), emissive: new THREE.Color("#0e2446"), halftone: false });
    const waterSide = toon({ color: "#244f86", emissive: new THREE.Color("#0a1a36"), halftone: false });
    const side = toon({ map: bridgeSide(span, height, BRIDGE.arches, -RHINE.water), halftone: false });
    const stone = toon({ map: ashlar([span / 4, 1]) });
    const p = BRIDGE.halfWidth;
    const pierStep = span / BRIDGE.arches, x0 = cx - span / 2;
    const k: Part[] = [];
    // Parapets.
    for (const z of [-p + 0.15, p - 0.15]) k.push({ geometry: G.box, color: PALETTE.sandstone, position: [cx, 0.55, z], scale: [span, 1.1, 0.3] });
    // Cutwaters: the pointed piers that split the current, on both sides.
    for (let i = 1; i < BRIDGE.arches; i++) for (const z of [-p, p]) {
      const big = i === BRIDGE.arches / 2 && z > 0;
      const s = big ? 2.6 : 1.6;
      k.push({ geometry: G.box, color: "#b99a7c", position: [x0 + i * pierStep, deck / 2 - 0.1, z], rotation: [0, Math.PI / 4, 0], scale: [s, -deck - 0.2, s] });
    }
    // The Käppelijoch: a small chapel with a steep tiled roof and a slim spire, on the middle pier.
    const chapelX = x0 + (BRIDGE.arches / 2) * pierStep, chapelZ = p + 0.4;
    const pyramid = new THREE.ConeGeometry(0.5, 1, 4);
    k.push(
      { geometry: G.box, color: "#d8bc98", position: [chapelX, 1.6, chapelZ], scale: [2.6, 3.2, 2.4] },
      { geometry: G.box, color: "#151a30", position: [chapelX, 1.8, chapelZ + 1.21], scale: [0.8, 1.6, 0.02] },
      { geometry: pyramid, color: PALETTE.tile, position: [chapelX, 4.4, chapelZ], rotation: [0, Math.PI / 4, 0], scale: [3.9, 2.4, 3.7] },
      { geometry: G.cone, color: "#2f4f5a", position: [chapelX, 6.3, chapelZ], scale: [0.35, 1.8, 0.35] },
      { geometry: G.box, color: "#e0b04f", position: [chapelX, 7.35, chapelZ], scale: [0.06, 0.5, 0.06] },
      { geometry: G.box, color: "#e0b04f", position: [chapelX, 7.45, chapelZ], scale: [0.3, 0.06, 0.06] }
    );
    return {
      water: [waterSide, waterSide, waterTop, waterSide, waterSide, waterSide],
      waterGeometry: new THREE.BoxGeometry(W, RHINE.water - RHINE.bed, D),
      bridge: [stone, stone, stone, stone, side, side],
      bridgeGeometry: new THREE.BoxGeometry(span, height, p * 2),
      details: kit(k)
    };
  }, [W, D, span, cx, height, deck]);

  return (
    <group>
      <Inked geometry={parts.waterGeometry} material={parts.water} position={[cx, (RHINE.water + RHINE.bed) / 2, 0]} shadows={false} />
      <Inked geometry={parts.bridgeGeometry} material={parts.bridge} position={[cx, deck / 2, 0]} />
      <Inked geometry={parts.details} material={kitToon} />
      <Ferry />
    </group>
  );
}

/**
 * A Rhine ferry (a "Fähri"): a little wooden boat that crosses on a cable, pushed by the current.
 * It swings slowly from bank to bank.
 */
function Ferry() {
  const ref = useRef<THREE.Group>(null);
  const { boat, cable } = useMemo(() => ({
    boat: kit([
      { geometry: G.box, color: "#7a4e32", position: [0, 0.25, 0], scale: [2, 0.6, 5.2] },
      { geometry: G.box, color: "#5a3a26", position: [0, 0.56, 0], scale: [2.1, 0.08, 5.3] },
      { geometry: G.box, color: PALETTE.cream, position: [0, 1.1, 0.4], scale: [1.6, 1.0, 2.6] },
      { geometry: G.box, color: "#b8352f", position: [0, 1.7, 0.4], scale: [1.9, 0.14, 3.0] },
      { geometry: G.box, color: "#3a3e48", position: [0, 2.6, -1.4], scale: [0.06, 2.2, 0.06] }
    ]),
    cable: new THREE.BoxGeometry(RHINE.maxX - RHINE.minX, 0.04, 0.04)
  }), []);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const t = 0.5 - 0.5 * Math.cos(clock.elapsedTime * 0.12);
    g.position.x = THREE.MathUtils.lerp(RHINE.minX + 3, RHINE.maxX - 3, t);
  });
  const z = 24;
  return (
    <>
      <mesh geometry={cable} material={kitToon} position={[(RHINE.minX + RHINE.maxX) / 2, 4.2, z - 1.4]} />
      <group ref={ref} position={[RHINE.minX + 3, RHINE.water - 0.05, z]}>
        <Inked geometry={boat} material={kitToon} />
      </group>
    </>
  );
}
