import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { tramPose, type TramRoute } from "../trams.js";
import * as THREE from "three";
import { CENTRALBAHNPLATZ, BENCHES, FOUNTAIN, GUNDELI_TREES, KASERNE_TREES, ZOO_TREES, ZOLLI_PLAZA_TREES, PARK_TREES, PROMENADE, STREETLIGHTS, TRAM_LINES, TREES, promenadeSpots } from "../layout.js";

/** Along the promenade: trees on its inland edge, benches facing the water, lamps between. */
const PROMENADE_TREES = promenadeSpots(PROMENADE - 1.4, 13, 4);
const PROMENADE_BENCHES = promenadeSpots(PROMENADE - 3.4, 26, 10);
const LIGHTS = [...STREETLIGHTS, ...promenadeSpots(PROMENADE - 1.2, 26, 17).map(([x, z, a]) => [x, z, -a + Math.PI / 2] as const)];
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
    const matrices = placements(LIGHTS.map(([x, z, ry]) => [x, 0.15, z, ry] as const));
    const pools = LIGHTS.map(([x, z, ry]) => [x - Math.sin(ry) * 1.6, z - Math.cos(ry) * 1.6] as const);
    return { pole, lamp, pool, matrices, pools };
  }, []);
  const lampMatrices = useMemo(() => placements(LIGHTS.map(([x, z, ry]) => [x - Math.sin(ry) * 1.6, 6.08, z - Math.cos(ry) * 1.6, ry] as const)), []);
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
      ...KASERNE_TREES.map(([x, z]) => [x, 0.2, z] as const),
      ...GUNDELI_TREES.map(([x, z]) => [x, 0.12, z] as const),
      ...[CENTRALBAHNPLATZ.minX + 3, CENTRALBAHNPLATZ.maxX - 3].flatMap((x) => [0, 1, 2, 3].map((i) => [x, 0.2, CENTRALBAHNPLATZ.minZ + 6 + i * 9] as const)),
      ...ZOO_TREES.map(([x, z]) => [x, 0.12, z] as const),
      ...ZOLLI_PLAZA_TREES.map(([x, z]) => [x, 0.12, z] as const),
      ...TREES.map(([x, z]) => [x, 0, z] as const),
      ...PROMENADE_TREES.map(([x, z]) => [x, 0.14, z] as const)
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
    return { geometry, matrices: placements([...BENCHES.map(([x, z, ry]) => [x, 0.22, z, ry] as const), ...PROMENADE_BENCHES.map(([x, z, a]) => [x, 0.14, z, -a] as const)]) };
  }, []);
  return <Instanced geometry={geometry} material={kitToon} matrices={matrices} />;
}

/** A green Basel tram, gliding up and down its track, and a glass stop with a bench. */
/** A Basel tram: three green sections with cream skirts, lit windows, and a pantograph. */
function tramParts(color: string = PALETTE.tram) {
  const parts: Part[] = [];
  const windowParts: Part[] = [];
  const sections = [-9.2, 0, 9.2];
  sections.forEach((x, i) => {
    const nose = i === 0 || i === 2;
    parts.push(
      { geometry: G.box, color, position: [x, 1.75, 0], scale: [nose ? 8.4 : 8.8, 2.9, 2.4] },
      { geometry: G.box, color: PALETTE.cream, position: [x, 0.75, 0], scale: [nose ? 8.45 : 8.85, 0.35, 2.42] },
      { geometry: G.box, color: "#d9dde4", position: [x, 3.3, 0], scale: [nose ? 7.6 : 8.6, 0.25, 2.2] }
    );
    windowParts.push({ geometry: G.box, color: "#ffd88f", position: [x, 2.15, 0], scale: [nose ? 7.2 : 8.2, 1.05, 2.44] });
  });
  for (const x of [-4.6, 4.6]) parts.push({ geometry: G.box, color: "#22252e", position: [x, 1.75, 0], scale: [0.5, 2.7, 2.2] });
  for (const s of [-1, 1]) {
    parts.push({ geometry: G.box, color, position: [s * 13.6, 1.6, 0], rotation: [0, 0, s * -0.25], scale: [0.8, 2.6, 2.3] });
    windowParts.push({ geometry: G.box, color: "#ffe7b5", position: [s * 13.75, 2.3, 0], rotation: [0, 0, s * -0.25], scale: [0.4, 1.0, 2.0] });
  }
  parts.push(
    { geometry: G.box, color: "#2a2d36", position: [0, 3.75, 0], rotation: [0, 0, 0.6], scale: [1.6, 0.08, 0.08] },
    { geometry: G.box, color: "#2a2d36", position: [0.6, 4.25, 0], rotation: [0, 0, -0.6], scale: [1.6, 0.08, 0.08] },
    { geometry: G.box, color: "#2a2d36", position: [0.1, 4.75, 0], scale: [0.12, 0.06, 1.8] }
  );
  return { body: kit(parts), windows: kit(windowParts) };
}

