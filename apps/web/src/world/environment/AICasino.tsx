import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { CASINO } from "../layout.js";
import { G, kit, placements, type Part } from "../kit.js";
import { casinoFacade, casinoLogo, ledBand, PALETTE, type PaintedFacade } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { boxMaterials, Decal, FACE, Inked, Instanced } from "./common.js";

/**
 * AI CASINO, after Grand Casino Basel: a tall, nearly cubic block clad in red glass panels that glow
 * at night, an LED band running round it a third of the way up, the logo high on its corners, and a
 * flat canopy over the entrance. It closes the end of the street, facing west.
 */

const glass = (f: PaintedFacade, intensity: number) => toon({ map: f.map, emissiveMap: f.emissive, emissiveIntensity: intensity, halftone: false });

export function AICasino() {
  const [cx, cz] = CASINO.center;
  const { width: W, depth: D, height: H } = CASINO;
  const front = cx - D / 2;

  const parts = useMemo(() => {
    const body = boxMaterials({
      west: glass(casinoFacade("west", W, H, { red: true, door: 0.5 }), 1),
      south: glass(casinoFacade("south", D, H, { red: true }), 0.9),
      north: glass(casinoFacade("north", D, H, { red: false }), 0.35),
      east: glass(casinoFacade("east", W, H, { red: false }), 0.35),
      top: toon({ color: "#3a3d4a" })
    });
    // The LED band: one texture scrolled each frame, cut to each side's length.
    const led = ledBand("  AI CASINO  ♠  POKER TONIGHT  ♠  3 BARS  ♠  450 SLOTS  ♠  OPEN DAILY  ");
    const strip = (len: number) => {
      const t = led.clone();
      t.wrapS = THREE.RepeatWrapping;
      t.repeat.set(len / 32, 1);
      t.needsUpdate = true;
      return new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
    };
    const ledSides = { ew: strip(W), ns: strip(D) };
    const dark = new THREE.MeshBasicMaterial({ color: "#0d0a10" });
    const band = [ledSides.ew, ledSides.ew, dark, dark, ledSides.ns, ledSides.ns];

    // Canopy over the entrance: a red slab with a glowing edge, on two slim posts.
    const c = CASINO.canopy;
    const cw = c.maxZ - c.minZ, cd = c.maxX - c.minX;
    const canopy: Part[] = [
      { geometry: G.box, color: PALETTE.casinoRed, position: [(c.minX + c.maxX) / 2, c.height, 0], scale: [cd, 0.45, cw] },
      { geometry: G.box, color: "#1d1e24", position: [c.minX + 0.6, c.height / 2, c.minZ + 0.6], scale: [0.25, c.height, 0.25] },
      { geometry: G.box, color: "#1d1e24", position: [c.minX + 0.6, c.height / 2, c.maxZ - 0.6], scale: [0.25, c.height, 0.25] },
      // Plant on the roof.
      { geometry: G.box, color: "#555a68", position: [cx + 3, H + 0.9, cz + 4], scale: [6, 1.8, 4] },
      { geometry: G.box, color: "#555a68", position: [cx - 5, H + 0.6, cz - 6], scale: [3, 1.2, 3] }
    ];
    const canopyEdge = new THREE.BoxGeometry(cd + 0.06, 0.14, cw + 0.06);
    return {
      body, band, ledTextures: [ledSides.ew.map!, ledSides.ns.map!],
      bodyGeometry: new THREE.BoxGeometry(D, H, W),
      bandGeometry: new THREE.BoxGeometry(D + 0.3, CASINO.band.height, W + 0.3),
      canopy: kit(canopy), canopyEdge,
      edgeMaterial: new THREE.MeshBasicMaterial({ color: "#ffe9c2", toneMapped: false })
    };
  }, [W, D, H, cx, cz]);

  useFrame((_, dt) => { for (const t of parts.ledTextures) t.offset.x = (t.offset.x + dt * 0.06) % 1; });

  const logo = casinoLogo();
  const c = CASINO.canopy;
  return (
    <group>
      <Inked geometry={parts.bodyGeometry} material={parts.body} position={[cx, H / 2, cz]} />
      <Inked geometry={parts.bandGeometry} material={parts.band} position={[cx, CASINO.band.y + CASINO.band.height / 2, cz]} shadows={false} />
      <Inked geometry={parts.canopy} material={kitToon} />
      <mesh geometry={parts.canopyEdge} material={parts.edgeMaterial} position={[(c.minX + c.maxX) / 2, c.height - 0.18, 0]} />
      {/* The logo, high on the front-left corner of each lit face, as on the real building. */}
      <Decal map={logo} width={9} height={2.8} position={[front - 0.06, H - 2.6, cz + W / 2 - 5.5]} rotationY={FACE.west} transparent glow={1} />
      <Decal map={logo} width={9} height={2.8} position={[cx - D / 2 + 5.5, H - 2.6, cz + W / 2 + 0.06]} rotationY={FACE.south} transparent glow={1} />
      <Decal map={logo} width={5} height={1.55} position={[c.minX - 0.01 + 0.0, c.height + 0.75, 0]} rotationY={FACE.west} transparent glow={1} />
      <pointLight position={[front - 6, 5, 0]} color="#ff3346" intensity={60} distance={30} decay={1.6} />
      <Cypresses />
    </group>
  );
}

/** Slim dark cypresses along the forecourt, as in front of the real casino. */
function Cypresses() {
  const { geometry, matrices } = useMemo(() => {
    const geometry = kit([
      { geometry: G.cyl, color: "#5a3e2e", position: [0, 0.4, 0], scale: [0.18, 0.8, 0.18] },
      { geometry: G.sphere, color: "#2f5a3a", position: [0, 3, 0], scale: [1.3, 5.2, 1.3] }
    ]);
    const z = CASINO.center[1] + CASINO.width / 2 + 1.6;
    const list: [number, number, number][] = [];
    for (let x = CASINO.center[0] - CASINO.depth / 2 + 2; x < CASINO.center[0] + CASINO.depth / 2; x += 3.2) list.push([x, 0.15, z]);
    for (const zz of [-10, -7.2, 7.2, 10]) list.push([CASINO.center[0] - CASINO.depth / 2 - 2, 0.15, zz]);
    return { geometry, matrices: placements(list) };
  }, []);
  return <Instanced geometry={geometry} material={kitToon} matrices={matrices} />;
}
