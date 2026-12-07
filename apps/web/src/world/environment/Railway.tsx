import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { BADISCHER, RAIL_NS, RAIL_PATHS, RAIL_STREET_BRIDGE, SBB_YARD, RHINE, PROMENADE, TRAINS, railHeight, riverZ } from "../layout.js";
import { G, kit, type Part } from "../kit.js";
import { tramPose, type TramRoute } from "../trams.js";
import { kitToon } from "../toon.js";
import { Inked } from "./common.js";

const CARS = 3, CAR = 19, GAP = 0.8;

/** A slab from its bounds and its bottom and top. */
const slab = (k: Part[], minX: number, maxX: number, minZ: number, maxZ: number, y0: number, y1: number, color: string) =>
  k.push({ geometry: G.box, color, position: [(minX + maxX) / 2, (y0 + y1) / 2, (minZ + maxZ) / 2], scale: [maxX - minX, y1 - y0, maxZ - minZ] });

/**
 * The railway north–south: a gravel bed with two tracks the length of the map, rising onto an
 * embankment and a steel truss bridge over the Rhine; the Badischer Bahnhof's platforms and
 * canopies; and two trains running up and down, stopping at the station.
 */
export function Railway() {
  const geometry = useMemo(() => {
    const k: Part[] = [];
    const { minX, maxX, minZ, maxZ, deck } = RAIL_NS;
    const cx = (minX + maxX) / 2, rz = riverZ(cx);
    const half = RHINE.width / 2 + PROMENADE;
    // The bed and rails, in 4 m pieces so they follow the embankment's rise.
    for (let z = minZ; z < maxZ; z += 4) {
      const y = railHeight(z + 2);
      const overWater = Math.abs(z + 2 - rz) < half;
      const overStreet = Math.abs(z + 2 - RAIL_STREET_BRIDGE.z) < RAIL_STREET_BRIDGE.half;
      if (overStreet) slab(k, minX + 1, maxX - 1, z, z + 4.02, y - 0.9, y + 0.08, "#5c606b");
      else if (!overWater) slab(k, minX + 2, maxX - 2, z, z + 4.02, 0, y + 0.08, y > 0.1 ? "#8a8078" : "#77717a");
      for (const t of RAIL_NS.tracks) {
        for (const off of [-0.7, 0.7]) slab(k, t + off - 0.07, t + off + 0.07, z, z + 4.02, y + 0.08, y + 0.18, "#c9ccd6");
        slab(k, t - 1.2, t + 1.2, z + 1.6, z + 2.2, y + 0.06, y + 0.12, "#5a4a40");
      }
    }
    // The bridge over the Kleinbasel street: stone abutments either side, blue girders along it.
    {
      const B = RAIL_STREET_BRIDGE, y = railHeight(B.z);
      for (const z of [B.z - B.half, B.z + B.half]) slab(k, minX + 0.5, maxX - 0.5, z - 1.2, z + 1.2, 0, y - 0.9, "#b9a58c");
      for (const x of [minX + 0.8, maxX - 0.8]) slab(k, x - 0.3, x + 0.3, B.z - B.half - 1, B.z + B.half + 1, y - 0.9, y + 1.1, "#2e5a8a");
    }
    // The bridge: a deck over the river on stone piers, and steel trusses either side.
    const b0 = rz - half - 4, b1 = rz + half + 4, len = b1 - b0;
    slab(k, minX + 1, maxX - 1, b0, b1, deck - 0.6, deck + 0.08, "#5c606b");
    for (const z of [rz - RHINE.width / 4, rz + RHINE.width / 4]) slab(k, minX + 3, maxX - 3, z - 1.5, z + 1.5, RHINE.bed, deck - 0.6, "#b9a58c");
    for (const x of [minX + 1.5, maxX - 1.5]) {
      const top = deck + 7;
      slab(k, x - 0.3, x + 0.3, b0, b1, deck, deck + 0.5, "#2e5a8a");
      slab(k, x - 0.3, x + 0.3, b0 + 4, b1 - 4, top - 0.5, top, "#2e5a8a");
      const panels = 8, w = len / panels;
      for (let i = 0; i <= panels; i++) slab(k, x - 0.25, x + 0.25, b0 + i * w - 0.25, b0 + i * w + 0.25, deck, i === 0 || i === panels ? deck + 2 : top, "#2e5a8a");
      for (let i = 1; i < panels - 1; i++) {
        const zc = b0 + (i + 0.5) * w, h = top - deck, diag = Math.hypot(w, h), a = Math.atan2(h, w);
        k.push({ geometry: G.box, color: "#2e5a8a", position: [x, deck + h / 2, zc], rotation: [(i % 2 ? 1 : -1) * a, 0, 0], scale: [0.4, 0.4, diag] });
      }
    }
    for (let i = 1; i < 8; i++) slab(k, minX + 1.5, maxX - 1.5, b0 + (i * len) / 8 - 0.2, b0 + (i * len) / 8 + 0.2, deck + 6.5, deck + 6.9, "#2e5a8a");
    // The Badischer Bahnhof's platforms, under canopies on posts, lit beneath.
    const { minZ: s0, maxZ: s1 } = BADISCHER.forecourt;
    for (const p of BADISCHER.platforms) {
      slab(k, p.minX, p.maxX, s0, s1, 0, 0.8, "#a9a4a0");
      const mx = (p.minX + p.maxX) / 2;
      for (let z = s0 + 4; z < s1; z += 10) slab(k, mx - 0.15, mx + 0.15, z - 0.15, z + 0.15, 0.8, 4.8, "#3a3e48");
      slab(k, p.minX - 0.8, p.maxX + 0.8, s0, s1, 4.8, 5.1, "#4a5060");
      for (let z = s0 + 8; z < s1; z += 10) slab(k, mx - 1, mx + 1, z, z + 0.4, 4.65, 4.8, "#fff2c8");
    }
    // Behind Basel SBB: the track field, platforms under canopies, trains standing, the Passerelle.
    {
      const Y = SBB_YARD, len = Y.maxX - Y.minX, mx = (Y.minX + Y.maxX) / 2;
      for (const pz of Y.platforms) {
        slab(k, Y.minX + 14, Y.maxX - 14, pz - 2, pz + 2, 0, 0.8, "#a9a4a0");
        slab(k, Y.minX + 18, Y.maxX - 30, pz - 2.6, pz + 2.6, 4.6, 4.9, "#4a5060");
        for (let x = Y.minX + 20; x < Y.maxX - 30; x += 12) slab(k, x - 0.15, x + 0.15, pz - 0.15, pz + 0.15, 0.8, 4.6, "#3a3e48");
        for (let x = Y.minX + 24; x < Y.maxX - 30; x += 12) slab(k, x, x + 1.6, pz - 0.4, pz + 0.4, 4.5, 4.6, "#fff2c8");
      }
      // Trains standing at the platforms: [track z, from x, to x, body, band].
      const standing: [number, number, number, string, string][] = [
        [Y.platforms[0]! + 3.6, -40, 22, "#f1f1ec", "#d0243a"],
        [Y.platforms[1]! + 3.6, 30, 112, "#d0243a", "#f1f1ec"],
        [Y.platforms[2]! - 3.6, -26, 50, "#f1f1ec", "#3a6fb0"],
        [Y.platforms[3]! + 3.6, 60, 138, "#f1f1ec", "#d0243a"]
      ];
      for (const [tz, x0, x1, body, band] of standing) {
        for (let x = x0; x < x1 - 2; x += 20) {
          const e = Math.min(x + 19.2, x1);
          slab(k, x, e, tz - 1.5, tz + 1.5, 0.4, 4.2, body);
          slab(k, x, e, tz - 1.56, tz + 1.56, 1.1, 1.5, band);
          slab(k, x + 1.5, e - 1.5, tz - 1.58, tz + 1.58, 2.3, 3.3, "#ffd58f");
        }
      }
      // The Passerelle: a glass bridge from the station hall over every track, steps down to Gundeli.
      const P = Y.passerelle, h = P.height;
      slab(k, P.x - P.halfWidth, P.x + P.halfWidth, P.minZ, P.maxZ - 6, h, h + 0.6, "#5c606b");
      slab(k, P.x - P.halfWidth, P.x + P.halfWidth, P.minZ, P.maxZ - 6, h + 0.6, h + 4, "#9cc3dc");
      slab(k, P.x - P.halfWidth - 0.3, P.x + P.halfWidth + 0.3, P.minZ, P.maxZ - 6, h + 4, h + 4.5, "#e8e2d6");
      for (let z = P.minZ + 6; z < P.maxZ - 6; z += 12) for (const dx of [-P.halfWidth + 0.5, P.halfWidth - 0.5]) slab(k, P.x + dx - 0.3, P.x + dx + 0.3, z - 0.3, z + 0.3, 0, h, "#4a4f5c");
      for (let i = 0; i < 8; i++) slab(k, P.x - P.halfWidth, P.x + P.halfWidth, P.maxZ - 6 + i * 0.75, P.maxZ - 6 + (i + 1) * 0.75, 0, h - i, "#a9a4a0");
      for (const pz of Y.platforms) slab(k, P.x - 2, P.x + 2, pz - 1.6, pz + 1.6, 0.8, h, "#4a4f5c");
      void len; void mx;
    }
    // Every ground-level track: the main line, the SBB's tracks and switch ladders, the junction.
    for (const path of RAIL_PATHS) {
      for (let i = 0; i < path.length - 1; i++) {
        const [ax, az] = path[i]!, [bx, bz] = path[i + 1]!, len = Math.hypot(bx - ax, bz - az);
        const rot: [number, number, number] = [0, -Math.atan2(bz - az, bx - ax), 0], nx = -(bz - az) / len, nz = (bx - ax) / len;
        const cx = (ax + bx) / 2, cz = (az + bz) / 2;
        k.push({ geometry: G.box, color: "#77717a", position: [cx, 0.04, cz], rotation: rot, scale: [len + 0.6, 0.08, 3.2] });
        for (const off of [-0.7, 0.7]) k.push({ geometry: G.box, color: "#c9ccd6", position: [cx + nx * off, 0.13, cz + nz * off], rotation: rot, scale: [len + 0.1, 0.1, 0.14] });
        for (let t = 1.1; t < len; t += 2.2) k.push({ geometry: G.box, color: "#5a4a40", position: [ax + ((bx - ax) * t) / len, 0.09, az + ((bz - az) * t) / len], rotation: rot, scale: [0.5, 0.06, 2.4] });
      }
    }
    return kit(k);
  }, []);

  return (
    <group>
      <Inked geometry={geometry} material={kitToon} />
      {TRAINS.map((t) => <Train key={t.name} line={t} />)}
    </group>
  );
}

