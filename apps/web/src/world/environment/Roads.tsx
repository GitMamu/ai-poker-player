import { useMemo } from "react";
import * as THREE from "three";
import { RAILWAY, ROADS, roadHeight, ROUNDABOUT, ROUNDABOUTS, STADIUM, roadPath } from "../layout.js";
import { asphalt, grass, paving } from "../textures.js";
import { G, kit, type Part } from "../kit.js";
import { kitToon, toon } from "../toon.js";
import { Inked } from "./common.js";
import { plate } from "./Ground.js";

const KERB = 0.15;
/** How far each roundabout's exits reach round its rim: half a street's width, as an angle. */
const OPENING = Math.asin((4 + 0.3) / ROUNDABOUT.r);

/** The directions (world angle, atan2(dz, dx)) streets leave each roundabout by. */
function exits(o: (typeof ROUNDABOUTS)[number]) {
  const out = [Math.PI / 2, -Math.PI / 2];
  if (o.name !== "Aeschenplatz") out.push(0, Math.PI);
  for (const road of ROADS) {
    const [a, b] = road.points;
    if (a && b && Math.hypot(a[0] - o.x, a[1] - o.z) < 1) out.push(Math.atan2(b[1] - a[1], b[0] - a[0]));
  }
  return out.sort((p, q) => p - q);
}

const arc = (x: number, z: number, r: number, from: number, to: number, n: number): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n;
    return [x + Math.cos(a) * r, z + Math.sin(a) * r];
  });

/** A flat piece of ground of the given outline, its top at `top`. */
function raised(points: [number, number][], top: number, depth = top) {
  const g = plate(points, depth);
  g.translate(0, top, 0);
  return g;
}

const roadY = roadHeight;

/** A ribbon along a path between two offsets from its centre line, with UVs in metres / `tile`. */
function ribbon(path: [number, number][], from: number, to: number, lift: number, tile: number, keep: (x: number, z: number) => boolean, kerb = false) {
  const pos: number[] = [], uv: number[] = [];
  let run = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i]!, [bx, bz] = path[i + 1]!;
    const len = Math.hypot(bx - ax, bz - az);
    const prev = path[Math.max(0, i - 1)]!, next = path[Math.min(path.length - 1, i + 2)]!;
    // Normals at both ends, averaged with the neighbours so the ribbon bends smoothly.
    const n = (p: readonly number[], q: readonly number[]) => { const l = Math.hypot(q[0]! - p[0]!, q[1]! - p[1]!); return [-(q[1]! - p[1]!) / l, (q[0]! - p[0]!) / l]; };
    const na = n(prev, path[i + 1]!), nb = n(path[i]!, next);
    if (keep((ax + bx) / 2, (az + bz) / 2)) {
      const ya = roadY(az) + lift, yb = roadY(bz) + lift;
      const quad = (p: number[][]) => {
        for (const k of [0, 2, 1, 0, 3, 2]) { pos.push(p[k]![0]!, p[k]![1]!, p[k]![2]!); uv.push(p[k]![3]!, p[k]![4]!); }
      };
      quad([
        [ax + na[0]! * from, ya, az + na[1]! * from, from / tile, run / tile],
        [bx + nb[0]! * from, yb, bz + nb[1]! * from, from / tile, (run + len) / tile],
        [bx + nb[0]! * to, yb, bz + nb[1]! * to, to / tile, (run + len) / tile],
        [ax + na[0]! * to, ya, az + na[1]! * to, to / tile, run / tile]
      ]);
      // The kerb: a little upright face along the road edge of a pavement.
      if (kerb) {
        const e = Math.abs(from) < Math.abs(to) ? from : to;
        quad([
          [ax + na[0]! * e, ya - KERB, az + na[1]! * e, 0, run / tile],
          [bx + nb[0]! * e, yb - KERB, bz + nb[1]! * e, 0, (run + len) / tile],
          [bx + nb[0]! * e, yb, bz + nb[1]! * e, KERB / tile, (run + len) / tile],
          [ax + na[0]! * e, ya, az + na[1]! * e, KERB / tile, run / tile]
        ]);
      }
    }
    run += len;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/**
 * The roundabouts and the curving streets that join the straight ones: an asphalt ring round a
 * low green island the trams cross, a dashed lane line, and a kerbed pavement broken where each
 * street comes in; St. Jakobs-Strasse swinging from Aeschenplatz over the railway to the stadium,
 * with pavements and a dashed centre line; and the stadium's paved forecourt.
 */
