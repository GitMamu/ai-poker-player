import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { BENCHES, FOUNTAIN, PARK_TREES, STREETLIGHTS } from "../layout.js";
import { G, kit, placements, type Part } from "../kit.js";
import { PALETTE, softDisc } from "../textures.js";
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
      // Gardens behind FHMM.
      [-62, 0, 43], [-54, 0, 47], [-46, 0, 43], [-38, 0, 47], [-30, 0, 43], [-22, 0, 47], [-14, 0, 43],
      // Gardens behind the low south row.
      [-3, 0, 27.5], [9, 0, 26.5], [14, 0, 25], [22, 0, 26], [30, 0, 25.5], [33, 0, 31], [33, 0, 40], [-3, 0, 42], [6, 0, 46], [16, 0, 45], [28, 0, 45],
      // Kleinbasel bank.
      [-105, 0, -30], [-105, 0, -40], [-105, 0, 24], [-105, 0, 32], [-122, 0, 22], [-108, 0, 43], [-120, 0, 45], [-110, 0, -61],
      // Between the north rows, and along the back edge.
      [-51, 0, -38], [-33, 0, -38], [-4, 0, -38], [20, 0, -38], [37, 0, -37], [-40, 0, -61], [8, 0, -61], [40, 0, -58],
      // Round the casino.
      [39, 0, -26], [40, 0, 24], [48, 0, 27], [55, 0, 22]
    ];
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
    const t = (clock.elapsedTime % 60) / 60;
    const leg = (u: number) => THREE.MathUtils.smootherstep(u, 0, 1);
    const from = -100, stopX = -2, to = 14;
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
      <group ref={ref} position={[-2, 0.05, -1.7]}>
        <Inked geometry={body} material={kitToon} />
        <mesh geometry={windows} material={windowMaterial} />
      </group>
      <Inked geometry={stop} material={kitToon} position={[-2, 0.15, -7.4]} />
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