/** A glass tram shelter with a bench and a sign, its back to the pavement's outer edge. */
function shelterParts(): Part[] {
  return [
    { geometry: G.box, color: "#3a3e48", position: [0, 2.7, 0], scale: [5, 0.15, 2] },
    { geometry: G.box, color: "#9fc0d8", position: [0, 1.4, -0.9], scale: [4.8, 2.4, 0.06] },
    { geometry: G.box, color: "#9fc0d8", position: [-2.4, 1.4, 0], scale: [0.06, 2.4, 1.8] },
    { geometry: G.box, color: "#3a3e48", position: [2.45, 1.35, -0.9], scale: [0.12, 2.7, 0.12] },
    { geometry: G.box, color: "#9a6a42", position: [0, 0.5, -0.6], scale: [3, 0.1, 0.45] },
    { geometry: G.box, color: "#1d1e24", position: [1.6, 2.3, -0.2], scale: [1.4, 0.4, 0.1] }
  ];
}

/**
 * A tram line: rails along its route (the main street has its own), and a tram driven by the
 * timetable, so it is exactly where the walker can board it.
 */
function TramLine({ line }: { line: TramRoute }) {
  const ref = useRef<THREE.Group>(null);
  const main = line.name === "3";
  const { body, windows, rails, shelters } = useMemo(() => {
    const { body, windows } = tramParts(line.color);
    const r: Part[] = [];
    if (!main) line.route.slice(1).forEach((b, i) => {
      const a = line.route[i]!, dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      for (const off of [-0.7, 0.7]) {
        r.push({ geometry: G.box, color: "#c9ccd6", position: [(a[0] + b[0]) / 2 + (dz / l) * off, 0.05, (a[1] + b[1]) / 2 - (dx / l) * off], rotation: [0, -Math.atan2(dz, dx), 0], scale: [l, 0.04, 0.12] });
      }
    });
    // The main street's stops get shelters on the north pavement.
    const sh: Part[] = [];
    if (main) for (const stop of line.stops) {
      const x = line.route[0]![0] + stop.at;
      for (const p of shelterParts()) sh.push({ ...p, position: [x + p.position![0], 0.15 + p.position![1], -7.4 + p.position![2]] });
    }
    return { body, windows, rails: r.length ? kit(r) : null, shelters: sh.length ? kit(sh) : null };
  }, [line, main]);
  const windowMaterial = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), []);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const p = tramPose(line, clock.elapsedTime);
    g.position.set(p.x, 0.05, p.z);
    g.rotation.y = p.yaw;
  });
  return (
    <>
      {rails && <mesh geometry={rails} material={kitToon} receiveShadow />}
      {shelters && <Inked geometry={shelters} material={kitToon} />}
      <group ref={ref}>
        <Inked geometry={body} material={kitToon} />
        <mesh geometry={windows} material={windowMaterial} />
      </group>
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
      {TRAM_LINES.map((line) => <TramLine key={line.name} line={line} />)}
    </>
  );
}
