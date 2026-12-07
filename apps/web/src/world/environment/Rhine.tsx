import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { BRIDGE, BRIDGES, PROMENADE, RHINE, riverBank, riverZ } from "../layout.js";
import { G, kit, type Part } from "../kit.js";
import { ashlar, bridgeSide, PALETTE, paving, riverWater } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { Inked } from "./common.js";
import { plate } from "./Ground.js";

/**
 * The Rhine, bending north at the Rheinknie, and its two bridges into Kleinbasel: the Mittlere
 * Brücke on stone arches with the little chapel, and the plainer steel Wettsteinbrücke.
 */
export function Rhine() {
  const water = useMemo(() => {
    const outline = [...riverBank(1, -0.2), ...riverBank(-1, -0.2).reverse()];
    return {
      geometry: plate(outline, RHINE.water - RHINE.bed),
      material: [
        toon({ map: riverWater([1 / 12, 1 / 12]), emissive: new THREE.Color("#0e2446"), halftone: false }),
        toon({ color: "#244f86", emissive: new THREE.Color("#0a1a36"), halftone: false })
      ]
    };
  }, []);
  // The promenade: a paved walk along both quays, kerb-high, with a railing at the water's edge.
  const promenade = useMemo(() => {
    const rail: Part[] = [];
    for (const side of [1, -1] as const) {
      const edge = riverBank(side, 0.35);
      for (let i = 0; i < edge.length - 1; i++) {
        const [ax, az] = edge[i]!, [bx, bz] = edge[i + 1]!;
        const len = Math.hypot(bx - ax, bz - az), angle = -Math.atan2(bz - az, bx - ax);
        rail.push({ geometry: G.box, color: "#3a3e48", position: [(ax + bx) / 2, 1.15, (az + bz) / 2], rotation: [0, angle, 0], scale: [len, 0.1, 0.1] });
        for (let t = 0; t < len; t += 3) rail.push({ geometry: G.box, color: "#3a3e48", position: [ax + ((bx - ax) * t) / len, 0.65, az + ((bz - az) * t) / len], scale: [0.08, 1, 0.08] });
      }
    }
    return {
      walks: ([1, -1] as const).map((side) => plate([...riverBank(side, 0), ...riverBank(side, PROMENADE).reverse()], 0.14)),
      material: [toon({ map: paving([1 / 2.6, 1 / 2.6], "#c9bfae") }), toon({ color: PALETTE.sandstone })],
      rail: kit(rail)
    };
  }, []);
  return (
    <group>
      <Inked geometry={water.geometry} material={water.material} position={[0, RHINE.water, 0]} shadows={false} />
      {promenade.walks.map((g, i) => <Inked key={i} geometry={g} material={promenade.material} position={[0, 0.14, 0]} shadows={false} />)}
      <mesh geometry={promenade.rail} material={kitToon} />
      {BRIDGES.map((b) => (b.kind === "stone" ? <StoneBridge key={b.name} x={b.x} /> : <SteelBridge key={b.name} x={b.x} />))}
      <Ferry x={104} />
    </group>
  );
}

/** Bridge length: from bank to bank, landing a little on each. */
const SPAN = RHINE.width + 4;

