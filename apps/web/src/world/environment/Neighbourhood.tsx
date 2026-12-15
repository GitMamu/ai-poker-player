import { useMemo } from "react";
import * as THREE from "three";
import { AVENUES, DREIROSEN, JOHANNITER, WIESE, wieseDistance, KLYBECK, FLUGHAFEN_ROW, POCKET_PARKS, ST_ALBAN, ST_ALBAN_ROWS, avenueRect } from "../layout.js";
import { G, kit, type Part } from "../kit.js";
import { asphalt, grass, paving } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { Inked } from "./common.js";
import { plate } from "./Ground.js";
import { rowHouses } from "./Klybeck.js";
import { WEST_BLOCKS, WEST_BLOCK_GARDENS, WEST_BLOCK_HOUSES, fillGardens, gardenHouses } from "../fill.js";

type R = { minX: number; maxX: number; minZ: number; maxZ: number };
const rect = (r: R): [number, number][] => [[r.minX, r.minZ], [r.maxX, r.minZ], [r.maxX, r.maxZ], [r.minX, r.maxZ]];
const raised = (pts: [number, number][], top: number) => { const g = plate(pts, top); g.translate(0, top, 0); return g; };
const GREENS = ["#3f7a4a", "#4f8a3c", "#2f6a44", "#5b9a4a", "#6a9a3c"];

/**
 * The neighbourhoods between the landmarks: tree-lined avenues cutting the big housing quarters
 * into blocks, neighbourhood parks (lawns, paths, old trees, a pond or a fountain, a playground,
 * benches, lamps), and the houses along the far side of Flughafenstrasse.
 */