/** A train of three white cars with a red band and lit windows, driven by the timetable. */
function Train({ line }: { line: TramRoute }) {
  const ref = useRef<THREE.Group>(null);
  const { body, windows } = useMemo(() => {
    const parts: Part[] = [], lit: Part[] = [];
    for (let i = 0; i < CARS; i++) {
      const x = (i - (CARS - 1) / 2) * (CAR + GAP), nose = i === 0 || i === CARS - 1;
      parts.push(
        { geometry: G.box, color: line.color, position: [x, 2.3, 0], scale: [CAR, 3.6, 3] },
        { geometry: G.box, color: "#d0243a", position: [x, 1.2, 0], scale: [CAR + 0.04, 0.4, 3.04] },
        { geometry: G.box, color: "#3a3e48", position: [x, 0.35, 0], scale: [CAR - 2, 0.5, 2.6] },
        { geometry: G.box, color: "#d9dde4", position: [x, 4.2, 0], scale: [CAR - 1, 0.2, 2.6] }
      );
      lit.push({ geometry: G.box, color: "#ffd58f", position: [x, 2.7, 0], scale: [CAR - 3, 1, 3.06] });
      if (nose) {
        const s = i === 0 ? -1 : 1;
        parts.push({ geometry: G.box, color: line.color, position: [x + s * (CAR / 2 + 0.8), 2, 0], rotation: [0, 0, s * -0.35], scale: [1.6, 3.2, 2.9] });
        lit.push({ geometry: G.box, color: "#fff3c4", position: [x + s * (CAR / 2 + 1.5), 1.2, 0], scale: [0.1, 0.35, 2] });
      }
    }
    return { body: kit(parts), windows: kit(lit) };
  }, [line.color]);
  const glow = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), []);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const p = tramPose(line, clock.elapsedTime);
    g.position.set(p.x, railHeight(p.z) + 0.18, p.z);
    g.rotation.y = p.yaw;
  });
  return (
    <group ref={ref}>
      <Inked geometry={body} material={kitToon} />
      <mesh geometry={windows} material={glow} />
    </group>
  );
}