/** The Mittlere Brücke: stone arches, parapets, cutwaters, and the Käppelijoch chapel on the middle pier. */
function StoneBridge({ x }: { x: number }) {
  const cz = riverZ(x), deck = RHINE.bed, height = -deck, p = BRIDGE.halfWidth;
  const parts = useMemo(() => {
    const side = toon({ map: bridgeSide(SPAN, height, BRIDGE.arches, -RHINE.water), halftone: false });
    const stone = toon({ map: ashlar([SPAN / 4, 1]) });
    const step = SPAN / BRIDGE.arches, z0 = cz - SPAN / 2;
    const k: Part[] = [];
    for (const px of [x - p + 0.15, x + p - 0.15]) k.push({ geometry: G.box, color: PALETTE.sandstone, position: [px, 0.55, cz], scale: [0.3, 1.1, SPAN] });
    for (let i = 1; i < BRIDGE.arches; i++) for (const px of [x - p, x + p]) {
      k.push({ geometry: G.box, color: "#b99a7c", position: [px, deck / 2 - 0.1, z0 + i * step], rotation: [0, Math.PI / 4, 0], scale: [1.6, -deck - 0.2, 1.6] });
    }
    // The chapel stands on the west parapet, over the middle pier, facing the camera.
    const chapelX = x - p - 0.6, chapelZ = z0 + Math.round(BRIDGE.arches / 2) * step;
    const pyramid = new THREE.ConeGeometry(0.5, 1, 4);
    k.push(
      { geometry: G.box, color: "#d8bc98", position: [chapelX, 1.6, chapelZ], scale: [2.4, 3.2, 2.6] },
      { geometry: G.box, color: "#151a30", position: [chapelX - 1.21, 1.8, chapelZ], scale: [0.02, 1.6, 0.8] },
      { geometry: pyramid, color: PALETTE.tile, position: [chapelX, 4.4, chapelZ], rotation: [0, Math.PI / 4, 0], scale: [3.7, 2.4, 3.9] },
      { geometry: G.cone, color: "#2f4f5a", position: [chapelX, 6.3, chapelZ], scale: [0.35, 1.8, 0.35] },
      { geometry: G.box, color: "#e0b04f", position: [chapelX, 7.35, chapelZ], scale: [0.06, 0.5, 0.06] },
      { geometry: G.box, color: "#e0b04f", position: [chapelX, 7.45, chapelZ], scale: [0.06, 0.06, 0.3] }
    );
    return { body: new THREE.BoxGeometry(p * 2, height, SPAN), materials: [side, side, stone, stone, stone, stone], details: kit(k) };
  }, [x, cz, height, deck, p]);
  return (
    <>
      <Inked geometry={parts.body} material={parts.materials} position={[x, deck / 2, cz]} />
      <Inked geometry={parts.details} material={kitToon} />
    </>
  );
}

/** The Wettsteinbrücke: a flat deck on slim grey steel girders and three piers. */
function SteelBridge({ x }: { x: number }) {
  const cz = riverZ(x), p = BRIDGE.halfWidth;
  const geometry = useMemo(() => {
    const k: Part[] = [
      { geometry: G.box, color: "#8d929e", position: [x, -0.25, cz], scale: [p * 2, 0.5, SPAN] },
      { geometry: G.box, color: "#4f6f8a", position: [x - p + 0.4, -1.05, cz], scale: [0.6, 1.1, SPAN] },
      { geometry: G.box, color: "#4f6f8a", position: [x + p - 0.4, -1.05, cz], scale: [0.6, 1.1, SPAN] }
    ];
    for (const px of [x - p + 0.1, x + p - 0.1]) k.push({ geometry: G.box, color: "#3a3e48", position: [px, 0.5, cz], scale: [0.12, 1, SPAN] });
    for (const f of [-0.25, 0, 0.25]) k.push({ geometry: G.box, color: "#b99a7c", position: [x, (RHINE.bed - 1.6) / 2, cz + f * SPAN], scale: [p * 2 - 1, -RHINE.bed - 1.6, 1.6] });
    return kit(k);
  }, [x, cz, p]);
  return <Inked geometry={geometry} material={kitToon} />;
}

/**
 * A Rhine ferry (a "Fähri"): a little wooden boat that crosses on a cable, pushed by the current.
 * It swings slowly from bank to bank.
 */
function Ferry({ x }: { x: number }) {
  const ref = useRef<THREE.Group>(null);
  const cz = riverZ(x), half = RHINE.width / 2 - 3;
  const { boat, cable } = useMemo(() => ({
    boat: kit([
      { geometry: G.box, color: "#7a4e32", position: [0, 0.25, 0], scale: [5.2, 0.6, 2] },
      { geometry: G.box, color: "#5a3a26", position: [0, 0.56, 0], scale: [5.3, 0.08, 2.1] },
      { geometry: G.box, color: PALETTE.cream, position: [0.4, 1.1, 0], scale: [2.6, 1.0, 1.6] },
      { geometry: G.box, color: "#b8352f", position: [0.4, 1.7, 0], scale: [3.0, 0.14, 1.9] },
      { geometry: G.box, color: "#3a3e48", position: [-1.4, 2.6, 0], scale: [0.06, 2.2, 0.06] }
    ]),
    cable: new THREE.BoxGeometry(0.04, 0.04, RHINE.width)
  }), []);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const t = 0.5 - 0.5 * Math.cos(clock.elapsedTime * 0.12);
    g.position.z = THREE.MathUtils.lerp(cz - half, cz + half, t);
  });
  return (
    <>
      <mesh geometry={cable} material={kitToon} position={[x - 1.4, 4.2, cz]} />
      <group ref={ref} position={[x, RHINE.water - 0.05, cz]}>
        <Inked geometry={boat} material={kitToon} />
      </group>
    </>
  );
}
