import { useMemo } from "react";
import * as THREE from "three";
import { ZOO, ZOO_ENCLOSURES, ZOO_LENGTH, zooPoint } from "../layout.js";
import { G, kit, type Part } from "../kit.js";
import { grass, paving } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { Inked } from "./common.js";
import { plate } from "./Ground.js";

type Enclosure = (typeof ZOO_ENCLOSURES)[number];
const raised = (pts: [number, number][], top: number) => { const g = plate(pts, top); g.translate(0, top, 0); return g; };

/** An ellipse's outline, turned along the zoo's line. */
const ellipse = (e: Enclosure, grow = 0, n = 40): [number, number][] =>
  Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2, u = Math.cos(t) * (e.a + grow), v = Math.sin(t) * (e.b + grow);
    return [e.x + u * Math.cos(e.angle) - v * Math.sin(e.angle), e.z + u * Math.sin(e.angle) + v * Math.cos(e.angle)];
  });
/** A point inside an enclosure, by fractions of its radii along and across. */
const inside = (e: Enclosure, fu: number, fv: number): [number, number] => {
  const u = fu * e.a, v = fv * e.b;
  return [e.x + u * Math.cos(e.angle) - v * Math.sin(e.angle), e.z + u * Math.sin(e.angle) + v * Math.cos(e.angle)];
};
const enc = (key: Enclosure["key"]) => ZOO_ENCLOSURES.find((e) => e.key === key)!;
const xz = (p: { x: number; z: number }): [number, number] => [p.x, p.z];

/** The whole zoo's outline: both edges of the valley and round caps at its ends. */
function outline(): [number, number][] {
  const left: [number, number][] = [], right: [number, number][] = [];
  for (let at = 0; at <= ZOO_LENGTH; at += 3) {
    left.push(xz(zooPoint(at, -ZOO.half)));
    right.push(xz(zooPoint(at, ZOO.half)));
  }
  const cap = (at: number, from: number): [number, number][] => {
    const c = zooPoint(at);
    return Array.from({ length: 9 }, (_, i) => { const a = c.angle + from + (i / 8) * Math.PI; return [c.x + Math.cos(a) * ZOO.half, c.z + Math.sin(a) * ZOO.half] as [number, number]; });
  };
  return [...left, ...cap(ZOO_LENGTH, -Math.PI / 2).slice(1, -1), ...right.reverse(), ...cap(0, Math.PI / 2).slice(1, -1)];
}

