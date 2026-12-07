import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { BENCHES, FOUNTAIN, ISLAND, MAP, PARK_TREES, RAILWAY, RHINE, STREETLIGHTS, TRAM } from "../layout.js";
import { G, kit, placements, type Part } from "../kit.js";
import { PALETTE, rng, softDisc } from "../textures.js";
import { kitToon, toon } from "../toon.js";
import { Inked, Instanced } from "./common.js";

const glowMaterial = (color: string) => new THREE.MeshBasicMaterial({ color, toneMapped: false });

/** Basel's slim grey streetlights: a pole, an arm over the road, a flat lamp, and a warm pool of light. */
function Streetlights() {
  const { pole, lamp, pool, matrices, pools } = useMemo(() => {
    const pole = kit([
      { geometry: G.cyl, color: "#4a4f5c", position: [0, 3.2, 0], scale: [0.18, 6.4, 0.18] },
      { geometry: G.box, color: "#4a4f5c", position: [0, 6.3, -0.8], scale: [0.12, 0.12, 1.7] },
      { geometry: G.box, color: "#3a3e48", position: [0, 6.2, -1.6], scale: [0.5, 0.18, 0.9] }
    ]);
    const lamp = new THREE.BoxGeometry(0.4, 0.06, 0.75);
    const pool = new THREE.PlaneGeometry(1, 1);
    const matrices = placements(STREETLIGHTS.map(([x, z, ry]) => [x, 0.15, z, ry] as const));
    const pools = STREETLIGHTS.map(([x, z, ry]) => [x - Math.sin(ry) * 1.6, z - Math.cos(ry) * 1.6] as const);
    return { pole, lamp, pool, matrices, pools };
  }, []);
  const lampMatrices = useMemo(() => placements(STREETLIGHTS.map(([x, z, ry]) => [x - Math.sin(ry) * 1.6, 6.08, z - Math.cos(ry) * 1.6, ry] as const)), []);
  const poolMaterial = useMemo(() => new THREE.MeshBasicMaterial({
    map: softDisc("rgba(255,196,110,.55)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
  }), []);
  const lampMaterial = useMemo(() => glowMaterial("#ffe2a8"), []);
  return (
    <>
      <Instanced geometry={pole} material={kitToon} matrices={matrices} />
      <Instanced geometry={lamp} material={lampMaterial} matrices={lampMatrices} shadows={false} outline={false} />
      {pools.map(([x, z], i) => (
        <mesh key={i} geometry={pool} material={poolMaterial} position={[x, 0.2, z]} rotation={[-Math.PI / 2, 0, 0]} scale={9} renderOrder={2} />
      ))}
    </>
  );
}

/** Round, friendly street trees. */
function Trees() {
  const { geometry, matrices } = useMemo(() => {
    const geometry = kit([
      { geometry: G.cyl, color: "#6b4a36", position: [0, 1.4, 0], scale: [0.3, 2.8, 0.3] },
      { geometry: G.blob, color: PALETTE.foliage, position: [0, 3.6, 0], scale: [3.2, 2.8, 3.2] },
      { geometry: G.blob, color: "#5f9a52", position: [0.5, 4.5, 0.3], scale: [2.1, 1.9, 2.1] }
    ]);
    const spots: (readonly [number, number, number, number?, number?])[] = [
      ...PARK_TREES.map(([x, z]) => [x, 0.2, z, 0, 1] as const),
      // Lawns round FHMM.
      [-170, 0, 18], [-168, 0, 34], [-172, 0, 50], [-150, 0, 48], [-130, 0, 50], [-110, 0, 48], [-90, 0, 46], [-86, 0, 30], [-88, 0, 18],
      // Along the Grossbasel quay.
      [-150, 0, -48], [-122, 0, -48], [-94, 0, -46], [-66, 0, -46], [-8, 0, -45], [44, 0, -44], [88, 0, -46], [126, 0, -46], [168, 0, -46],
      // Along the Kleinbasel quay.
      [-56, 0, -80], [-32, 0, -77], [10, 0, -76], [40, 0, -74], [80, 0, -79], [120, 0, -80], [160, 0, -80], [186, 0, -80],
      // Squares and side yards.
      [-48, 0, -14], [-30, 0, -14], [8, 0, -14], [-96, 0, -20], [-62, 0, -40], [62, 0, -30], [126, 0, -30],
      // South of the street, between the blocks and by the station.
      [-48, 0, 30], [-14, 0, 40], [10, 0, 30], [30, 0, 32], [46, 0, 28], [64, 0, 30], [100, 0, 30], [124, 0, 26], [-90, 0, 64], [-120, 0, 70], [-150, 0, 66],
      [-40, 0, 66], [-10, 0, 72], [80, 0, 70], [110, 0, 68], [130, 0, 76], [170, 0, 70], [180, 0, 20], [-188, 0, 110], [-120, 0, 112], [-40, 0, 114], [40, 0, 112], [120, 0, 114], [180, 0, 112],
      // Kleinbasel back streets and St. Johann.
      [-60, 0, -140], [-14, 0, -140], [62, 0, -142], [120, 0, -142], [170, 0, -100], [-130, 0, -138], [-180, 0, -140], [-186, 0, -40],
      // Round the casino.
      [146, 0, -18], [146, 0, 18], [158, 0, 0]
    ];
    // The outskirts: scattered trees all round the city, out to the edge of the map, clear of the river and railway.
    const random = rng(77);
    for (let i = 0; i < 900; i++) {
      const x = MAP.minX + 6 + random() * (MAP.maxX - MAP.minX - 12), z = MAP.minZ + 6 + random() * (MAP.maxZ - MAP.minZ - 12);
      if (x > ISLAND.minX - 4 && x < ISLAND.maxX + 4 && z > ISLAND.minZ - 4 && z < ISLAND.maxZ + 4) continue;
      if (z > RAILWAY.minZ - 3 && z < RAILWAY.maxZ + 3) continue;
      if (Math.abs(z) < 12) continue; // the main street
      const near = RHINE.path.some(([px, pz], j) => {
        const [qx, qz] = RHINE.path[j + 1] ?? [px, pz];
        const dx = qx - px, dz = qz - pz, l = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - px) * dx + (z - pz) * dz) / l));
        return Math.hypot(x - (px + t * dx), z - (pz + t * dz)) < RHINE.width / 2 + 4;
      });
      if (!near) spots.push([x, 0, z]);
    }
    return { geometry, matrices: placements(spots.map(([x, y, z], i) => [x, y, z, i, 0.85 + ((i * 37) % 10) / 30] as const)) };
  }, []);
  return <Instanced geometry={geometry} material={kitToon} matrices={matrices} />;
}

