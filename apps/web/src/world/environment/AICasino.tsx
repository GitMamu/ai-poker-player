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
 * flat canopy over the entrance. It stands west of the Novartis Campus, facing west over its car park.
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
      { geometry: G.box, color: PALETTE.casinoRed, position: [(c.minX + c.maxX) / 2, c.height, cz], scale: [cd, 0.45, cw] },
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
      <mesh geometry={parts.canopyEdge} material={parts.edgeMaterial} position={[(c.minX + c.maxX) / 2, c.height - 0.18, cz]} />
      {/* The logo, high on the front-left corner of each lit face, as on the real building. */}
      <Decal map={logo} width={9} height={2.8} position={[front - 0.06, H - 2.6, cz + W / 2 - 5.5]} rotationY={FACE.west} transparent glow={1} />
      <Decal map={logo} width={9} height={2.8} position={[cx - D / 2 + 5.5, H - 2.6, cz + W / 2 + 0.06]} rotationY={FACE.south} transparent glow={1} />
      <Decal map={logo} width={5} height={1.55} position={[c.minX - 0.01, c.height + 0.75, cz]} rotationY={FACE.west} transparent glow={1} />
      <pointLight position={[front - 6, 5, cz]} color="#ff3346" intensity={60} distance={30} decay={1.6} />
      <Cypresses />
      <CarPark />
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
    for (const zz of [-10, -7.2, 7.2, 10]) list.push([CASINO.center[0] - CASINO.depth / 2 - 2, 0.15, CASINO.center[1] + zz]);
    return { geometry, matrices: placements(list) };
  }, []);
  return <Instanced geometry={geometry} material={kitToon} matrices={matrices} />;
}

/**
 * The car park on the forecourt: rows of bays with parked cars, lamps between them, lawn strips
 * with trees round the edge, and the tall sign by Flughafenstrasse.
 */
function CarPark() {
  const geo = useMemo(() => {
    const k: Part[] = [], glow: Part[] = [];
    const box = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: string, to = k) =>
      to.push({ geometry: G.box, color, position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], scale: [x1 - x0, y1 - y0, z1 - z0] });
    const F = CASINO.forecourt, front = CASINO.center[0] - CASINO.depth / 2, cz = CASINO.center[1];
    const colors = ["#d0243a", "#e6e8ea", "#2f6b9a", "#1d1e24", "#8a8f99", "#d0a230", "#3f7a4a"];
    let n = 0;
    // Two double rows of bays, cars nose to nose, leaving the walk to the door free.
    for (const x of [F.minX + 8, F.minX + 22]) for (let z = F.minZ + 4; z < F.maxZ - 4; z += 3) {
      if (Math.abs(z - cz) < 8) continue;
      for (const s of [-1, 1]) {
        box(x + s * 5 - 0.05, x + s * 5 + 0.05, z - 0.02, z + 0.02, 0.15, 0.17, "#e8e6df");
        if ((n++ * 7) % 5 === 0) continue;
        const c = colors[n % colors.length]!, x0 = x + (s < 0 ? -4.6 : 0.4);
        box(x0, x0 + 4.2, z + 0.4, z + 2.3, 0.3, 1.2, c);
        box(x0 + 1, x0 + 3.2, z + 0.55, z + 2.15, 1.2, 1.8, "#2a3c60");
      }
    }
    for (const x of [F.minX + 15]) for (let z = F.minZ + 6; z < F.maxZ - 4; z += 14) {
      if (Math.abs(z - cz) < 6) continue;
      k.push({ geometry: G.cyl, color: "#2b2c33", position: [x, 3, z], scale: [0.14, 6, 0.14] });
      glow.push({ geometry: G.box, color: "#fff2c8", position: [x, 6.1, z], scale: [1.6, 0.25, 0.5] });
    }
    // The walk from the road to the door, lit along its edges.
    box(F.minX, front - 4.5, cz - 3, cz + 3, 0.15, 0.2, "#c4b8a6");
    for (let x = F.minX + 2; x < front - 5; x += 4) for (const s of [-1, 1]) glow.push({ geometry: G.box, color: "#ff5a6a", position: [x, 0.35, cz + s * 3.2], scale: [0.3, 0.3, 0.3] });
    // Trees round the edge.
    for (let z = F.minZ + 2; z <= F.maxZ - 2; z += 6) for (const x of [F.minX + 1.5, F.maxX - 1.5]) {
      k.push({ geometry: G.cyl, color: "#6b4f38", position: [x, 1.1, z], scale: [0.2, 2.2, 0.2] });
      k.push({ geometry: G.sphere, color: "#3f7a4a", position: [x, 3, z], scale: [2.2, 2.2, 2.2] });
    }
    // The pylon sign by the road.
    const px = F.minX + 1, pz = cz - 9;
    box(px - 0.6, px + 0.6, pz - 2.2, pz + 2.2, 0, 14, "#1d1e24");
    box(px - 0.7, px + 0.7, pz - 2, pz + 2, 9, 13.6, PALETTE.casinoRed, glow);
    box(px - 0.72, px + 0.72, pz - 1.6, pz + 1.6, 4, 8, "#ffcf7a", glow);
    return { props: kit(k), glow: kit(glow) };
  }, []);
  return (
    <>
      <Inked geometry={geo.props} material={kitToon} />
      <mesh geometry={geo.glow}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
    </>
  );
}
