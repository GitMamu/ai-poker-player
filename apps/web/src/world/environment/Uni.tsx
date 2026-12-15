import { useMemo } from "react";
import { DREIROSEN, JOHANNITER, RHINE, UNI, UNI_BUILDINGS, UNI_HOF } from "../layout.js";
import { G, kit, type Part } from "../kit.js";
import { asphalt, grass, paving } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { Inked } from "./common.js";
import { plate } from "./Ground.js";

type R = { minX: number; maxX: number; minZ: number; maxZ: number };
const rect = (r: R): [number, number][] => [[r.minX, r.minZ], [r.maxX, r.minZ], [r.maxX, r.maxZ], [r.minX, r.maxZ]];
const raised = (pts: [number, number][], top: number) => { const g = plate(pts, top); g.translate(0, top, 0); return g; };
const WINDOW = "#ffd58f";

/**
 * The University of Basel's Schällemätteli campus and the University Hospital: the Biozentrum's
 * glass tower, the Department of Biomedicine, the Pharmazentrum, the campus square with lawns and
 * bikes, Spitalstrasse, and the hospital round its garden courtyard, the Hof, with Klinikum 2 and
 * its helipad.
 */
export function Uni() {
  const U = UNI;
  const m = useMemo(() => ({
    walk: toon({ map: paving([1 / 2.4, 1 / 2.4], "#c9c2b4") }),
    lawn: toon({ map: grass([1 / 4, 1 / 4]) }),
    road: toon({ map: asphalt([12, 1]) }),
    path: toon({ color: "#d8c89e" }),
    water: toon({ color: "#4a8fd0" }),
    roadZ: toon({ map: asphalt([1, 12]) })
  }), []);
  const ground = useMemo(() => ({
    walk: raised(rect(U.area), 0.012),
    // Paved aprons round every building, pavements along Spitalstrasse, the hospital's forecourt
    // and the middle of the campus square; everything else is lawn.
    aprons: [
      ...UNI_BUILDINGS.map((b) => raised(rect({ minX: b.minX - 2.5, maxX: b.maxX + 2.5, minZ: b.minZ - 2.5, maxZ: b.maxZ + 2.5 }), 0.025)),
      raised(rect({ minX: U.area.minX, maxX: U.area.maxX, minZ: U.street.z - U.street.halfWidth - 3, maxZ: U.street.z + U.street.halfWidth + 3 }), 0.02),
      raised(rect({ minX: (U.klinikum.minX + U.klinikum.maxX) / 2 - 14, maxX: (U.klinikum.minX + U.klinikum.maxX) / 2 + 14, minZ: U.street.z + U.street.halfWidth, maxZ: U.klinikum.minZ }), 0.028),
      raised(rect({ minX: U.square.minX + 52, maxX: U.square.maxX - 50, minZ: U.square.minZ, maxZ: U.square.maxZ }), 0.03),
      raised(rect({ minX: U.biozentrum.minX - 8, maxX: U.biozentrum.maxX + 8, minZ: U.biozentrum.maxZ, maxZ: U.square.maxZ }), 0.03)
    ],
    street: raised(rect({ minX: U.area.minX, maxX: U.area.maxX, minZ: U.street.z - U.street.halfWidth, maxZ: U.street.z + U.street.halfWidth }), 0.03),
    // Over the bridge and on to the street along the Kleinbasel bank.
    // From the bridge's end over the promenade and the quay to the Rheinweg's far side, on top of
    // the quay's paving: the carriageway as wide as the bridge's, pavements beside it to the Rheinweg.
    dreirosenApproach: raised(rect({ minX: DREIROSEN.maxX - 0.5, maxX: DREIROSEN.approachX, minZ: DREIROSEN.z - 5, maxZ: DREIROSEN.z + 5 }), 0.215),
    dreirosenWalks: [-1, 1].map((s) => raised(rect({ minX: DREIROSEN.maxX - 0.5, maxX: DREIROSEN.approachX - 10, minZ: s < 0 ? DREIROSEN.z - DREIROSEN.halfWidth : DREIROSEN.z + 5, maxZ: s < 0 ? DREIROSEN.z - 5 : DREIROSEN.z + DREIROSEN.halfWidth }), 0.2)),
    approach: raised(rect({ minX: JOHANNITER.maxX, maxX: JOHANNITER.approachX, minZ: JOHANNITER.z - U.street.halfWidth, maxZ: JOHANNITER.z + U.street.halfWidth }), 0.03),
    parks: [U.rheinpark, U.botanic, U.park].flatMap((r) => r === U.rheinpark
      ? [raised(rect({ ...r, maxZ: U.street.z - U.street.halfWidth - 1 }), 0.05), raised(rect({ ...r, minZ: U.street.z + U.street.halfWidth + 1 }), 0.05)]
      : [raised(rect(r), 0.05)]),
    parkPaths: [
      raised([[U.park.minX, U.park.maxZ - 3.2], [U.park.maxX, U.park.minZ + 3], [U.park.maxX, U.park.minZ + 5.4], [U.park.minX, U.park.maxZ - 0.8]], 0.08),
      raised(rect({ minX: U.botanic.minX, maxX: U.botanic.maxX, minZ: (U.botanic.minZ + U.botanic.maxZ) / 2 - 1, maxZ: (U.botanic.minZ + U.botanic.maxZ) / 2 + 1 }), 0.08),
      raised(rect({ minX: U.rheinpark.minX + 9, maxX: U.rheinpark.minX + 11, minZ: U.rheinpark.minZ, maxZ: U.rheinpark.maxZ }), 0.08),
      raised(rect({ minX: U.area.minX, maxX: U.area.maxX, minZ: U.klinikum.maxZ + 2, maxZ: U.klinikum.maxZ + 4.5 }), 0.06)
    ],
    pond: raised(rect({ minX: U.botanic.minX + 40, maxX: U.botanic.minX + 50, minZ: U.botanic.minZ + 3, maxZ: U.botanic.minZ + 11 }), 0.09),
    lawns: [
      raised(rect({ minX: U.square.minX + 2, maxX: U.square.minX + 52, minZ: U.square.minZ + 3, maxZ: U.square.maxZ - 3 }), 0.05),
      raised(rect({ minX: U.biozentrum.maxX + 8, maxX: U.square.maxX - 2, minZ: U.square.minZ + 3, maxZ: U.square.maxZ - 3 }), 0.05),
      raised(rect(UNI_HOF), 0.06)
    ],
    paths: [
      raised(rect({ minX: UNI_HOF.minX, maxX: UNI_HOF.maxX, minZ: (UNI_HOF.minZ + UNI_HOF.maxZ) / 2 - 1.2, maxZ: (UNI_HOF.minZ + UNI_HOF.maxZ) / 2 + 1.2 }), 0.08),
      raised(rect({ minX: (UNI_HOF.minX + UNI_HOF.maxX) / 2 - 1.2, maxX: (UNI_HOF.minX + UNI_HOF.maxX) / 2 + 1.2, minZ: UNI_HOF.minZ, maxZ: UNI_HOF.maxZ }), 0.08)
    ]
  }), [U]);

  const geo = useMemo(() => {
    const k: Part[] = [], glow: Part[] = [];
    const box = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: string, to = k) =>
      to.push({ geometry: G.box, color, position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], scale: [x1 - x0, y1 - y0, z1 - z0] });
    const tree = (x: number, z: number, s = 1, color = "#3f7a4a") => {
      k.push({ geometry: G.cyl, color: "#6b4f38", position: [x, 1.2 * s, z], scale: [0.22 * s, 2.4 * s, 0.22 * s] });
      k.push({ geometry: G.sphere, color, position: [x, 3.3 * s, z], scale: [2.6 * s, 2.6 * s, 2.6 * s] });
    };
    const lamp = (x: number, z: number) => {
      k.push({ geometry: G.cyl, color: "#2b2c33", position: [x, 2.3, z], scale: [0.11, 4.6, 0.11] });
      glow.push({ geometry: G.sphere, color: "#fff2c8", position: [x, 4.7, z], scale: [0.45, 0.45, 0.45] });
    };
    /** Floor bands with lit windows on the two faces the camera sees (south and west) and the others. */
    const floors = (r: R & { height: number }, step: number, glass: string, every = 3) => {
      for (let y = 1.2; y < r.height - 1; y += step) {
        box(r.minX - 0.05, r.maxX + 0.05, r.minZ - 0.05, r.maxZ + 0.05, y + step * 0.75, y + step, glass);
        for (let x = r.minX + 1; x < r.maxX - 1.5; x += 2.4) for (const z of [r.minZ - 0.07, r.maxZ + 0.07]) box(x, x + 1.6, z - 0.01, z + 0.01, y + 0.4, y + step * 0.65, Math.floor(x * 5 + y * 3) % every ? WINDOW : "#2a3c60");
        for (let z = r.minZ + 1; z < r.maxZ - 1.5; z += 2.4) for (const x of [r.minX - 0.07, r.maxX + 0.07]) box(x - 0.01, x + 0.01, z, z + 1.6, y + 0.4, y + step * 0.65, Math.floor(z * 5 + y * 3) % every ? WINDOW : "#2a3c60");
      }
    };

    // The Biozentrum: a tall tower of white floor slabs that run out past the glass like shelves,
    // every floor lit, a two-storey glass top floor; on a wide podium with the lecture halls,
    // whose glass front faces the campus square under a deep overhang and the university's name.
    {
      const B = U.biozentrum, cx = (B.minX + B.maxX) / 2;
      box(B.minX + 1, B.maxX - 1, B.minZ + 1, B.maxZ - 1, 0, B.height, "#3c5068");
      for (let y = 7.5; y < B.height - 6; y += 3.8) {
        box(B.minX - 0.6, B.maxX + 0.6, B.minZ - 0.6, B.maxZ + 0.6, y, y + 0.55, "#f2f2ee");
        for (let x = B.minX + 1.4; x < B.maxX - 1.5; x += 2.2) if (Math.floor(x * 3 + y) % 4) box(x, x + 1.8, B.maxZ - 0.98, B.maxZ - 0.94, y + 0.8, y + 3.4, WINDOW, glow);
        for (let z = B.minZ + 1.4; z < B.maxZ - 1.5; z += 2.2) if (Math.floor(z * 3 + y) % 4) box(B.minX + 0.94, B.minX + 0.98, z, z + 1.8, y + 0.8, y + 3.4, WINDOW, glow);
        for (let x = B.minX + 1; x <= B.maxX - 1; x += 4) box(x - 0.12, x + 0.12, B.maxZ - 1.05, B.maxZ - 0.95, y + 0.55, y + 3.8, "#e8ecef");
      }
      box(B.minX - 0.6, B.maxX + 0.6, B.minZ - 0.6, B.maxZ + 0.6, B.height - 6, B.height - 5.4, "#f2f2ee");
      box(B.minX + 1, B.maxX - 1, B.minZ + 1, B.maxZ - 1, B.height - 5.4, B.height, "#9cc3dc", glow);
      box(B.minX - 0.6, B.maxX + 0.6, B.minZ - 0.6, B.maxZ + 0.6, B.height, B.height + 0.8, "#f2f2ee");
      box(B.minX + 3, B.minX + 9, B.minZ + 3, B.minZ + 8, B.height + 0.8, B.height + 3, "#8d8f98");
      // The podium.
      const p0 = B.minX - 8, p1 = B.maxX + 4, pz = B.maxZ + 2.5;
      box(p0, p1, B.minZ - 2, pz, 0, 7, "#e8ecef");
      box(p0 + 0.6, p1 - 0.6, pz - 0.05, pz + 0.02, 0.6, 6, "#9cc3dc", glow);
      box(p0 - 1, p1 + 1, pz, pz + 4, 7, 7.6, "#f2f2ee");
      for (let x = p0 + 2; x < p1; x += 6) box(x - 0.15, x + 0.15, pz + 3.4, pz + 3.7, 0, 7, "#d6dde4");
      box(cx - 9, cx + 9, pz + 4.02, pz + 4.08, 7.05, 7.55, "#ffffff", glow);
      // Green roof on the podium, with a few small trees.
      box(p0 + 0.5, p1 - 0.5, B.maxZ + 0.5, pz - 0.5, 7, 7.3, "#5b8a4a");
      for (const x of [p0 + 3, p1 - 3]) {
        k.push({ geometry: G.cyl, color: "#6b4f38", position: [x, 8.2, B.maxZ + 3], scale: [0.18, 1.8, 0.18] });
        k.push({ geometry: G.sphere, color: "#4f8a3c", position: [x, 9.6, B.maxZ + 3], scale: [1.8, 1.8, 1.8] });
      }
    }
    // The Department of Biomedicine: long, white, ribbon windows.
    box(U.dbm.minX, U.dbm.maxX, U.dbm.minZ, U.dbm.maxZ, 0, U.dbm.height, "#e8ecef");
    floors(U.dbm, 3.6, "#9cc3dc");
    // The Pharmazentrum: a cube of terracotta-coloured fins.
    {
      const P = U.pharma;
      box(P.minX, P.maxX, P.minZ, P.maxZ, 0, P.height, "#b9785a");
      floors(P, 4, "#8a5440", 2);
      for (let x = P.minX + 1; x < P.maxX; x += 2) box(x, x + 0.3, P.maxZ + 0.08, P.maxZ + 0.6, 1, P.height - 1, "#c98f6a");
    }
    // The campus square: lawns, rows of trees, bike racks full of bikes, benches, lamps.
    {
      const S = U.square;
      for (let x = S.minX + 6; x < S.maxX - 3; x += 9) for (const z of [S.minZ + 2.5, S.maxZ - 2.5]) tree(x, z, 0.95);
      for (let x = S.minX + 60; x < S.maxX - 56; x += 1) {
        box(x, x + 0.08, (S.minZ + S.maxZ) / 2 - 0.9, (S.minZ + S.maxZ) / 2 + 0.9, 0.1, 0.9, ["#d0243a", "#2f6b9a", "#2b2c33", "#f2c94c"][Math.floor(x) % 4]!);
      }
      for (let x = S.minX + 10; x < S.minX + 50; x += 10) box(x, x + 2.4, (S.minZ + S.maxZ) / 2 - 0.35, (S.minZ + S.maxZ) / 2 + 0.35, 0.1, 0.55, "#8a6a4f");
      for (let x = S.minX + 8; x < S.maxX; x += 22) lamp(x, (S.minZ + S.maxZ) / 2 + 5);
    }
    // Spitalstrasse: trees along both sides.
    for (let x = U.area.minX + 6; x < U.area.maxX - 2; x += 12) for (const s of [-1, 1]) tree(x, U.street.z + s * (U.street.halfWidth + 1.8), 0.9);

    // The University Hospital: Klinikum 1 round the Hof, a pale stone building with a tiled roof,
    // the red cross over the entrance; in the Hof the Spitalgarten with paths, trees and a fountain.
    {
      const K = U.klinikum, w = K.wing;
      const wings: R[] = [
        { minX: K.minX, maxX: K.maxX, minZ: K.minZ, maxZ: K.minZ + w },
        { minX: K.minX, maxX: K.maxX, minZ: K.maxZ - w, maxZ: K.maxZ },
        { minX: K.minX, maxX: K.minX + w, minZ: K.minZ + w, maxZ: K.maxZ - w },
        { minX: K.maxX - w, maxX: K.maxX, minZ: K.minZ + w, maxZ: K.maxZ - w }
      ];
      for (const r of wings) {
        box(r.minX, r.maxX, r.minZ, r.maxZ, 0, K.height, "#e3dccb");
        floors({ ...r, height: K.height }, 3.6, "#cfc6b0");
        const along = r.maxX - r.minX > r.maxZ - r.minZ;
        k.push({ geometry: G.box, color: "#8f3b2e", position: [(r.minX + r.maxX) / 2, K.height + 1.6, (r.minZ + r.maxZ) / 2], rotation: along ? [Math.PI / 4, 0, 0] : [0, 0, Math.PI / 4], scale: along ? [r.maxX - r.minX, w / 1.5, w / 1.5] : [w / 1.5, w / 1.5, r.maxZ - r.minZ] });
      }
      // The entrance on Spitalstrasse, under a canopy with the red cross.
      const ex = (K.minX + K.maxX) / 2;
      box(ex - 8, ex + 8, K.minZ - 4, K.minZ, 4.2, 4.6, "#3a3e48");
      box(ex - 1.4, ex + 1.4, K.minZ - 0.1, K.minZ - 0.05, 6.5, 9.3, "#ffffff", glow);
      box(ex - 0.45, ex + 0.45, K.minZ - 0.14, K.minZ - 0.1, 6.8, 9, "#d0243a", glow);
      box(ex - 1.25, ex + 1.25, K.minZ - 0.14, K.minZ - 0.1, 7.45, 8.35, "#d0243a", glow);
      const H = UNI_HOF, hx = (H.minX + H.maxX) / 2, hz = (H.minZ + H.maxZ) / 2;
      for (const [x, z] of [[H.minX + 6, H.minZ + 6], [H.maxX - 6, H.minZ + 6], [H.minX + 6, H.maxZ - 6], [H.maxX - 6, H.maxZ - 6], [H.minX + 18, hz - 7], [H.maxX - 18, hz + 7], [hx - 12, H.minZ + 5], [hx + 12, H.maxZ - 5]] as const) tree(x, z, 1.15, "#3a6e44");
      k.push({ geometry: G.cyl, color: "#a8a39a", position: [hx, 0.45, hz], scale: [4, 0.8, 4] });
      k.push({ geometry: G.cyl, color: "#4a78b0", position: [hx, 0.88, hz], scale: [3.5, 0.08, 3.5] });
      for (const [dx, dz] of [[-6, -3], [6, 3], [-6, 3], [6, -3]] as const) box(hx + dx - 1.2, hx + dx + 1.2, hz + dz - 0.35, hz + dz + 0.35, 0.1, 0.55, "#8a6a4f");
    }
    // Klinikum 2: taller and modern, a helipad on the roof with its lights.
    {
      const K = U.klinikum2, cx = (K.minX + K.maxX) / 2, cz = (K.minZ + K.maxZ) / 2;
      box(K.minX, K.maxX, K.minZ, K.maxZ, 0, K.height, "#d6dde4");
      floors(K, 3.6, "#9cc3dc", 2);
      k.push({ geometry: G.cyl, color: "#4a4f5c", position: [cx, K.height + 0.3, cz], scale: [16, 0.6, 16] });
      k.push({ geometry: G.cyl, color: "#f5f2e8", position: [cx, K.height + 0.62, cz], scale: [11, 0.05, 11] });
      box(cx - 1.6, cx - 0.8, cz - 3, cz + 3, K.height + 0.64, K.height + 0.7, "#d0243a");
      box(cx + 0.8, cx + 1.6, cz - 3, cz + 3, K.height + 0.64, K.height + 0.7, "#d0243a");
      box(cx - 0.8, cx + 0.8, cz - 0.4, cz + 0.4, K.height + 0.64, K.height + 0.7, "#d0243a");
      for (let a = 0; a < 8; a++) glow.push({ geometry: G.sphere, color: "#7fff9a", position: [cx + Math.cos(a * Math.PI / 4) * 7.6, K.height + 0.8, cz + Math.sin(a * Math.PI / 4) * 7.6], scale: [0.4, 0.4, 0.4] });
      // An ambulance at the emergency door.
      box(K.maxX - 10, K.maxX - 4, K.maxZ + 2, K.maxZ + 4.4, 0.4, 2.8, "#f2f2f2");
      box(K.maxX - 10.02, K.maxX - 3.98, K.maxZ + 2.9, K.maxZ + 3.5, 1.4, 1.9, "#d0243a");
      glow.push({ geometry: G.box, color: "#4a9cff", position: [K.maxX - 8, 3, K.maxZ + 3.2], scale: [0.8, 0.25, 0.5] });
    }
    // Green roofs on the Biomedicine building and Klinikum 2, as on the real ones.
    box(U.dbm.minX + 0.6, U.dbm.maxX - 0.6, U.dbm.minZ + 0.6, U.dbm.maxZ - 0.6, U.dbm.height, U.dbm.height + 0.3, "#5b8a4a");
    for (let x = U.dbm.minX + 4; x < U.dbm.maxX - 3; x += 8) k.push({ geometry: G.sphere, color: "#4f8a3c", position: [x, U.dbm.height + 0.6, (U.dbm.minZ + U.dbm.maxZ) / 2], scale: [1.6, 0.9, 1.6] });

    const greens = ["#3f7a4a", "#4f8a3c", "#2f6a44", "#5b9a4a"];
    const leafy = (x: number, z: number, s: number, g: number) => {
      k.push({ geometry: G.cyl, color: "#6b4f38", position: [x, 1.3 * s, z], scale: [0.24 * s, 2.6 * s, 0.24 * s] });
      k.push({ geometry: G.sphere, color: greens[g % 4]!, position: [x, 3.5 * s, z], scale: [2.9 * s, 2.6 * s, 2.9 * s] });
      k.push({ geometry: G.sphere, color: greens[(g + 1) % 4]!, position: [x + 0.9 * s, 4.4 * s, z - 0.6 * s], scale: [1.8 * s, 1.7 * s, 1.8 * s] });
    };
    // St. Johanns-Park along the Rhine: old trees scattered on the lawn, a path, benches facing the water.
    {
      const R = U.rheinpark;
      for (let z = R.minZ + 5, j = 0; z < R.maxZ - 3; z += 9, j++) {
        if (Math.abs(z - U.street.z) < U.street.halfWidth + 4) continue;
        leafy(R.minX + 4 + (j % 2) * 1.5, z, 1 + (j % 3) * 0.15, j);
        if (j % 2) leafy(R.maxX - 5, z + 4, 0.85, j + 2);
        else box(R.maxX - 4, R.maxX - 3.3, z, z + 2.4, 0.05, 0.5, "#8a6a4f");
      }
      for (let z = R.minZ + 10; z < R.maxZ; z += 24) if (Math.abs(z - U.street.z) > 8) lamp(R.minX + 12, z);
    }
    // The Botanischer Garten: two glasshouses (the big Tropenhaus and a smaller one), planted beds
    // in rows, a lily pond, trees round the edge.
    {
      const B = U.botanic;
      const glass = (x0: number, x1: number, z0: number, z1: number, h: number) => {
        box(x0, x1, z0, z1, 0, 0.6, "#4a4f5c");
        box(x0 + 0.1, x1 - 0.1, z0 + 0.1, z1 - 0.1, 0.6, h * 0.65, "#cfe6f2", glow);
        k.push({ geometry: G.cyl, color: "#bcd8e6", position: [(x0 + x1) / 2, h * 0.65, (z0 + z1) / 2], rotation: [0, 0, Math.PI / 2], scale: [h * 0.7, x1 - x0 - 0.2, (z1 - z0) * 0.98] });
        for (let x = x0 + 1.5; x < x1; x += 3) box(x, x + 0.12, z1 - 0.02, z1 + 0.04, 0.6, h * 0.65, "#e8ecef");
        for (let x = x0 + 2; x < x1 - 1; x += 4) leafy(x, (z0 + z1) / 2, 0.45, Math.round(x));
      };
      glass(B.minX + 3, B.minX + 21, B.minZ + 3, B.minZ + 12, 9);
      glass(B.minX + 25, B.minX + 35, B.minZ + 4, B.minZ + 10, 6);
      const beds = ["#e86a8a", "#f2c94c", "#b98ae0", "#ff9a6a", "#6fc28a"];
      for (let x = B.minX + 3, j = 0; x < B.maxX - 4; x += 6, j++) for (const z of [B.maxZ - 10, B.maxZ - 6]) box(x, x + 4.2, z, z + 2, 0.06, 0.45, beds[(j + (z > B.maxZ - 8 ? 2 : 0)) % 5]!);
      for (let j = 0; j < 5; j++) k.push({ geometry: G.cyl, color: "#6fbf7a", position: [B.minX + 42 + (j % 3) * 3, 0.14, B.minZ + 5 + Math.floor(j / 3) * 3], scale: [0.9, 0.05, 0.9] });
      for (const [x, z, s] of [[52, 4, 1.2], [58, 9, 1], [56, 26, 1.15], [3, 26, 1.1], [40, 26, 0.9]] as const) leafy(B.minX + x, B.minZ + z, s, x);
    }
    // The park on the old Spitalgarten: big trees, a diagonal path, a playground, benches.
    {
      const P = U.park;
      for (const [x, z, s] of [[4, 4, 1.3], [12, 8, 1.1], [6, 15, 1], [22, 3.5, 1.2], [30, 22, 1.25], [40, 25, 1], [44, 14, 1.15], [36, 6, 0.9], [18, 24, 0.95]] as const) leafy(P.minX + x, P.minZ + z, s, x + z);
      const px = P.minX + 24, pz = P.minZ + 15;
      box(px - 5, px + 5, pz - 4, pz + 4, 0.05, 0.12, "#d6b98a");
      box(px - 3.5, px - 3.3, pz - 1, pz + 1, 0.1, 3, "#d0243a");
      box(px - 1.5, px - 1.3, pz - 1, pz + 1, 0.1, 3, "#d0243a");
      box(px - 3.6, px - 1.2, pz - 1.1, pz + 1.1, 3, 3.2, "#d0243a");
      k.push({ geometry: G.box, color: "#f2c94c", position: [px + 2.5, 1, pz], rotation: [0, 0, 0.5], scale: [4, 0.15, 1.1] });
      box(px + 3.6, px + 4.6, pz - 0.5, pz + 0.5, 0.1, 2.4, "#2f6b9a");
      for (const [x, z] of [[10, 20], [34, 12], [42, 4]] as const) box(P.minX + x - 1.2, P.minX + x + 1.2, P.minZ + z - 0.35, P.minZ + z + 0.35, 0.1, 0.55, "#8a6a4f");
      for (let x = P.minX + 6; x < P.maxX; x += 16) lamp(x, P.minZ + 1.5);
    }
    // Trees on the lawns round the campus's edge, in several greens and sizes.
    for (let z = U.area.minZ + 4, j = 0; z < U.botanic.minZ - 4; z += 8, j++) if (Math.abs(z - U.street.z) > U.street.halfWidth + 5) leafy(U.area.minX + 2 + (j % 2), z, 0.8 + (j % 3) * 0.15, j);
    for (let x = U.square.minX + 4, j = 0; x < U.square.maxX; x += 12, j++) leafy(x, U.area.minZ + 1.5, 0.7 + (j % 2) * 0.2, j + 1);
    for (let x = U.klinikum2.minX + 2, j = 0; x < U.rheinpark.minX - 1; x += 8, j++) leafy(x, U.klinikum2.maxZ + 6, 0.9, j + 2);
    // Trees in front of the hospital, along the path between it and the parks.
    for (let x = U.area.minX + 5; x < U.klinikum2.maxX; x += 10) leafy(x, U.klinikum.maxZ + 6.5, 0.8, Math.round(x));

    // The Johanniterbrücke: a plain concrete deck on two piers, railings, lamps, a tram crossing.
    // The Dreirosenbrücke: wider, on deep steel girders painted red, two levels, lamps, cars.
    const bridge = (J: { z: number; halfWidth: number; minX: number; maxX: number }, girder: string, deep: number, tram: boolean) => {
      const w = J.halfWidth, top = 0.45, cx = RHINE.path[8][0] + 1;
      box(J.minX, J.maxX, J.z - w, J.z + w, top - 0.5, top, "#a8a6a0");
      box(J.minX, J.maxX, J.z - w - 0.3, J.z - w + 0.2, -deep, top + 0.1, girder);
      box(J.minX, J.maxX, J.z + w - 0.2, J.z + w + 0.3, -deep, top + 0.1, girder);
      box(J.minX, J.maxX, J.z - 5, J.z + 5, top, top + 0.03, "#3a3c44");
      for (let x = J.minX + 2; x < J.maxX - 2; x += 4) box(x, x + 1.6, J.z - 0.08, J.z + 0.08, top + 0.03, top + 0.05, "#e8e6df");
      for (const s of [-1, 1]) {
        box(J.minX, J.maxX, J.z + s * (w - 0.15) - 0.05, J.z + s * (w - 0.15) + 0.05, top + 1, top + 1.08, "#3a3e48");
        for (let x = J.minX + 1; x < J.maxX; x += 2.5) box(x, x + 0.08, J.z + s * (w - 0.15) - 0.05, J.z + s * (w - 0.15) + 0.05, top, top + 1, "#3a3e48");
      }
      for (const dx of [-7, 7]) box(cx + dx - 1.2, cx + dx + 1.2, J.z - w + 0.5, J.z + w - 0.5, RHINE.bed, top - 0.5, "#9d9a92");
      for (let x = J.minX + 4; x < J.maxX; x += 12) for (const s of [-1, 1]) {
        k.push({ geometry: G.cyl, color: "#2b2c33", position: [x, top + 2.8, J.z + s * (w - 0.5)], scale: [0.12, 5.6, 0.12] });
        glow.push({ geometry: G.sphere, color: "#fff2c8", position: [x, top + 5.7, J.z + s * (w - 0.5)], scale: [0.45, 0.45, 0.45] });
      }
      if (tram) {
        box(J.minX + 14, J.minX + 30, J.z - 1.6, J.z + 1.4, top + 0.3, top + 3.2, "#3f9a4a");
        box(J.minX + 14.2, J.minX + 29.8, J.z - 1.64, J.z + 1.44, top + 1.6, top + 2.6, WINDOW, glow);
      } else {
        // The lower deck seen between the girders, and cars on top.
        box(J.minX, J.maxX, J.z - w + 0.4, J.z + w - 0.4, -deep + 0.3, -deep + 0.8, "#8d8b85");
        for (const [dx, dz, c] of [[8, -3, "#d0243a"], [20, 3, "#e8e6df"], [31, -3, "#2f6b9a"]] as const) {
          box(J.minX + dx, J.minX + dx + 4, J.z + dz - 0.9, J.z + dz + 0.9, top + 0.1, top + 1.3, c);
          box(J.minX + dx + 0.8, J.minX + dx + 3.2, J.z + dz - 0.75, J.z + dz + 0.75, top + 1.3, top + 1.8, "#1d2433");
        }
      }
    };
    bridge(JOHANNITER, "#8d8b85", 1.4, true);
    bridge(DREIROSEN, "#a8463a", 2.6, false);
    return { props: kit(k), glow: kit(glow) };
  }, [U]);

  return (
    <group>
      <mesh geometry={ground.walk} material={m.lawn} receiveShadow />
      {ground.aprons.map((g, i) => <mesh key={"a" + i} geometry={g} material={m.walk} receiveShadow />)}
      <mesh geometry={ground.street} material={m.road} receiveShadow />
      <mesh geometry={ground.approach} material={m.road} receiveShadow />
      <mesh geometry={ground.dreirosenApproach} material={m.road} receiveShadow />
      {ground.dreirosenWalks.map((g, i) => <mesh key={"dw" + i} geometry={g} material={m.walk} receiveShadow />)}
      {ground.parks.map((g, i) => <mesh key={"p" + i} geometry={g} material={m.lawn} receiveShadow />)}
      {ground.parkPaths.map((g, i) => <mesh key={"q" + i} geometry={g} material={m.path} receiveShadow />)}
      <mesh geometry={ground.pond} material={m.water} receiveShadow />
      {ground.lawns.map((g, i) => <mesh key={i} geometry={g} material={m.lawn} receiveShadow />)}
      {ground.paths.map((g, i) => <mesh key={i} geometry={g} material={m.path} receiveShadow />)}
      <Inked geometry={geo.props} material={kitToon} />
      <mesh geometry={geo.glow}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
    </group>
  );
}