/** The park's fountain: an octagonal stone trough round a column with spouts, like Basel's many Brunnen. */
function Fountain() {
  const geometry = useMemo(() => {
    const oct = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
    const parts: Part[] = [
      { geometry: oct, color: "#b9a993", position: [0, 0.55, 0], scale: [FOUNTAIN.radius * 2, 0.8, FOUNTAIN.radius * 2] },
      { geometry: G.cyl, color: "#b9a993", position: [0, 1.4, 0], scale: [0.5, 2.2, 0.5] },
      { geometry: G.sphere, color: "#b9a993", position: [0, 2.6, 0], scale: [0.7, 0.5, 0.7] },
      { geometry: G.cyl, color: "#8a8f98", position: [0.45, 1.8, 0], rotation: [0, 0, Math.PI / 2], scale: [0.08, 0.5, 0.08] },
      { geometry: G.cyl, color: "#8a8f98", position: [-0.45, 1.8, 0], rotation: [0, 0, Math.PI / 2], scale: [0.08, 0.5, 0.08] }
    ];
    return kit(parts);
  }, []);
  const water = useMemo(() => new THREE.CylinderGeometry(FOUNTAIN.radius - 0.15, FOUNTAIN.radius - 0.15, 0.05, 8), []);
  const waterMaterial = useMemo(() => toon({ color: "#5aa0d8", emissive: new THREE.Color("#1d4a7a"), halftone: false }), []);
  return (
    <group position={[FOUNTAIN.x, 0.2, FOUNTAIN.z]}>
      <Inked geometry={geometry} material={kitToon} />
      <mesh geometry={water} material={waterMaterial} position={[0, 0.93, 0]} />
    </group>
  );
}

function Benches() {
  const { geometry, matrices } = useMemo(() => {
    const geometry = kit([
      { geometry: G.box, color: "#9a6a42", position: [0, 0.5, 0], scale: [1.9, 0.1, 0.5] },
      { geometry: G.box, color: "#9a6a42", position: [0, 0.85, -0.22], scale: [1.9, 0.45, 0.08] },
      { geometry: G.box, color: "#3a3e48", position: [-0.8, 0.25, 0], scale: [0.08, 0.5, 0.5] },
      { geometry: G.box, color: "#3a3e48", position: [0.8, 0.25, 0], scale: [0.08, 0.5, 0.5] }
    ]);
    return { geometry, matrices: placements(BENCHES.map(([x, z, ry]) => [x, 0.22, z, ry] as const)) };
  }, []);
  return <Instanced geometry={geometry} material={kitToon} matrices={matrices} />;
}