/** A ribbon `off` metres across the line, `w` wide, from `from` to `to` metres along, wobbling a little if `wobble`. */
function band(off: number, w: number, from: number, to: number, y: number, wobble = 0) {
  const pos: number[] = [], uv: number[] = [];
  let prev: [number, number, number, number] | null = null;
  for (let at = from; at <= to; at += 2) {
    const o = off + Math.sin(at / 11) * wobble, a = zooPoint(at, o - w / 2), b = zooPoint(at, o + w / 2);
    if (prev) {
      const q = [[prev[0], prev[1], 0, at - 2], [a.x, a.z, 0, at], [b.x, b.z, 1, at], [prev[2], prev[3], 1, at - 2]];
      for (const k of [0, 2, 1, 0, 3, 2]) { pos.push(q[k]![0]!, y, q[k]![1]!); uv.push(q[k]![2]!, q[k]![3]! / 1.6); }
    }
    prev = [a.x, a.z, b.x, b.z];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** Turns a creature's local parts (facing +x at the origin) to `turn` and puts it at x, z. */
function creature(out: Part[], x: number, z: number, turn: number, parts: Part[]) {
  const c = Math.cos(turn), s = Math.sin(turn);
  for (const p of parts) {
    const [lx, y, lz] = p.position ?? [0, 0, 0];
    const r = p.rotation ?? [0, 0, 0];
    out.push({ ...p, position: [x + lx * c - lz * s, y, z + lx * s + lz * c], rotation: [r[0], r[1] - turn, r[2]] });
  }
}

const legs = (pts: [number, number][], y: number, h: number, w: number, color: string): Part[] =>
  pts.map(([lx, lz]) => ({ geometry: G.box, color, position: [lx, y, lz], scale: [w, h, w] }));
const ELEPHANT = (s: number): Part[] => [
  { geometry: G.sphere, color: "#8d8a93", position: [0, 2.1 * s, 0], scale: [3.4 * s, 2.3 * s, 2.1 * s] },
  { geometry: G.sphere, color: "#8d8a93", position: [1.9 * s, 2.6 * s, 0], scale: [1.5 * s, 1.5 * s, 1.4 * s] },
  { geometry: G.box, color: "#6f6c76", position: [1.7 * s, 2.6 * s, 0.85 * s], scale: [0.9 * s, 1.3 * s, 0.12 * s] },
  { geometry: G.box, color: "#6f6c76", position: [1.7 * s, 2.6 * s, -0.85 * s], scale: [0.9 * s, 1.3 * s, 0.12 * s] },
  { geometry: G.cyl, color: "#8d8a93", position: [2.7 * s, 1.5 * s, 0], rotation: [0, 0, 0.25], scale: [0.35 * s, 1.9 * s, 0.35 * s] },
  ...[[1, 0.6], [1, -0.6], [-1, 0.6], [-1, -0.6]].map(([lx, lz]) => ({ geometry: G.cyl, color: "#8d8a93", position: [lx! * s, 0.75 * s, lz! * s], scale: [0.6 * s, 1.5 * s, 0.6 * s] }) as Part)
];
const GIRAFFE: Part[] = [
  { geometry: G.box, color: "#d9a441", position: [0, 2.6, 0], scale: [2.2, 1.1, 0.9] },
  { geometry: G.box, color: "#d9a441", position: [1.3, 4.1, 0], rotation: [0, 0, -0.45], scale: [0.4, 2.8, 0.4] },
  { geometry: G.box, color: "#d9a441", position: [1.95, 5.4, 0], scale: [0.9, 0.4, 0.38] },
  ...[[-0.6, 0.46], [0.2, -0.46], [0.7, 0.46]].map(([lx, lz]) => ({ geometry: G.box, color: "#8a5a2b", position: [lx!, 2.65, lz!], scale: [0.45, 0.4, 0.02] }) as Part),
  ...legs([[0.85, 0.3], [0.85, -0.3], [-0.85, 0.3], [-0.85, -0.3]], 1.05, 2.1, 0.18, "#d9a441")
];
const ZEBRA: Part[] = [
  { geometry: G.box, color: "#f1efe8", position: [0, 1.3, 0], scale: [1.8, 0.8, 0.7] },
  { geometry: G.box, color: "#f1efe8", position: [1.05, 1.75, 0], rotation: [0, 0, -0.6], scale: [0.35, 0.9, 0.3] },
  { geometry: G.box, color: "#2a2b31", position: [1.35, 1.95, 0], scale: [0.6, 0.3, 0.28] },
  ...[-0.6, -0.2, 0.2, 0.6].map((lx) => ({ geometry: G.box, color: "#2a2b31", position: [lx, 1.32, 0], scale: [0.12, 0.82, 0.72] }) as Part),
  ...legs([[0.65, 0.22], [0.65, -0.22], [-0.65, 0.22], [-0.65, -0.22]], 0.45, 0.9, 0.14, "#f1efe8")
];
const LION = (y = 0): Part[] => [
  { geometry: G.box, color: "#c9944a", position: [0, 0.8 + y, 0], scale: [1.7, 0.7, 0.7] },
  { geometry: G.sphere, color: "#7a4a22", position: [0.95, 1.15 + y, 0], scale: [0.95, 0.95, 0.95] },
  { geometry: G.sphere, color: "#c9944a", position: [1.2, 1.15 + y, 0], scale: [0.5, 0.5, 0.5] },
  ...legs([[0.6, 0.25], [0.6, -0.25], [-0.6, 0.25], [-0.6, -0.25]], 0.3 + y, 0.6, 0.18, "#c9944a")
];
const PENGUIN: Part[] = [
  { geometry: G.cyl, color: "#22242c", position: [0, 0.45, 0], scale: [0.32, 0.9, 0.32] },
  { geometry: G.box, color: "#f1efe8", position: [0.17, 0.45, 0], scale: [0.04, 0.6, 0.36] },
  { geometry: G.cone, color: "#e8902e", position: [0.3, 0.8, 0], rotation: [0, 0, -Math.PI / 2], scale: [0.06, 0.18, 0.06] }
];
const FLAMINGO: Part[] = [
  { geometry: G.cyl, color: "#d96d7f", position: [0, 0.55, 0], scale: [0.04, 1.1, 0.04] },
  { geometry: G.sphere, color: "#f08ca0", position: [0, 1.2, 0], scale: [0.7, 0.4, 0.38] },
  { geometry: G.cyl, color: "#f08ca0", position: [0.25, 1.6, 0], scale: [0.06, 0.7, 0.06] },
  { geometry: G.sphere, color: "#f08ca0", position: [0.4, 1.95, 0], scale: [0.18, 0.16, 0.16] }
];

/**
 * Zoo Basel, the Zolli: a long, narrow green valley under big old trees, the Birsig stream winding
 * down it beside the main path from the gate by the station; along its sides the flamingo pond,
 * the elephants' park and house, a savannah with giraffes and zebras, the monkey house's glass
 * dome, the lions on their rocks, a penguin pool, and a duck pond where the stream ends.
 */
export function Zoo() {
  const m = useMemo(() => ({
    lawn: toon({ map: grass([1 / 4, 1 / 4]) }),
    savannah: toon({ color: "#a9b366" }),
    sand: toon({ color: "#cdb27a" }),
    rock: toon({ color: "#9a8572" }),
    water: new THREE.MeshBasicMaterial({ color: "#3d7fc4", side: THREE.DoubleSide }),
    path: toon({ map: paving([1 / 1.6, 1 / 1.6], "#c9b99a"), side: THREE.DoubleSide })
  }), []);

  const geo = useMemo(() => {
    const ground = raised(outline(), 0.12);
    const floors = {
      savannah: raised(ellipse(enc("savannah")), 0.15),
      sand: raised(ellipse(enc("elephants")), 0.15),
      rock: raised(ellipse(enc("lions")), 0.15)
    };
    const water = [enc("flamingos"), enc("penguins"), enc("ducks")].map((e) => raised(ellipse(e, e.key === "penguins" ? -1.2 : 0), 0.17));
    const stream = band(ZOO.stream.off, 3, ZOO.stream.from, ZOO.ducks.at, 0.165, 1.4);
    const path = band(ZOO.path.off, 2.8, 0, ZOO_LENGTH - 4, 0.16);

    const k: Part[] = [];
    const post = (x: number, z: number, h: number, color: string) => k.push({ geometry: G.box, color, position: [x, h / 2 + 0.12, z], scale: [0.12, h, 0.12] });
    // The zoo's fence, along both edges of the valley.
    for (const off of [-ZOO.half + 0.4, ZOO.half - 0.4]) for (let at = 4; at < ZOO_LENGTH - 3; at += 3) {
      const a = zooPoint(at, off), b = zooPoint(at + 3, off);
      post(a.x, a.z, 1.8, "#2f4a3a");
      k.push({ geometry: G.box, color: "#2f4a3a", position: [(a.x + b.x) / 2, 1.65, (a.z + b.z) / 2], rotation: [0, -Math.atan2(b.z - a.z, b.x - a.x), 0], scale: [3, 0.1, 0.08] });
    }
    // Low fences round the land enclosures; stone rims round the pools.
    for (const e of ZOO_ENCLOSURES) {
      const wet = e.key === "flamingos" || e.key === "penguins" || e.key === "ducks";
      for (const [x, z] of ellipse(e, 0.6, 36)) post(x, z, wet ? 0.35 : 1.2, wet ? "#d9d2c4" : "#7a6a52");
    }
    // The gate at the station end: two stone pillars, a green beam with the name lit.
    {
      const g = zooPoint(0), c = Math.cos(g.angle), s = Math.sin(g.angle);
      for (const d of [-5, 5]) k.push({ geometry: G.box, color: "#b9a58c", position: [g.x - s * d, 2.2, g.z + c * d], scale: [1.4, 4.4, 1.4] });
      k.push({ geometry: G.box, color: "#2f6b4f", position: [g.x, 4.7, g.z], rotation: [0, -g.angle + Math.PI / 2, 0], scale: [11.4, 1.2, 0.8] });
      k.push({ geometry: G.box, color: "#ffd58f", position: [g.x - c * 0.45, 4.7, g.z - s * 0.45], rotation: [0, -g.angle + Math.PI / 2, 0], scale: [8, 0.55, 0.05] });
    }
    // The elephant house: a sandstone hall under a green, rounded roof.
    {
      const H = ZOO.elephantHouse, p = zooPoint(H.at, H.off), rot: [number, number, number] = [0, -p.angle, 0];
      k.push({ geometry: G.box, color: "#c9b48e", position: [p.x, H.height / 2, p.z], rotation: rot, scale: [H.w, H.height, H.d] });
      k.push({ geometry: G.sphere, color: "#5f8a5a", position: [p.x, H.height, p.z], rotation: rot, scale: [H.w + 1, 4.5, H.d + 1] });
    }
    // The monkey house: a glass dome on a low ring wall, with ribs.
    {
      const H = ZOO.monkeys, p = zooPoint(H.at, H.off);
      k.push({ geometry: G.cyl, color: "#b9a58c", position: [p.x, 1, p.z], scale: [H.w, 2, H.w] });
      k.push({ geometry: G.sphere, color: "#9cd0c4", position: [p.x, 2, p.z], scale: [H.w - 0.4, H.height * 1.4, H.w - 0.4] });
      for (let i = 0; i < 6; i++) k.push({ geometry: G.box, color: "#4a4f5c", position: [p.x, 2 + H.height * 0.35, p.z], rotation: [0, (i / 6) * Math.PI, 0], scale: [H.w - 0.2, 0.15, 0.15] });
    }
    // The lions' rocks, a lion on top and one below.
    {
      const e = enc("lions");
      for (const [fu, fv, h] of [[-0.4, -0.2, 3.2], [0.1, 0.3, 2.2], [0.5, -0.3, 1.6]] as const) {
        const [x, z] = inside(e, fu, fv);
        k.push({ geometry: G.box, color: "#8a7564", position: [x, h / 2 + 0.15, z], rotation: [0, fu * 2, 0.08], scale: [4.4, h, 3.4] });
      }
      const [lx, lz] = inside(e, -0.4, -0.2), [mx, mz] = inside(e, 0.45, 0.4);
      creature(k, lx, lz, e.angle + 2.2, LION(3.35));
      creature(k, mx, mz, e.angle - 0.6, LION());
    }
    // The animals.
    {
      const e = enc("elephants");
      for (const [fu, fv, t, s] of [[-0.45, -0.2, 0.3, 1], [0.15, 0.3, 2.6, 1], [0.5, -0.3, -0.8, 0.6]] as const) { const [x, z] = inside(e, fu, fv); creature(k, x, z, e.angle + t, ELEPHANT(s)); }
      const sv = enc("savannah");
      for (const [fu, fv, t] of [[-0.6, -0.2, 0.2], [-0.2, 0.35, 2.8], [0.3, -0.3, -1.2]] as const) { const [x, z] = inside(sv, fu, fv); creature(k, x, z, sv.angle + t, GIRAFFE); }
      for (const [fu, fv, t] of [[0.55, 0.25, 1.4], [0.7, -0.05, 1.2], [0.05, 0.05, -2.4], [0.45, -0.45, 0.6]] as const) { const [x, z] = inside(sv, fu, fv); creature(k, x, z, sv.angle + t, ZEBRA); }
      const fl = enc("flamingos");
      for (let i = 0; i < 18; i++) { const a = i * 2.39996, r = 0.2 + (i % 5) * 0.15; const [x, z] = inside(fl, Math.cos(a) * r, Math.sin(a) * r); creature(k, x, z, a + 1, FLAMINGO); }
      const pg = enc("penguins");
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; const [x, z] = inside(pg, Math.cos(a) * 1.05, Math.sin(a) * 1.05); creature(k, x, z, a + Math.PI, PENGUIN); }
      const dk = enc("ducks");
      for (let i = 0; i < 7; i++) { const [x, z] = inside(dk, Math.cos(i * 1.7) * 0.55, Math.sin(i * 1.7) * 0.5); k.push({ geometry: G.sphere, color: i % 2 ? "#f3eee0" : "#4f6b3a", position: [x, 0.35, z], scale: [0.45, 0.3, 0.3] }); }
    }
    // Small wooden footbridges over the stream, and benches along the path.
    for (const at of [60, 160, 260]) {
      const p = zooPoint(at, ZOO.stream.off);
      k.push({ geometry: G.box, color: "#8a6a4a", position: [p.x, 0.4, p.z], rotation: [0, -p.angle + Math.PI / 2, 0], scale: [6, 0.25, 2.2] });
    }
    for (let at = 20; at < ZOO_LENGTH - 10; at += 24) {
      const p = zooPoint(at, ZOO.path.off - 2.2);
      k.push({ geometry: G.box, color: "#6b4f38", position: [p.x, 0.5, p.z], rotation: [0, -p.angle, 0], scale: [1.8, 0.12, 0.5] });
    }
    return { ground, floors, water, stream, path, props: kit(k) };
  }, []);

  return (
    <group>
      <mesh geometry={geo.ground} material={m.lawn} receiveShadow />
      <mesh geometry={geo.floors.savannah} material={m.savannah} receiveShadow />
      <mesh geometry={geo.floors.sand} material={m.sand} receiveShadow />
      <mesh geometry={geo.floors.rock} material={m.rock} receiveShadow />
      {geo.water.map((g, i) => <mesh key={i} geometry={g} material={m.water} />)}
      <mesh geometry={geo.stream} material={m.water} />
      <mesh geometry={geo.path} material={m.path} receiveShadow />
      <Inked geometry={geo.props} material={kitToon} />
    </group>
  );
}
