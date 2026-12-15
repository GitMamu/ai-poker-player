import { useMemo } from "react";
import * as THREE from "three";
import { BACK_ROWS, STREET_ROWS, type Building, CLARA, CLARA_ROWS } from "../layout.js";
import { G, kit, type Part } from "../kit.js";
import { awning, CITY, modernFacade, oldTownFacade, PALETTE, PLASTER, RENDER, roofTiles, signBoard, type PaintedFacade } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { boxMaterials, Decal, Inked } from "./common.js";

const facadeMaterial = (f: PaintedFacade) => toon({ map: f.map, emissiveMap: f.emissive, emissiveIntensity: 1.15 });

/** A gabled roof running along x: two tiled slopes and two plaster gable ends. Group 0 = tiles, 1 = gables. */
function gableRoof(w: number, d: number, rise: number, overhang = 0.45) {
  const x0 = -w / 2 - 0.25, x1 = w / 2 + 0.25, D = d / 2 + overhang;
  const R = rise, hw = w / 2;
  const slope = Math.hypot(D, R);
  const p: number[] = [], uv: number[] = [];
  const tri = (a: number[], b: number[], c: number[], ua: number[], ub: number[], uc: number[]) => { p.push(...a, ...b, ...c); uv.push(...ua, ...ub, ...uc); };
  // North slope (−z) and south slope (+z); u along x, v up the slope, in metres.
  tri([x0, 0, -D], [x0, R, 0], [x1, 0, -D], [x0, 0], [x0, slope], [x1, 0]);
  tri([x1, 0, -D], [x0, R, 0], [x1, R, 0], [x1, 0], [x0, slope], [x1, slope]);
  tri([x0, 0, D], [x1, 0, D], [x0, R, 0], [-x0, 0], [-x1, 0], [-x0, slope]);
  tri([x1, 0, D], [x1, R, 0], [x0, R, 0], [-x1, 0], [-x1, slope], [-x0, slope]);
  // Gable ends: a pentagon up to the underside of the eaves, so no slit shows under the roof.
  const g0 = R * overhang / D, hz = d / 2;
  const gable = (x: number, flip: boolean) => {
    const pt = (z: number, y: number) => [x, y, flip ? -z : z];
    const A = pt(-hz, 0), B = pt(-hz, g0), C = pt(0, R), Dp = pt(hz, g0), E = pt(hz, 0);
    const u = (q: number[]) => [(flip ? -q[2]! : q[2]!) / d + 0.5, q[1]! / R];
    for (const [a, b, c] of [[A, C, E], [A, B, C], [C, Dp, E]] as const) tri(a, b, c, u(a), u(b), u(c));
  };
  gable(hw, false);
  gable(-hw, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  g.addGroup(0, 12, 0);
  g.addGroup(12, 18, 1);
  return g;
}

const tileMaterial = toon({ map: roofTiles([1 / 2.2, 1 / 2.2]) });
const flatRoof = toon({ color: "#5d6170" });

function OldTownHouse({ b, seed }: { b: Building; seed: number }) {
  const floors = Math.max(2, Math.round(b.h / 3.3));
  const color = PLASTER[seed % PLASTER.length]!;
  const parts = useMemo(() => {
    const front = facadeMaterial(oldTownFacade(seed, color, b.w, b.h, floors, { shop: !!b.shop }));
    const back = facadeMaterial(oldTownFacade(seed + 50, color, b.w, b.h, floors));
    const side = facadeMaterial(oldTownFacade(seed + 90, color, b.d, b.h, floors, { side: true }));
    const faces = b.front === "south" ? { south: front, north: back } : { south: back, north: front };
    const rise = b.d * 0.36;
    const plaster = toon({ color });
    // Dormers on the street-side slope, and a chimney on the ridge.
    const sign = b.front === "south" ? 1 : -1;
    const dormers: Part[] = [];
    const count = Math.max(1, Math.floor(b.w / 4.2));
    for (let i = 0; i < count; i++) {
      const x = -b.w / 2 + (i + 0.5) * (b.w / count);
      const z = sign * (b.d / 2 - 2.1), y = rise * (1 - (b.d / 2 - 1.0) / (b.d / 2 + 0.45)); // roof height under the dormer's front
      dormers.push(
        { geometry: G.box, color, position: [x, y + 0.75, z], scale: [1.6, 1.6, 2.2] },
        { geometry: G.box, color: "#ffcf7a", position: [x, y + 0.75, z + sign * 1.11], scale: [0.8, 0.9, 0.02] },
        { geometry: G.box, color: PALETTE.tile, position: [x - 0.45, y + 1.75, z], rotation: [0, 0, 0.75], scale: [1.25, 0.14, 2.4] },
        { geometry: G.box, color: PALETTE.tile, position: [x + 0.45, y + 1.75, z], rotation: [0, 0, -0.75], scale: [1.25, 0.14, 2.4] }
      );
    }
    dormers.push({ geometry: G.box, color: "#a8584a", position: [b.w / 2 - 1.4, rise * 0.75 + 0.6, -sign * 1.2], scale: [0.8, 2.2, 0.8] });
    return {
      body: boxMaterials({ east: side, west: side, top: flatRoof, ...faces }),
      roof: [tileMaterial, plaster],
      roofGeometry: gableRoof(b.w, b.d, rise),
      bodyGeometry: new THREE.BoxGeometry(b.w, b.h, b.d),
      dormers: kit(dormers)
    };
  }, [b, seed, color, floors]);
  return (
    <group position={[b.x, 0, b.z]}>
      <Inked geometry={parts.bodyGeometry} material={parts.body} position={[0, b.h / 2, 0]} />
      <Inked geometry={parts.roofGeometry} material={parts.roof} position={[0, b.h, 0]} />
      <Inked geometry={parts.dormers} material={kitToon} position={[0, b.h, 0]} />
      {b.shop && <Shopfront b={b} seed={seed} />}
    </group>
  );
}

function ModernBlock({ b, seed }: { b: Building; seed: number }) {
  const floors = Math.max(2, Math.round(b.h / 3.1));
  const plain = b.style === 2;
  const color = plain ? CITY[seed % CITY.length]! : RENDER[seed % RENDER.length]!;
  const parts = useMemo(() => {
    const front = facadeMaterial(modernFacade(seed, color, b.w, b.h, floors, { shop: !!b.shop }));
    const back = facadeMaterial(modernFacade(seed + 50, color, b.w, b.h, floors));
    const side = facadeMaterial(modernFacade(seed + 90, color, b.d, b.h, floors, { side: true }));
    const faces = b.front === "south" ? { south: front, north: back } : { south: back, north: front };
    const sign = b.front === "south" ? 1 : -1;
    const fz = sign * (b.d / 2);
    const bays = Math.max(2, Math.round(b.w / 2.4)), bayW = b.w / bays, floorH = b.h / floors;
    const extras: Part[] = [];
    // Balconies with glass rails on the two outer bays of every upper floor.
    if (!plain) for (let f = 1; f < floors; f++) for (const bay of [0, bays - 1]) {
      const x = -b.w / 2 + (bay + 0.5) * bayW, y = f * floorH + 0.1;
      extras.push(
        { geometry: G.box, color: "#c9ccd3", position: [x, y, fz + sign * 0.6], scale: [bayW * 0.9, 0.18, 1.2] },
        { geometry: G.box, color: "#8fb3cf", position: [x, y + 0.55, fz + sign * 1.18], scale: [bayW * 0.9, 0.9, 0.06] }
      );
    }
    // Parapet, solar panels and a plant room on the roof.
    const top = b.h;
    extras.push(
      { geometry: G.box, color, position: [0, top + 0.35, b.d / 2 - 0.15], scale: [b.w, 0.7, 0.3] },
      { geometry: G.box, color, position: [0, top + 0.35, -b.d / 2 + 0.15], scale: [b.w, 0.7, 0.3] },
      { geometry: G.box, color, position: [b.w / 2 - 0.15, top + 0.35, 0], scale: [0.3, 0.7, b.d] },
      { geometry: G.box, color, position: [-b.w / 2 + 0.15, top + 0.35, 0], scale: [0.3, 0.7, b.d] },
      { geometry: G.box, color: "#9aa0ad", position: [b.w * 0.22, top + 0.8, -sign * b.d * 0.2], scale: [2.2, 1.6, 1.8] }
    );
    if (!plain) for (let i = 0; i < 3; i++) extras.push({ geometry: G.box, color: "#2e4a8a", position: [-b.w * 0.28 + i * 1.6, top + 0.5, sign * b.d * 0.15], rotation: [sign * -0.5, 0, 0], scale: [1.4, 0.08, 2.2] });
    return {
      body: boxMaterials({ east: side, west: side, top: flatRoof, ...faces }),
      bodyGeometry: new THREE.BoxGeometry(b.w, b.h, b.d),
      extras: kit(extras)
    };
  }, [b, seed, color, floors, plain]);
  return (
    <group position={[b.x, 0, b.z]}>
      <Inked geometry={parts.bodyGeometry} material={parts.body} position={[0, b.h / 2, 0]} />
      <Inked geometry={parts.extras} material={kitToon} />
      {b.shop && <Shopfront b={b} seed={seed} />}
    </group>
  );
}

const AWNINGS = [["#b8352f", "#f1e6c8"], ["#2f6e8f", "#f1e6c8"], ["#3d6e4c", "#f1e6c8"], ["#c98b2a", "#2a2230"]] as const;

/** Sign board above the shop window, and a striped awning. */
function Shopfront({ b, seed }: { b: Building; seed: number }) {
  const sign = b.front === "south" ? 1 : -1;
  const z = sign * (b.d / 2);
  const [a, c] = AWNINGS[seed % AWNINGS.length]!;
  const parts = useMemo(() => {
    const geometry = new THREE.BoxGeometry(Math.min(b.w - 1.6, 6.5), 0.12, 1.5);
    const stripes = toon({ map: awning(a, c) });
    const plain = toon({ color: a });
    return { geometry, materials: [plain, plain, stripes, plain, plain, plain] };
  }, [b.w, a, c]);
  const width = Math.min(b.w - 1.6, 6.5);
  return (
    <group>
      <Inked geometry={parts.geometry} material={parts.materials} position={[0, 3.05, z + sign * 0.72]} rotation={[sign * 0.3, 0, 0]} />
      <Decal map={signBoard(b.shop!, a, c)} width={width * 0.8} height={0.8} position={[0, 3.85, z + sign * 0.03]} rotationY={sign > 0 ? 0 : Math.PI} glow={0.9} />
    </group>
  );
}

export function Houses() {
  return (
    <group>
      {[...STREET_ROWS, ...BACK_ROWS].map((b, i) => b.style === 0
        ? <OldTownHouse key={i} b={b} seed={i * 7 + 3} />
        : <ModernBlock key={i} b={b} seed={i * 7 + 3} />)}
      {/* Clarastrasse's shops, laid out along the street and turned to run north from Claraplatz. */}
      <group position={[CLARA.x, 0, CLARA.from]} rotation={[0, Math.PI / 2, 0]}>
        {CLARA_ROWS.map((b, i) => b.style === 0
          ? <OldTownHouse key={i} b={b} seed={i * 11 + 5} />
          : <ModernBlock key={i} b={b} seed={i * 11 + 5} />)}
      </group>
    </group>
  );
}
