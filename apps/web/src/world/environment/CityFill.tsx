import { useMemo } from "react";
import * as THREE from "three";
import { cityFill, stAlbanFill, type FillHouse } from "../fill.js";
import { CITY, PLASTER, RENDER } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { Inked } from "./common.js";

const BAY = 3.2, STOREY = 3.3;
const ROOF_TILES = ["#d0683f", "#c55d3a", "#db7a48", "#bf5a3c"] as const;
const FLAT_ROOFS = ["#7d84a3", "#8a8fa8", "#8f8a9c", "#7a8299"] as const;

/**
 * One tile of facade, 4 bays by 4 storeys: white wall (tinted per house by vertex colour), dark
 * windows; and its glow map, where some of the windows are lit.
 */
function facadeTextures() {
  const size = 256, cell = size / 4;
  const make = (paint: (ctx: CanvasRenderingContext2D) => void) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    paint(canvas.getContext("2d")!);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  };
  let seed = 9;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const lit: boolean[] = Array.from({ length: 16 }, () => random() < 0.42);
  const window = (ctx: CanvasRenderingContext2D, i: number, j: number) => ctx.fillRect(i * cell + 18, j * cell + 12, cell - 36, cell - 26);
  const map = make((ctx) => {
    ctx.fillStyle = "#f4f1ea"; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "rgba(0,0,0,.07)";
    for (let j = 0; j < 4; j++) ctx.fillRect(0, j * cell + cell - 4, size, 3);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      ctx.fillStyle = "#2c3757"; window(ctx, i, j);
      ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(i * cell + 18, j * cell + 12, cell - 36, 4);
    }
  });
  const emissiveMap = make((ctx) => {
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#ffc46a";
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (lit[i * 4 + j]) window(ctx, i, j);
  });
  return { map, emissiveMap };
}

/** Mutable buffers for a merged, non-indexed mesh. */
class Builder {
  positions: number[] = [];
  uvs: number[] = [];
  colors: number[] = [];
  private color = new THREE.Color();
  tri(a: number[], b: number[], c: number[], color: string, uv?: [number[], number[], number[]]) {
    this.color.set(color).convertSRGBToLinear();
    for (const [p, i] of [[a, 0], [b, 1], [c, 2]] as const) {
      this.positions.push(p[0]!, p[1]!, p[2]!);
      const t = uv?.[i] ?? [0, 0];
      this.uvs.push(t[0]!, t[1]!);
      this.colors.push(this.color.r, this.color.g, this.color.b);
    }
  }
  /** A quad a-b-c-d, counter-clockwise seen from outside; a-b along the bottom. */
  quad(a: number[], b: number[], c: number[], d: number[], color: string, uv?: [number[], number[], number[], number[]]) {
    this.tri(a, b, c, color, uv && [uv[0], uv[1], uv[2]]);
    this.tri(a, c, d, color, uv && [uv[0], uv[2], uv[3]]);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uvs, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    g.computeVertexNormals();
    return g;
  }
}

/** Turns a house's local point (x along its front, z across it, about its centre) into the world. */
const placer = (h: FillHouse) => {
  const c = Math.cos(h.angle), s = Math.sin(h.angle);
  return ([x, y, z]: number[]) => [h.cx + x! * c - z! * s, y!, h.cz + x! * s + z! * c];
};

/** The four walls of a house, with UVs in bays and storeys so every window is the same size. */
function walls(b: Builder, h: FillHouse, color: string) {
  const T = placer(h), x0 = -h.w / 2, x1 = h.w / 2, z0 = -h.d / 2, z1 = h.d / 2, y = h.h;
  const off = Math.abs(h.cx * 0.37 + h.cz * 0.11) % 1;
  const face = (a: number[], c: number[], length: number) => {
    const u = length / (BAY * 4), v = y / (STOREY * 4);
    b.quad(T([a[0]!, 0, a[1]!]), T([c[0]!, 0, c[1]!]), T([c[0]!, y, c[1]!]), T([a[0]!, y, a[1]!]), color, [[off, 0], [off + u, 0], [off + u, v], [off, v]]);
  };
  face([x0, z1], [x1, z1], h.w);
  face([x1, z0], [x0, z0], h.w);
  face([x1, z1], [x1, z0], h.d);
  face([x0, z0], [x0, z1], h.d);
}