/** A green Basel tram, gliding up and down its track, and a glass stop with a bench. */
function Tram() {
  const ref = useRef<THREE.Group>(null);
  const { body, windows, stop } = useMemo(() => {
    const parts: Part[] = [];
    const windowParts: Part[] = [];
    const sections = [-9.2, 0, 9.2];
    sections.forEach((x, i) => {
      const nose = i === 0 || i === 2;
      parts.push(
        { geometry: G.box, color: PALETTE.tram, position: [x, 1.75, 0], scale: [nose ? 8.4 : 8.8, 2.9, 2.4] },
        { geometry: G.box, color: PALETTE.cream, position: [x, 0.75, 0], scale: [nose ? 8.45 : 8.85, 0.35, 2.42] },
        { geometry: G.box, color: "#d9dde4", position: [x, 3.3, 0], scale: [nose ? 7.6 : 8.6, 0.25, 2.2] }
      );
      windowParts.push({ geometry: G.box, color: "#ffd88f", position: [x, 2.15, 0], scale: [nose ? 7.2 : 8.2, 1.05, 2.44] });
    });
    // The joints, the noses and the pantograph.
    for (const x of [-4.6, 4.6]) parts.push({ geometry: G.box, color: "#22252e", position: [x, 1.75, 0], scale: [0.5, 2.7, 2.2] });
    for (const s of [-1, 1]) {
      parts.push({ geometry: G.box, color: PALETTE.tram, position: [s * 13.6, 1.6, 0], rotation: [0, 0, s * -0.25], scale: [0.8, 2.6, 2.3] });
      windowParts.push({ geometry: G.box, color: "#ffe7b5", position: [s * 13.75, 2.3, 0], rotation: [0, 0, s * -0.25], scale: [0.4, 1.0, 2.0] });
    }
    parts.push(
      { geometry: G.box, color: "#2a2d36", position: [0, 3.75, 0], rotation: [0, 0, 0.6], scale: [1.6, 0.08, 0.08] },
      { geometry: G.box, color: "#2a2d36", position: [0.6, 4.25, 0], rotation: [0, 0, -0.6], scale: [1.6, 0.08, 0.08] },
      { geometry: G.box, color: "#2a2d36", position: [0.1, 4.75, 0], scale: [0.12, 0.06, 1.8] }
    );
    const shelter: Part[] = [
      { geometry: G.box, color: "#3a3e48", position: [0, 2.7, 0], scale: [5, 0.15, 2] },
      { geometry: G.box, color: "#9fc0d8", position: [0, 1.4, -0.9], scale: [4.8, 2.4, 0.06] },
      { geometry: G.box, color: "#9fc0d8", position: [-2.4, 1.4, 0], scale: [0.06, 2.4, 1.8] },
      { geometry: G.box, color: "#3a3e48", position: [2.45, 1.35, -0.9], scale: [0.12, 2.7, 0.12] },
      { geometry: G.box, color: "#9a6a42", position: [0, 0.5, -0.6], scale: [3, 0.1, 0.45] },
      { geometry: G.box, color: "#1d1e24", position: [1.6, 2.3, -0.2], scale: [1.4, 0.4, 0.1] }
    ];
    return { body: kit(parts), windows: kit(windowParts), stop: kit(shelter) };
  }, []);
  const windowMaterial = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), []);

  // Drive the length of the street on the north track, wait at the stop, drive back.
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const t = (clock.elapsedTime % 90) / 90;
    const leg = (u: number) => THREE.MathUtils.smootherstep(u, 0, 1);
    const { fromX: from, stopX, toX: to } = TRAM;
    let x: number;
    if (t < 0.3) x = THREE.MathUtils.lerp(from, stopX, leg(t / 0.3));
    else if (t < 0.45) x = stopX;
    else if (t < 0.6) x = THREE.MathUtils.lerp(stopX, to, leg((t - 0.45) / 0.15));
    else if (t < 0.7) x = to;
    else x = THREE.MathUtils.lerp(to, from, leg((t - 0.7) / 0.3));
    g.position.x = x;
  });
  return (
    <>
      <group ref={ref} position={[TRAM.stopX, 0.05, -1.7]}>
        <Inked geometry={body} material={kitToon} />
        <mesh geometry={windows} material={windowMaterial} />
      </group>
      <Inked geometry={stop} material={kitToon} position={[TRAM.stopX, 0.15, -7.4]} />
    </>
  );
}

export function StreetProps() {
  return (
    <>
      <Streetlights />
      <Trees />
      <Fountain />
      <Benches />
      <Tram />
    </>
  );
}
