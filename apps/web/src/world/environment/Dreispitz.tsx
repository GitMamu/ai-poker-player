import { useMemo } from "react";
import { DREISPITZ, FHMM } from "../layout.js";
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
 * The Dreispitz: the freight railway with a train of wagons, Oslo- and Florenz-Strasse, the FHNW
 * campus's Freilager-Platz, the Schaulager with its screens, Helsinki Dreispitz, BIG's Transitlager
 * with its zig-zag flats, Kunsthaus Baselland under its sheds, and warehouses with loading docks.
 */
export function Dreispitz() {
  const m = useMemo(() => ({
    yard: toon({ map: paving([1 / 5, 1 / 5], "#9d9a92") }),
    platz: toon({ map: paving([1 / 2.4, 1 / 2.4], "#cfc5b2") }),
    lawn: toon({ map: grass([1 / 4, 1 / 4]) }),
    road: toon({ map: asphalt([1, 12]) }),
    roadX: toon({ map: asphalt([12, 1]) }),
    gravel: toon({ color: "#6d6660" })
  }), []);

  const D = DREISPITZ, A = D.area;
  const ground = useMemo(() => ({
    yard: raised(rect(A), 0.012),
    platz: raised(rect(D.platz), 0.05),
    lawn: raised(rect({ minX: FHMM.plaza.minX, maxX: FHMM.plaza.maxX, minZ: FHMM.low.maxZ, maxZ: D.platz.minZ }), 0.04),
    oslo: raised(rect({ minX: D.oslo.x - D.oslo.halfWidth, maxX: D.oslo.x + D.oslo.halfWidth, minZ: A.minZ, maxZ: A.maxZ }), 0.03),
    florenz: raised(rect({ minX: A.minX, maxX: A.maxX, minZ: D.florenz.z - D.florenz.halfWidth, maxZ: D.florenz.z + D.florenz.halfWidth }), 0.035),
    link: raised(rect({ minX: D.link.minX, maxX: D.link.maxX, minZ: D.link.z - D.link.halfWidth, maxZ: D.link.z + D.link.halfWidth }), 0.03),
    verges: [
      raised(rect({ minX: D.link.minX, maxX: D.link.maxX, minZ: D.link.z + D.link.halfWidth + 0.6, maxZ: D.area.minZ }), 0.04),
      raised(rect(D.verge), 0.045)
    ],
    rail: raised(rect({ minX: D.rail.minX, maxX: D.rail.maxX, minZ: D.rail.tracks[0] - 3.5, maxZ: D.rail.tracks[1] + 3.5 }), 0.04)
  }), [A, D]);

  const geo = useMemo(() => {
    const k: Part[] = [], glow: Part[] = [];
    const box = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: string, to = k) =>
      to.push({ geometry: G.box, color, position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], scale: [x1 - x0, y1 - y0, z1 - z0] });
    const tree = (x: number, z: number, s = 1) => {
      k.push({ geometry: G.cyl, color: "#6b4f38", position: [x, 1.2 * s, z], scale: [0.22 * s, 2.4 * s, 0.22 * s] });
      k.push({ geometry: G.sphere, color: "#3f7a4a", position: [x, 3.3 * s, z], scale: [2.6 * s, 2.6 * s, 2.6 * s] });
    };
    const lamp = (x: number, z: number) => {
      k.push({ geometry: G.cyl, color: "#2b2c33", position: [x, 2.4, z], scale: [0.12, 4.8, 0.12] });
      glow.push({ geometry: G.sphere, color: "#fff2c8", position: [x, 4.9, z], scale: [0.45, 0.45, 0.45] });
    };
    /** Lit windows in rows on a face: along x at z, or along z at x. */
    const windowsX = (x0: number, x1: number, z: number, y0: number, y1: number, step: number, every = 3) => {
      for (let y = y0; y < y1 - 1; y += step) for (let x = x0 + 1; x < x1 - 1.5; x += 2.6) box(x, x + 1.5, z - 0.02, z + 0.02, y, y + 1.6, Math.floor(x * 7 + y * 3) % every ? WINDOW : "#2a3c60");
    };
    const windowsZ = (z0: number, z1: number, x: number, y0: number, y1: number, step: number, every = 3) => {
      for (let y = y0; y < y1 - 1; y += step) for (let z = z0 + 1; z < z1 - 1.5; z += 2.6) box(x - 0.02, x + 0.02, z, z + 1.5, y, y + 1.6, Math.floor(z * 7 + y * 3) % every ? WINDOW : "#2a3c60");
    };

    // The freight railway: sleepers, rails, and a goods train of containers and tank wagons.
    for (const t of D.rail.tracks) {
      for (let x = D.rail.minX + 0.5; x < D.rail.maxX; x += 1.4) box(x, x + 0.5, t - 1.3, t + 1.3, 0.04, 0.16, "#4a3a30");
      for (const d of [-0.75, 0.75]) box(D.rail.minX, D.rail.maxX, t + d - 0.07, t + d + 0.07, 0.16, 0.3, "#9aa0aa");
    }
    {
      const t = D.rail.tracks[0], colors = ["#b8432f", "#2f6b9a", "#d0a230", "#3f7a4a", "#8a8f99"];
      box(236, 250, t - 1.6, t + 1.6, 0.5, 4.2, "#d0243a");
      box(246, 249.6, t - 1.62, t + 1.62, 2.6, 3.6, "#9cc3dc");
      for (let i = 0; i < 9; i++) {
        const x0 = 251 + i * 13.5;
        box(x0, x0 + 12.8, t - 1.4, t + 1.4, 0.5, 1.3, "#2b2c33");
        if (i % 3 === 2) k.push({ geometry: G.cyl, color: "#d9dde2", position: [x0 + 6.4, 2.7, t], rotation: [0, 0, Math.PI / 2], scale: [2.6, 11.6, 2.6] });
        else box(x0 + 0.3, x0 + 12.5, t - 1.25, t + 1.25, 1.3, 3.9, colors[i % colors.length]!);
      }
    }

    // Oslo-Strasse and Florenz-Strasse: trees and lamps along them.
    for (let z = D.area.minZ + 24; z < D.area.maxZ - 4; z += 12) {
      if (Math.abs(z - D.florenz.z) < 8) continue;
      for (const s of [-1, 1]) tree(D.oslo.x + s * (D.oslo.halfWidth + 1.6), z, 0.85);
      lamp(D.oslo.x + D.oslo.halfWidth + 0.8, z + 6);
    }
    for (let x = D.area.minX + 8; x < D.area.maxX - 4; x += 14) {
      if (Math.abs(x - D.oslo.x) < 8) continue;
      tree(x, D.florenz.z - D.florenz.halfWidth - 1.6, 0.85);
      lamp(x + 7, D.florenz.z + D.florenz.halfWidth + 0.8);
    }

    // Freilager-Platz behind the campus: rows of trees, benches between them, a pavilion kiosk.
    {
      const P = D.platz;
      for (let x = P.minX + 6; x < P.maxX - 3; x += 10) for (const z of [P.minZ + 5, P.maxZ - 5]) tree(x, z, 0.95);
      for (let x = P.minX + 11; x < P.maxX - 8; x += 10) {
        box(x - 1.3, x + 1.3, (P.minZ + P.maxZ) / 2 - 0.35, (P.minZ + P.maxZ) / 2 + 0.35, 0.05, 0.5, "#8a6a4f");
      }
      box(P.maxX - 14, P.maxX - 6, P.minZ + 8, P.minZ + 14, 0.05, 3.2, "#2b2c33");
      box(P.maxX - 13.9, P.maxX - 6.1, P.minZ + 7.95, P.minZ + 14.05, 0.6, 2.6, "#f5e1b0", glow);
      box(P.maxX - 14.6, P.maxX - 5.4, P.minZ + 7.4, P.minZ + 14.6, 3.2, 3.5, "#d0243a");
      // A row of young trees on the lawn between the campus and the square.
      for (let x = FHMM.minX + 4; x < FHMM.maxX; x += 9) tree(x, (FHMM.low.maxZ + P.minZ) / 2, 0.75);
    }

    // The Schaulager: squat and earthen, a deep cut in its north-west corner for the forecourt,
    // the little white gatehouse in front, and two big screens on its face towards Oslo-Strasse.
    {
      const S = D.schaulager, cut = 10;
      box(S.minX + cut, S.maxX, S.minZ, S.maxZ, 0, S.height, "#7b7466");
      box(S.minX, S.minX + cut, S.minZ + cut, S.maxZ, 0, S.height, "#7b7466");
      box(S.minX + 0.4, S.maxX - 0.4, S.minZ + 0.4, S.maxZ - 0.4, S.height, S.height + 0.4, "#5d574c");
      // Ribbon slits of light cut irregularly into the walls.
      for (const [y, a, b] of [[4, 0.15, 0.55], [9, 0.4, 0.9], [13, 0.1, 0.35]] as const) {
        box(S.maxX + 0.03, S.maxX + 0.06, S.minZ + (S.maxZ - S.minZ) * a, S.minZ + (S.maxZ - S.minZ) * b, y, y + 0.9, WINDOW, glow);
        box(S.minX + cut + (S.maxX - S.minX - cut) * a, S.minX + cut + (S.maxX - S.minX - cut) * b, S.minZ - 0.06, S.minZ - 0.03, y, y + 0.9, WINDOW, glow);
      }
      // Two screens on the west face, by Oslo-Strasse.
      for (const [z0, z1, c] of [[S.minZ + cut + 2, S.minZ + cut + 12, "#8fd3ff"], [S.minZ + cut + 14, S.maxZ - 3, "#ff9a6a"]] as const) {
        box(S.minX - 0.12, S.minX - 0.02, z0 - 0.4, z1 + 0.4, 5.6, 13.4, "#1d1e24");
        box(S.minX - 0.16, S.minX - 0.12, z0, z1, 6, 13, c, glow);
      }
      // The gatehouse: a little white house with a pitched roof in the cut.
      const gx = S.minX + 4, gz = S.minZ + 4;
      box(gx - 2.5, gx + 2.5, gz - 2, gz + 2, 0, 3.2, "#efece4");
      k.push({ geometry: G.box, color: "#efece4", position: [gx, 3.2 + 1, gz], rotation: [0, 0, Math.PI / 4], scale: [3, 3, 4] });
      box(gx + 2.52, gx + 2.56, gz - 0.8, gz + 0.8, 0.6, 2.2, WINDOW, glow);
    }

    // Helsinki Dreispitz: slim and white, horizontal metal bands, flats behind ribbon windows.
    {
      const H = D.helsinki;
      box(H.minX, H.maxX, H.minZ, H.maxZ, 0, H.height, "#e6e8ea");
      for (let y = 3.6; y < H.height - 1; y += 3.2) {
        box(H.minX - 0.08, H.maxX + 0.08, H.minZ - 0.08, H.maxZ + 0.08, y, y + 0.35, "#b7bcc4");
      }
      windowsZ(H.minZ, H.maxZ, H.minX - 0.06, 1.2, H.height, 3.2);
      windowsZ(H.minZ, H.maxZ, H.maxX + 0.06, 1.2, H.height, 3.2);
      windowsX(H.minX, H.maxX, H.minZ - 0.06, 1.2, H.height, 3.2, 2);
      box(H.minX + 1, H.maxX - 1, H.minZ + 2, H.minZ + 8, H.height, H.height + 2, "#8d8f98");
    }

    // The Transitlager: a long concrete warehouse; on its roof the flats run in a zig-zag, their
    // sloping glazed fronts alternating, white against the grey.
    {
      const T = D.transitlager, cz = (T.minZ + T.maxZ) / 2;
      box(T.minX, T.maxX, T.minZ, T.maxZ, 0, T.height, "#a4a29c");
      for (let y = 1.2; y < T.height - 1; y += 3.4) box(T.minX - 0.05, T.maxX + 0.05, T.minZ - 0.05, T.maxZ + 0.05, y + 2.4, y + 2.7, "#8e8b84");
      windowsX(T.minX, T.maxX, T.maxZ + 0.06, 1.4, T.height, 3.4, 4);
      windowsX(T.minX, T.maxX, T.minZ - 0.06, 1.4, T.height, 3.4, 4);
      const seg = 10.25, n = Math.floor((T.maxX - T.minX) / seg);
      for (let i = 0; i < n; i++) {
        const x = T.minX + seg * (i + 0.5), a = i % 2 ? 0.42 : -0.42;
        k.push({ geometry: G.box, color: "#eceae4", position: [x, T.height + T.top / 2, cz], rotation: [0, a, 0], scale: [seg * 1.06, T.top, (T.maxZ - T.minZ) * 0.62] });
        for (let f = 0; f < 2; f++) {
          const y = T.height + 1.4 + f * 3.6, side = Math.sin(a) * (seg / 2);
          glow.push({ geometry: G.box, color: (i + f) % 3 ? WINDOW : "#9cc3dc", position: [x - side * 0.3, y + 0.9, cz + (T.maxZ - T.minZ) * 0.31 + 0.05], rotation: [0, a, 0], scale: [seg * 0.7, 1.8, 0.05] });
        }
      }
    }

    // Kunsthaus Baselland: a dark hall under a row of north-light sheds, the glazed faces glowing.
    {
      const K = D.kunsthaus, w = (K.maxX - K.minX) / K.sheds;
      box(K.minX, K.maxX, K.minZ, K.maxZ, 0, K.height, "#2f3038");
      for (let i = 0; i < K.sheds; i++) {
        const x0 = K.minX + i * w, rise = 4.2, run = w - 0.3;
        const len = Math.hypot(run, rise), ang = Math.atan2(rise, run);
        k.push({ geometry: G.box, color: "#3d3f4a", position: [x0 + run / 2, K.height + rise / 2, (K.minZ + K.maxZ) / 2], rotation: [0, 0, ang], scale: [len, 0.4, K.maxZ - K.minZ] });
        box(x0 + run - 0.1, x0 + run + 0.1, K.minZ + 0.4, K.maxZ - 0.4, K.height, K.height + rise, "#cfe6f2", glow);
      }
      box(K.minX + 4, K.minX + 16, K.minZ - 0.06, K.minZ - 0.02, 0.4, 3.6, "#f5e1b0", glow);
      box(K.minX + 4, K.minX + 16, K.minZ - 0.12, K.minZ - 0.07, 4.2, 5.2, "#e8e8e4");
    }

    // Warehouses: low and long, ribbed metal, loading docks with roll doors and a canopy, a few lorries.
    D.warehouses.forEach((W, i) => {
      box(W.minX, W.maxX, W.minZ, W.maxZ, 0, W.height, i % 2 ? "#8c929c" : "#9c958a");
      for (let x = W.minX + 0.8; x < W.maxX - 0.5; x += 1.6) for (const z of [W.minZ - 0.04, W.maxZ + 0.04]) box(x, x + 0.25, z - 0.02, z + 0.02, 0.3, W.height - 0.4, "#767c86");
      box(W.minX + 0.6, W.maxX - 0.6, W.minZ + 0.6, W.maxZ - 0.6, W.height, W.height + 0.3, "#6a6e78");
      box(W.minX, W.maxX, W.minZ - 3, W.minZ, 4.6, 4.9, "#3a3e48");
      for (let x = W.minX + 3; x < W.maxX - 4; x += 6.5) {
        box(x, x + 3.6, W.minZ - 0.08, W.minZ - 0.04, 0.9, 4.2, "#4a505c");
        glow.push({ geometry: G.box, color: "#ffe2a0", position: [x + 1.8, 4.4, W.minZ - 0.1], scale: [0.8, 0.15, 0.05] });
      }
    });
    for (const [x, z] of [[220, 459], [276, 459], [340, 462]] as const) {
      box(x, x + 2.6, z - 1.3, z + 1.3, 0.4, 3.4, "#d0a230");
      box(x + 2.8, x + 13, z - 1.3, z + 1.3, 0.6, 4, "#e6e8ea");
      for (const wx of [x + 1.3, x + 5, x + 11]) for (const s of [-1, 1]) k.push({ geometry: G.cyl, color: "#1d1e24", position: [wx, 0.5, z + s * 1.2], rotation: [Math.PI / 2, 0, 0], scale: [1, 0.4, 1] });
    }

    // The street between the stadium and the Dreispitz, trees along its verge; the green strip along Gundeli.
    for (let x = D.link.minX + 6; x < D.link.maxX - 3; x += 11) {
      tree(x, D.link.z + D.link.halfWidth + 3.6, 0.95);
      if (x % 22 < 11) lamp(x + 5, D.link.z - D.link.halfWidth - 0.6);
    }
    for (let z = D.verge.minZ + 6; z < D.verge.maxZ - 2; z += 9) tree((D.verge.minX + D.verge.maxX) / 2, z, 0.9);

    // Trees round the edge of the quarter.
    for (let x = D.area.minX + 6; x < D.area.maxX; x += 16) if (Math.abs(x - D.oslo.x) > 8) tree(x, D.area.maxZ - 3, 0.8);
    for (let z = D.florenz.z + 10; z < D.area.maxZ - 6; z += 14) tree(D.area.minX + 4, z, 0.8);

    return { props: kit(k), glow: kit(glow) };
  }, [D]);

  return (
    <group>
      <mesh geometry={ground.yard} material={m.yard} receiveShadow />
      <mesh geometry={ground.platz} material={m.platz} receiveShadow />
      <mesh geometry={ground.lawn} material={m.lawn} receiveShadow />
      <mesh geometry={ground.oslo} material={m.road} receiveShadow />
      <mesh geometry={ground.florenz} material={m.roadX} receiveShadow />
      <mesh geometry={ground.rail} material={m.gravel} receiveShadow />
      <mesh geometry={ground.link} material={m.roadX} receiveShadow />
      {ground.verges.map((g, i) => <mesh key={i} geometry={g} material={m.lawn} receiveShadow />)}
      <Inked geometry={geo.props} material={kitToon} />
      <mesh geometry={geo.glow}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
    </group>
  );
}