/** A roof: a tiled gable along the longer side (steep on the riverfront), or a flat roof. */
function roof(b: Builder, h: FillHouse, wall: string, pick: number) {
  const T = placer(h), x0 = -h.w / 2, x1 = h.w / 2, z0 = -h.d / 2, z1 = h.d / 2, y = h.h;
  if (h.roof === "flat") {
    b.quad(T([x0, y, z1]), T([x1, y, z1]), T([x1, y, z0]), T([x0, y, z0]), FLAT_ROOFS[pick % FLAT_ROOFS.length]!);
    return;
  }
  const tile = ROOF_TILES[pick % ROOF_TILES.length]!;
  const pitch = h.riverfront ? 0.7 : 0.45;
  // Riverfront houses turn their ridge along the river, eaves to the water, whatever their width.
  if (h.riverfront || x1 - x0 >= z1 - z0) {
    const r = Math.min((z1 - z0) * pitch, 7.5), top = y + r;
    b.quad(T([x0, y, z1]), T([x1, y, z1]), T([x1, top, 0]), T([x0, top, 0]), tile);
    b.quad(T([x1, y, z0]), T([x0, y, z0]), T([x0, top, 0]), T([x1, top, 0]), tile);
    b.tri(T([x1, y, z1]), T([x1, y, z0]), T([x1, top, 0]), wall);
    b.tri(T([x0, y, z0]), T([x0, y, z1]), T([x0, top, 0]), wall);
  } else {
    const r = Math.min((x1 - x0) * pitch, 6), top = y + r;
    b.quad(T([x1, y, z1]), T([x1, y, z0]), T([0, top, z0]), T([0, top, z1]), tile);
    b.quad(T([x0, y, z0]), T([x0, y, z1]), T([0, top, z1]), T([0, top, z0]), tile);
    b.tri(T([x0, y, z1]), T([x1, y, z1]), T([0, top, z1]), wall);
    b.tri(T([x1, y, z0]), T([x0, y, z0]), T([0, top, z0]), wall);
  }
}

/** The Rhine front's bright plaster: ochre, rose, sky, sage, cream, terracotta. */
const RIVERFRONT = ["#e7b25c", "#e39a8a", "#9fc3e0", "#b9cf94", "#f1dfb4", "#d9875f", "#c9a7d9", "#f0c98a"] as const;

/** The rest of Basel: hundreds of simple houses in perimeter blocks, merged into two meshes. */
export function CityFill() {
  const { wallGeometry, roofGeometry, wallMaterial } = useMemo(() => {
    const wallsB = new Builder(), roofsB = new Builder();
    for (const h of [...cityFill(), ...stAlbanFill()]) {
      // Beyond the casino (east of x = 140), no white renders: coloured blocks only.
      const palette = h.riverfront ? RIVERFRONT : h.roof === "gable" ? PLASTER : h.tint % 3 === 0 && h.minX < 140 ? RENDER : CITY;
      const color = palette[h.tint % palette.length]!;
      walls(wallsB, h, color);
      roof(roofsB, h, color, h.tint >> 3);
    }
    const { map, emissiveMap } = facadeTextures();
    return {
      wallGeometry: wallsB.build(),
      roofGeometry: roofsB.build(),
      wallMaterial: toon({ map, emissiveMap, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.9, vertexColors: true })
    };
  }, []);
  return (
    <>
      <Inked geometry={wallGeometry} material={wallMaterial} />
      <Inked geometry={roofGeometry} material={kitToon} />
    </>
  );
}