export function Neighbourhood() {
  const m = useMemo(() => ({
    walk: toon({ map: paving([1 / 2.4, 1 / 2.4], "#c9c2b4") }),
    roadX: toon({ map: asphalt([12, 1]) }),
    roadZ: toon({ map: asphalt([1, 12]) }),
    lawn: toon({ map: grass([1 / 4, 1 / 4]) }),
    path: toon({ color: "#d8c89e" }),
    water: toon({ color: "#4a8fd0" })
  }), []);

  const ground = useMemo(() => {
    const walks: THREE.BufferGeometry[] = [], roadsX: THREE.BufferGeometry[] = [], roadsZ: THREE.BufferGeometry[] = [];
    for (const a of AVENUES) {
      const r = avenueRect(a);
      // Over the kHaus quay the street sits on top of the quay's paving, not under it.
      const Q = KLYBECK.quay, lift = r.minX < Q.maxX && Q.minX < r.maxX && r.minZ < Q.maxZ && Q.minZ < r.maxZ ? 0.16 : 0;
      walks.push(raised(rect(r), 0.02 + lift));
      const rw = a.road ?? 4, road = a.dir === "x" ? { ...r, minZ: a.at - rw, maxZ: a.at + rw } : { ...r, minX: a.at - rw, maxX: a.at + rw };
      (a.dir === "x" ? roadsX : roadsZ).push(raised(rect(road), 0.032 + lift));
    }
    const lawns = POCKET_PARKS.map((p) => raised(rect(p), 0.05));
    const paths = POCKET_PARKS.flatMap((p) => {
      const cx = (p.minX + p.maxX) / 2, cz = (p.minZ + p.maxZ) / 2;
      return [
        raised([[p.minX, p.minZ + 1.6], [p.minX + 1.6, p.minZ], [p.maxX, p.maxZ - 1.6], [p.maxX - 1.6, p.maxZ]], 0.07),
        raised(rect({ minX: p.minX, maxX: p.maxX, minZ: cz - 1.1, maxZ: cz + 1.1 }), 0.07),
        raised(rect({ minX: cx - 5, maxX: cx + 5, minZ: cz - 5, maxZ: cz + 5 }), 0.075)
      ];
    });
    const ponds = POCKET_PARKS.filter((p) => p.water === "pond").map((p) => {
      const g = new THREE.CircleGeometry(Math.min(p.maxX - p.minX, p.maxZ - p.minZ) * 0.16, 24);
      g.rotateX(-Math.PI / 2); g.translate(p.minX + (p.maxX - p.minX) * 0.27, 0.1, p.minZ + (p.maxZ - p.minZ) * 0.72);
      return g;
    });
    return { walks, roadsX, roadsZ, lawns, paths, ponds };
  }, []);

  const geo = useMemo(() => {
    const k: Part[] = [], glow: Part[] = [];
    const box = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: string, to = k) =>
      to.push({ geometry: G.box, color, position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], scale: [x1 - x0, y1 - y0, z1 - z0] });
    const leafy = (x: number, z: number, s: number, g: number) => {
      k.push({ geometry: G.cyl, color: "#6b4f38", position: [x, 1.25 * s, z], scale: [0.24 * s, 2.5 * s, 0.24 * s] });
      k.push({ geometry: G.sphere, color: GREENS[g % 5]!, position: [x, 3.4 * s, z], scale: [2.7 * s, 2.5 * s, 2.7 * s] });
      k.push({ geometry: G.sphere, color: GREENS[(g + 2) % 5]!, position: [x + 0.8 * s, 4.2 * s, z - 0.5 * s], scale: [1.7 * s, 1.6 * s, 1.7 * s] });
    };
    const lamp = (x: number, z: number) => {
      k.push({ geometry: G.cyl, color: "#2b2c33", position: [x, 2.3, z], scale: [0.11, 4.6, 0.11] });
      glow.push({ geometry: G.sphere, color: "#fff2c8", position: [x, 4.7, z], scale: [0.45, 0.45, 0.45] });
    };
    const bench = (x: number, z: number, alongX = true) => alongX ? box(x - 1.2, x + 1.2, z - 0.35, z + 0.35, 0.1, 0.55, "#8a6a4f") : box(x - 0.35, x + 0.35, z - 1.2, z + 1.2, 0.1, 0.55, "#8a6a4f");

    // The avenues: a tree every 11 m on both pavements, lamps between them, a zebra crossing now and then.
    // No street tree or lamp in another street, on a bridge or in the Wiese.
    const rects = AVENUES.map(avenueRect);
    const blocked = (x: number, z: number, own: number) =>
      rects.some((r, i) => i !== own && x > r.minX - 1.5 && x < r.maxX + 1.5 && z > r.minZ - 1.5 && z < r.maxZ + 1.5) ||
      wieseDistance(x, z) < WIESE.half + 4 ||
      [DREIROSEN, JOHANNITER].some((B) => Math.abs(z - B.z) < B.halfWidth + 2 && x > B.minX - 2 && x < B.approachX + 2);
    AVENUES.forEach((a, ai) => {
      for (let t = a.from + 5, j = 0; t < a.to - 3; t += 11, j++) {
        for (const s of [-1, 1]) {
          const [x, z] = a.dir === "x" ? [t, a.at + s * 5.6] : [a.at + s * 5.6, t];
          if (!blocked(x, z, ai)) leafy(x, z, 0.8 + ((j + ai) % 3) * 0.08, j + ai);
        }
        const [lx, lz] = a.dir === "x" ? [t + 5.5, a.at - 4.6] : [a.at - 4.6, t + 5.5];
        if (j % 2 && !blocked(lx, lz, ai)) lamp(lx, lz);
      }
    });
    // Where two streets cross: a zebra on every arm, a lamp on each corner.
    AVENUES.forEach((a) => AVENUES.forEach((b) => {
      if (a.dir !== "x" || b.dir !== "z" || b.at < a.from - 1 || b.at > a.to + 1 || a.at < b.from - 1 || a.at > b.to + 1) return;
      const x = b.at, z = a.at, ex = b.halfWidth + 1.5, ez = a.halfWidth + 1.5, Q = KLYBECK.quay;
      const y = x > Q.minX - 8 && x < Q.maxX + 8 && z > Q.minZ - 8 && z < Q.maxZ + 8 ? 0.2 : 0.036;
      for (const s of [-1, 1]) {
        if ((s < 0 ? x - ex - 3 > a.from : x + ex + 3 < a.to)) for (let q = -3.2; q < 3.3; q += 1.1) box(x + s * ex - (s > 0 ? 0 : 3), x + s * ex + (s > 0 ? 3 : 0), z + q, z + q + 0.55, y, y + 0.02, "#e8e6df");
        if ((s < 0 ? z - ez - 3 > b.from : z + ez + 3 < b.to)) for (let q = -3.2; q < 3.3; q += 1.1) box(x + q, x + q + 0.55, z + s * ez - (s > 0 ? 0 : 3), z + s * ez + (s > 0 ? 3 : 0), y, y + 0.02, "#e8e6df");
      }
      for (const [dx, dz] of [[-1, -1], [1, 1]] as const) lamp(x + dx * (b.halfWidth + 0.8), z + dz * (a.halfWidth + 0.8));
    }));

    // The parks.
    POCKET_PARKS.forEach((p, pi) => {
      const w = p.maxX - p.minX, d = p.maxZ - p.minZ, cx = (p.minX + p.maxX) / 2, cz = (p.minZ + p.maxZ) / 2;
      // Old trees round the edge, a few clumps inside.
      for (let x = p.minX + 3, j = 0; x < p.maxX - 2; x += 7.5, j++) { leafy(x, p.minZ + 2.5, 1 + (j % 3) * 0.12, j + pi); leafy(x + 3, p.maxZ - 2.5, 0.95 + (j % 2) * 0.15, j + pi + 1); }
      for (let z = p.minZ + 9, j = 0; z < p.maxZ - 7; z += 8, j++) { leafy(p.minX + 2.5, z, 1.05, j + pi + 2); leafy(p.maxX - 2.5, z + 3, 0.9, j + pi + 3); }
      for (const [u, v, s] of [[0.68, 0.25, 1.3], [0.78, 0.4, 1.1], [0.3, 0.3, 1.2]] as const) leafy(p.minX + w * u, p.minZ + d * v, s, pi + Math.round(u * 10));
      // The fountain in the middle of the round, or the pond.
      if (p.water === "fountain") {
        k.push({ geometry: G.cyl, color: "#b9b2a4", position: [cx, 0.35, cz], scale: [6, 0.6, 6] });
        k.push({ geometry: G.cyl, color: "#4a8fd0", position: [cx, 0.68, cz], scale: [5.2, 0.06, 5.2] });
        k.push({ geometry: G.cyl, color: "#b9b2a4", position: [cx, 1.3, cz], scale: [0.6, 2, 0.6] });
        glow.push({ geometry: G.cone, color: "#cfefff", position: [cx, 2.8, cz], scale: [1.4, 1.6, 1.4] });
      } else {
        const r = Math.min(w, d) * 0.16, px = p.minX + w * 0.27, pz = p.minZ + d * 0.72;
        for (let a = 0; a < 10; a++) k.push({ geometry: G.sphere, color: "#9d9a92", position: [px + Math.cos(a * 0.63) * r, 0.15, pz + Math.sin(a * 0.63) * r], scale: [0.9, 0.4, 0.9] });
        k.push({ geometry: G.box, color: "#efece4", position: [px + r * 0.3, 0.3, pz], scale: [0.9, 0.4, 0.5] });
      }
      for (const [dx, dz] of [[-7, -2], [7, 2], [2, 7], [-2, -7]] as const) bench(cx + dx, cz + dz, Math.abs(dx) < Math.abs(dz));
      // A playground in the far corner: sand, a slide, swings, a climbing frame.
      const gx = p.maxX - Math.min(10, w * 0.22), gz = p.minZ + Math.min(10, d * 0.25);
      box(gx - 5, gx + 5, gz - 4, gz + 4, 0.05, 0.12, "#d6b98a");
      box(gx - 3.6, gx - 3.4, gz - 1, gz + 1, 0.1, 2.8, "#d0243a");
      box(gx - 1.6, gx - 1.4, gz - 1, gz + 1, 0.1, 2.8, "#d0243a");
      box(gx - 3.7, gx - 1.3, gz - 1.1, gz + 1.1, 2.8, 3, "#d0243a");
      k.push({ geometry: G.box, color: "#f2c94c", position: [gx + 2.4, 0.95, gz], rotation: [0, 0, 0.45], scale: [3.8, 0.15, 1.1] });
      box(gx + 3.6, gx + 4.6, gz - 0.5, gz + 0.5, 0.1, 2.3, "#2f6b9a");
      for (const t of [-2.5, 2.5]) box(gx + t - 0.06, gx + t + 0.06, gz + 2.6, gz + 2.72, 0.1, 2.6, "#3a3e48");
      box(gx - 2.6, gx + 2.6, gz + 2.6, gz + 2.72, 2.6, 2.72, "#3a3e48");
      for (const t of [-1.2, 1.2]) box(gx + t - 0.4, gx + t + 0.4, gz + 2.5, gz + 2.8, 0.6, 0.7, "#ff9a6a");
      for (const [x, z] of [[p.minX + 1, cz + 1.8], [p.maxX - 1, cz - 1.8], [cx + 6, p.minZ + 1], [cx - 6, p.maxZ - 1]] as const) lamp(x, z);

      // Fuller: a clipped hedge round the edge (gaps where the paths come in), flower beds round
      // the middle, benches all along the cross path with people on some, picnics on the lawn,
      // more trees, and in the bigger parks a little café with umbrellas.
      const gaps = (t: number, along: "x" | "z") => along === "x" ? Math.abs(t - cx) < 3 || t < p.minX + 3 || t > p.maxX - 3 : Math.abs(t - cz) < 3 || t < p.minZ + 3 || t > p.maxZ - 3;
      for (let x = p.minX + 0.5; x < p.maxX - 0.5; x += 2) if (!gaps(x, "x")) for (const z of [p.minZ + 0.6, p.maxZ - 0.6]) box(x, x + 2, z - 0.45, z + 0.45, 0.05, 0.95, "#2f6a3c");
      for (let z = p.minZ + 0.5; z < p.maxZ - 0.5; z += 2) if (!gaps(z, "z")) for (const x of [p.minX + 0.6, p.maxX - 0.6]) box(x - 0.45, x + 0.45, z, z + 2, 0.05, 0.95, "#2f6a3c");
      const flowers = ["#ff5a7a", "#ffd23f", "#e86da0", "#f2efe6", "#ff8a3f", "#b98aff"];
      for (const [dx, dz] of [[-6.5, -6.5], [6.5, -6.5], [-6.5, 6.5], [6.5, 6.5]] as const) {
        box(cx + dx - 1.8, cx + dx + 1.8, cz + dz - 1.8, cz + dz + 1.8, 0.05, 0.3, "#6b4f38");
        for (let i = 0; i < 9; i++) k.push({ geometry: G.sphere, color: flowers[(i + pi + Math.round(dx)) % 6]!, position: [cx + dx - 1.2 + (i % 3) * 1.2, 0.45, cz + dz - 1.2 + Math.floor(i / 3) * 1.2], scale: [0.55, 0.4, 0.55] });
      }
      const shirts = ["#d0243a", "#2f6b9a", "#f2efe6", "#2b2c33", "#f2c94c", "#2f8f4e"];
      const sitter = (x: number, z: number, c: string) => {
        k.push({ geometry: G.box, color: c, position: [x, 0.75, z], scale: [0.42, 0.7, 0.32] });
        k.push({ geometry: G.sphere, color: "#e0b48a", position: [x, 1.35, z], scale: [0.34, 0.34, 0.34] });
      };
      for (let x = p.minX + 8, j = 0; x < p.maxX - 6; x += 7, j++) if (Math.abs(x - cx) > 7) for (const s of [-1, 1]) {
        bench(x, cz + s * 2.2, false);
        if ((j + (s > 0 ? 1 : 0)) % 2 === 0) sitter(x + 0.4, cz + s * 2.5, shirts[(j + pi) % 6]!);
      }
      const towel = ["#d0243a", "#f2c94c", "#2f6b9a", "#2f8f4e", "#e86da0", "#f2efe6"];
      for (let i = 0; i < Math.round((w * d) / 260); i++) {
        const x = p.minX + 5 + ((i * 37 + pi * 11) % Math.max(1, Math.floor(w - 10))), z = p.minZ + 5 + ((i * 23 + pi * 7) % Math.max(1, Math.floor(d - 10)));
        if (Math.abs(z - cz) < 3 || (Math.abs(x - cx) < 7 && Math.abs(z - cz) < 7)) continue;
        box(x - 1, x + 1, z - 0.7, z + 0.7, 0.06, 0.1, towel[i % 6]!);
        if (i % 2 === 0) sitter(x, z, shirts[(i + 2) % 6]!);
      }
      for (const [u, v, sc] of [[0.15, 0.15, 1], [0.85, 0.85, 1.1], [0.5, 0.15, 0.9], [0.15, 0.55, 1], [0.6, 0.85, 1.05], [0.88, 0.6, 0.95]] as const) leafy(p.minX + w * u, p.minZ + d * v, sc, pi + Math.round(v * 10));
      if (w * d > 2500) {
        const fx = p.minX + w * 0.72, fz = p.minZ + d * 0.78;
        box(fx - 3, fx + 3, fz - 2, fz + 2, 0, 3, "#a87c52");
        box(fx - 3.5, fx + 3.5, fz - 2.5, fz + 2.5, 3, 3.4, "#4a4f5c");
        box(fx - 2, fx + 2, fz - 2.04, fz - 2, 1.1, 2.3, "#ffe2a0", glow);
        for (let i = 0; i < 4; i++) {
          const ux = fx - 6 + i * 4, uz = fz - 6 - (i % 2) * 2;
          k.push({ geometry: G.cyl, color: "#3a3e48", position: [ux, 1.2, uz], scale: [0.06, 2.4, 0.06] });
          k.push({ geometry: G.cone, color: ["#d0243a", "#f2efe6", "#2f8f4e"][i % 3]!, position: [ux, 2.6, uz], scale: [2, 0.5, 2] });
          k.push({ geometry: G.cyl, color: "#e8e2d6", position: [ux, 0.75, uz], scale: [0.7, 0.06, 0.7] });
          sitter(ux + 0.9, uz, shirts[i % 6]!);
        }
      }
    });

    // The gardens where houses were left out: lawn, a tree or two, a hedge, sometimes a bench.
    WEST_BLOCK_GARDENS.forEach((h, i) => {
      const cx = (h.minX + h.maxX) / 2, cz = (h.minZ + h.maxZ) / 2;
      box(h.minX + 0.3, h.maxX - 0.3, h.minZ + 0.3, h.maxZ - 0.3, 0.13, 0.2, "#5b8a4a");
      leafy(cx, cz, 0.8 + (i % 3) * 0.1, i + 3);
      if (i % 3 === 0) bench(cx + 1.5, cz, true);
    });
    // Houses with a garden of their own: lawn round them, a fruit tree, a hedge along the front,
    // now and then a garden bench or a bed of flowers.
    const blooms = ["#ff5a7a", "#ffd23f", "#e86da0", "#f2efe6", "#ff8a3f"];
    gardenHouses().forEach((h, i) => {
      const g = 2.4;
      box(h.minX - g, h.maxX + g, h.minZ - g, h.maxZ + g, 0.05, 0.17, "#5b8a4a");
      leafy(h.maxX + 1.2, h.maxZ + 1, 0.9 + (i % 3) * 0.12, i + 5);
      if (i % 2) leafy(h.minX - 1.2, h.minZ - 0.8, 0.65, i + 6);
      box(h.minX - g, h.maxX + g, h.maxZ + g - 0.5, h.maxZ + g, 0.05, 0.85, "#2f6a3c");
      if (i % 3 === 0) bench(h.minX - 1.2, h.maxZ + 1.2, false);
      else for (let j = 0; j < 4; j++) k.push({ geometry: G.sphere, color: blooms[(i + j) % 5]!, position: [h.minX + 0.6 + j * 0.9, 0.3, h.maxZ + 1.2], scale: [0.5, 0.35, 0.5] });
    });
    fillGardens().forEach((h, i) => {
      box(h.minX + 0.4, h.maxX - 0.4, h.minZ + 0.4, h.maxZ - 0.4, 0.05, 0.17, "#5b8a4a");
      leafy(h.cx - 1, h.cz, 0.9 + (i % 3) * 0.12, i);
      if (i % 2) leafy(h.cx + 1.8, h.cz + 1.5, 0.75, i + 1);
      if (i % 3 === 0) box(h.minX + 0.5, h.maxX - 0.5, h.minZ + 0.4, h.minZ + 1, 0.05, 0.9, "#2f6a3c");
      if (i % 4 === 1) bench(h.cx, h.maxZ - 1.5, false);
    });
    return { props: kit(k), glow: kit(glow) };
  }, []);

  const houses = useMemo(() => {
    const k: Part[] = [];
    rowHouses(k, FLUGHAFEN_ROW);
    rowHouses(k, WEST_BLOCK_HOUSES);
    rowHouses(k, ST_ALBAN_ROWS);
    // A tree or two in every courtyard.
    WEST_BLOCKS.forEach((b, i) => {
      if (b.depth !== 10) return;
      const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
      for (const dx of i % 2 ? [-3, 3] : [0]) {
        k.push({ geometry: G.cyl, color: "#6b4f38", position: [cx + dx, 1.1, cz], scale: [0.2, 2.2, 0.2] });
        k.push({ geometry: G.sphere, color: GREENS[(i + dx) % 5 < 0 ? 0 : (i + dx) % 5]!, position: [cx + dx, 3, cz], scale: [2.4, 2.2, 2.4] });
      }
    });
    return kit(k);
  }, []);
  const courtyards = useMemo(() => WEST_BLOCKS.filter((b) => b.depth === 10).map((b) => raised(rect({ minX: b.minX + 10, maxX: b.maxX - 10, minZ: b.minZ + 10, maxZ: b.maxZ - 10 }), 0.16)), []);
  // St. Alban's old lane: cobbles, the main street carried on to the railway.
  const stAlbanLane = useMemo(() => ST_ALBAN.lanes.flatMap((l) => l.slice(1).map((b, i) => {
    const [ax, az] = l[i]!, [bx, bz] = b, len = Math.hypot(bx - ax, bz - az), h = ST_ALBAN.laneHalf;
    const nx = (-(bz - az) / len) * h, nz = ((bx - ax) / len) * h, ex = ((bx - ax) / len) * h, ez = ((bz - az) / len) * h;
    return raised([[ax - ex + nx, az - ez + nz], [bx + ex + nx, bz + ez + nz], [bx + ex - nx, bz + ez - nz], [ax - ex - nx, az - ez - nz]], 0.1 + i * 0.002);
  })), []);
  // The streets round the blocks: asphalt between them, a kerbed pavement round each block.
  const blockStreets = useMemo(() => ({
    asphalt: WEST_BLOCKS.map((b) => raised(rect({ minX: b.minX - 4, maxX: b.maxX + 4, minZ: b.minZ - 4, maxZ: b.maxZ + 4 }), 0.018)),
    pavement: WEST_BLOCKS.map((b) => raised(rect({ minX: b.minX - 2, maxX: b.maxX + 2, minZ: b.minZ - 2, maxZ: b.maxZ + 2 }), 0.13))
  }), []);
  const blockProps = useMemo(() => {
    const k: Part[] = [], glow: Part[] = [];
    WEST_BLOCKS.forEach((b, i) => {
      // A lamp at each corner of the pavement.
      for (const [x, z] of [[b.minX - 1.4, b.minZ - 1.4], [b.maxX + 1.4, b.maxZ + 1.4]] as const) {
        k.push({ geometry: G.cyl, color: "#2b2c33", position: [x, 2.3, z], scale: [0.1, 4.6, 0.1] });
        glow.push({ geometry: G.sphere, color: "#fff2c8", position: [x, 4.7, z], scale: [0.4, 0.4, 0.4] });
      }
      // Street trees on the long sides of every other full block.
      if (b.depth === 10 && i % 2 === 0) for (let x = b.minX + 4; x < b.maxX - 2; x += 8) for (const z of [b.minZ - 1.2, b.maxZ + 1.2]) {
        k.push({ geometry: G.cyl, color: "#6b4f38", position: [x, 1, z], scale: [0.16, 2, 0.16] });
        k.push({ geometry: G.sphere, color: GREENS[(i + Math.round(x)) % 5 < 0 ? 0 : (i + Math.round(x)) % 5]!, position: [x, 2.7, z], scale: [1.7, 1.6, 1.7] });
      }
      // Now and then a zebra crossing in front of the block.
      if (i % 3 === 1) for (let q = -3.4; q < 3.5; q += 1.1) k.push({ geometry: G.box, color: "#e8e6df", position: [b.minX + 6, 0.03, b.maxZ + 4 + q], scale: [3, 0.02, 0.55] });
    });
    return { props: kit(k), glow: kit(glow) };
  }, []);

  return (
    <group>
      {ground.walks.map((g, i) => <mesh key={"w" + i} geometry={g} material={m.walk} receiveShadow />)}
      {ground.roadsX.map((g, i) => <mesh key={"x" + i} geometry={g} material={m.roadX} receiveShadow />)}
      {ground.roadsZ.map((g, i) => <mesh key={"z" + i} geometry={g} material={m.roadZ} receiveShadow />)}
      {ground.lawns.map((g, i) => <mesh key={"l" + i} geometry={g} material={m.lawn} receiveShadow />)}
      {ground.paths.map((g, i) => <mesh key={"p" + i} geometry={g} material={m.path} receiveShadow />)}
      {ground.ponds.map((g, i) => <mesh key={"o" + i} geometry={g} material={m.water} receiveShadow />)}
      <Inked geometry={geo.props} material={kitToon} />
      <mesh geometry={geo.glow}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
      {blockStreets.asphalt.map((g, i) => <mesh key={"ba" + i} geometry={g} material={m.roadX} receiveShadow />)}
      {blockStreets.pavement.map((g, i) => <mesh key={"bp" + i} geometry={g} material={m.walk} receiveShadow />)}
      {stAlbanLane.map((g, i) => <mesh key={"sl" + i} geometry={g} material={m.walk} receiveShadow />)}
      {courtyards.map((g, i) => <mesh key={"c" + i} geometry={g} material={m.lawn} receiveShadow />)}
      <Inked geometry={blockProps.props} material={kitToon} />
      <mesh geometry={blockProps.glow}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
      <Inked geometry={houses} material={kitToon} />
    </group>
  );
}