export function Roads() {
  const m = useMemo(() => ({
    road: toon({ map: asphalt([1, 1]), side: THREE.DoubleSide }),
    plateRoad: toon({ map: asphalt([1 / 8, 1 / 8]) }),
    walk: toon({ map: paving([1, 1]), side: THREE.DoubleSide }),
    plateWalk: toon({ map: paving([1 / 2.4, 1 / 2.4]) }),
    forecourt: toon({ map: paving([1 / 3, 1 / 3], "#b8b2a8") }),
    island: toon({ map: grass([1 / 4, 1 / 4]) }),
    paint: toon({ color: "#e8e5dc", side: THREE.DoubleSide })
  }), []);

  const pieces = useMemo(() => {
    const R = ROUNDABOUT.r, P = ROUNDABOUT.pavement;
    const rings = ROUNDABOUTS.map((o) => {
      const ex = exits(o);
      const walks = ex.map((a, i) => {
        const b = i + 1 < ex.length ? ex[i + 1]! : ex[0]! + Math.PI * 2;
        const from = a + OPENING, to = b - OPENING, n = Math.max(3, Math.ceil((to - from) * 10));
        return raised([...arc(o.x, o.z, R + P, from, to, n), ...arc(o.x, o.z, R, to, from, n)], KERB);
      });
      const dashes: [number, number][][] = [];
      for (let i = 0; i < 28; i += 2) {
        const a = (i / 28) * Math.PI * 2, b = ((i + 1) / 28) * Math.PI * 2;
        dashes.push([...arc(o.x, o.z, R * 0.7 + 0.15, a, b, 3), ...arc(o.x, o.z, R * 0.7 - 0.15, b, a, 3)]);
      }
      return {
        key: o.name,
        disc: raised(arc(o.x, o.z, R, 0, Math.PI * 2, 48).slice(0, -1), 0.04),
        island: raised(arc(o.x, o.z, ROUNDABOUT.island, 0, Math.PI * 2, 36).slice(0, -1), 0.055),
        walks,
        dashes: dashes.map((d) => raised(d, 0.046, 0.002))
      };
    });

    const roads = ROADS.map((road) => {
      const path = roadPath(road.points, 1.5);
      const start = ROUNDABOUTS.find((o) => Math.hypot(o.x - road.points[0]![0], o.z - road.points[0]![1]) < 1);
      const clearOfRing = (x: number, z: number) => !start || Math.hypot(x - start.x, z - start.z) > R + P;
      const w = road.halfWidth, p = road.pavement;
      const dashes = (x: number, z: number) => clearOfRing(x, z) && Math.floor(Math.hypot(x - path[0]![0], z - path[0]![1]) / 3) % 2 === 0;
      return {
        key: road.name,
        surface: ribbon(path, -w, w, 0, 8, (x, z) => !start || Math.hypot(x - start.x, z - start.z) > R - 1.5),
        walks: [ribbon(path, -w - p, -w, KERB, 2.4, clearOfRing, true), ribbon(path, w, w + p, KERB, 2.4, clearOfRing, true)],
        line: ribbon(path, -0.12, 0.12, 0.012, 8, dashes)
      };
    });

    // St. Jakobs-Strasse's bridge over the railway: earth ramps either side, a deck with parapets
    // over the tracks, one pier between them.
    const bridge: Part[] = [];
    for (const road of ROADS) {
      const path = roadPath(road.points, 1.5), half = road.halfWidth + road.pavement;
      for (let i = 0; i < path.length - 1; i++) {
        const [ax, az] = path[i]!, [bx, bz] = path[i + 1]!, y = Math.min(roadY(az), roadY(bz));
        if (y < 0.4) continue;
        const len = Math.hypot(bx - ax, bz - az) + 0.05, rot: [number, number, number] = [0, -Math.atan2(bz - az, bx - ax), 0];
        const cx = (ax + bx) / 2, cz = (az + bz) / 2;
        const overRails = cz > RAILWAY.minZ - 2 && cz < RAILWAY.maxZ + 2;
        if (overRails) bridge.push({ geometry: G.box, color: "#8d8f98", position: [cx, y - 0.6, cz], rotation: rot, scale: [len, 1.2, half * 2 + 0.6] });
        else bridge.push({ geometry: G.box, color: "#9a8e80", position: [cx, y / 2 - 0.05, cz], rotation: rot, scale: [len, y, half * 2 + 0.2] });
        for (const s of [-1, 1]) {
          const nx = -(bz - az) / len, nz = (bx - ax) / len;
          bridge.push({ geometry: G.box, color: "#c9c4ba", position: [cx + nx * s * (half + 0.15), y + 0.55, cz + nz * s * (half + 0.15)], rotation: rot, scale: [len, 0.9, 0.3] });
        }
      }
      // The pier between the two main-line tracks.
      const pz = (RAILWAY.tracks[0] + RAILWAY.tracks[1]) / 2, at = path.reduce((b, p) => (Math.abs(p[1] - pz) < Math.abs(b[1] - pz) ? p : b));
      bridge.push({ geometry: G.box, color: "#8d8f98", position: [at[0], roadY(pz) / 2, pz], scale: [half * 2 - 1, roadY(pz), 1.4] });
    }

    const g = 6;
    const forecourt = raised([[STADIUM.minX - g, STADIUM.minZ - g], [STADIUM.maxX + g, STADIUM.minZ - g], [STADIUM.maxX + g, STADIUM.maxZ + g], [STADIUM.minX - g, STADIUM.maxZ + g]], KERB);
    // Each island: a stone kerb, a ring of flowers, and in the middle a little fountain on
    // Claraplatz, a tree on the others.
    for (const o of ROUNDABOUTS) {
      const I = ROUNDABOUT.island;
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        bridge.push({ geometry: G.box, color: "#b7b2a8", position: [o.x + Math.cos(a) * I, 0.18, o.z + Math.sin(a) * I], rotation: [0, -a, 0], scale: [0.4, 0.3, I * 0.36] });
        bridge.push({ geometry: G.sphere, color: ["#d96d9a", "#f2c94c", "#e8e2d6"][i % 3]!, position: [o.x + Math.cos(a) * (I - 0.8), 0.3, o.z + Math.sin(a) * (I - 0.8)], scale: [0.7, 0.4, 0.7] });
      }
      if (o.name === "Claraplatz") {
        bridge.push({ geometry: G.cyl, color: "#b7b2a8", position: [o.x, 0.3, o.z], scale: [3, 0.5, 3] });
        bridge.push({ geometry: G.cyl, color: "#5fa3d8", position: [o.x, 0.56, o.z], scale: [2.6, 0.05, 2.6] });
        bridge.push({ geometry: G.cyl, color: "#b7b2a8", position: [o.x, 1.2, o.z], scale: [0.4, 1.8, 0.4] });
        bridge.push({ geometry: G.sphere, color: "#bfe3ff", position: [o.x, 2.3, o.z], scale: [0.6, 0.8, 0.6] });
      } else {
        bridge.push({ geometry: G.cyl, color: "#6b4f38", position: [o.x, 1.4, o.z], scale: [0.3, 2.8, 0.3] });
        bridge.push({ geometry: G.sphere, color: "#3f7a4a", position: [o.x, 3.6, o.z], scale: [2.8, 2.6, 2.8] });
      }
    }
    return { rings, roads, forecourt, bridge: kit(bridge) };
  }, []);

  return (
    <group>
      {pieces.rings.map((r) => (
        <group key={r.key}>
          <mesh geometry={r.disc} material={m.plateRoad} receiveShadow />
          <mesh geometry={r.island} material={m.island} receiveShadow />
          {r.walks.map((g, i) => <mesh key={i} geometry={g} material={m.plateWalk} receiveShadow />)}
          {r.dashes.map((g, i) => <mesh key={i} geometry={g} material={m.paint} />)}
        </group>
      ))}
      {pieces.roads.map((r) => (
        <group key={r.key}>
          <mesh geometry={r.surface} material={m.road} receiveShadow />
          {r.walks.map((g, i) => <mesh key={i} geometry={g} material={m.walk} receiveShadow />)}
          <mesh geometry={r.line} material={m.paint} />
        </group>
      ))}
      <mesh geometry={pieces.forecourt} material={m.forecourt} receiveShadow />
      <Inked geometry={pieces.bridge} material={kitToon} />
    </group>
  );
}
