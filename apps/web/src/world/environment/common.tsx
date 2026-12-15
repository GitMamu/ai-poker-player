import { useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { COMIC, outlineGeometry, outlineMaterial } from "../toon.js";

type Vec3 = readonly [number, number, number];

/** A mesh with its ink outline. */
export function Inked({ geometry, material, position, rotation, scale, outline = true, shadows = true, children }: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  position?: Vec3;
  rotation?: Vec3;
  scale?: Vec3 | number;
  outline?: boolean;
  shadows?: boolean;
  children?: ReactNode;
}) {
  const s = typeof scale === "number" ? [scale, scale, scale] as const : scale;
  return (
    <group position={position as [number, number, number] | undefined} rotation={rotation as [number, number, number] | undefined} scale={s as [number, number, number] | undefined}>
      <mesh geometry={geometry} material={material} castShadow={shadows} receiveShadow />
      {outline && <mesh geometry={outlineGeometry(geometry)} material={outlineMaterial} />}
      {children}
    </group>
  );
}

function InstancedLayer({ geometry, material, matrices, shadows }: {
  geometry: THREE.BufferGeometry; material: THREE.Material; matrices: readonly THREE.Matrix4[]; shadows: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [matrices]);
  return <instancedMesh ref={ref} args={[geometry, material, matrices.length]} castShadow={shadows} receiveShadow={shadows} />;
}

/** Many copies of one kit in one draw call, plus one more for their outlines. */
export function Instanced({ geometry, material, matrices, shadows = true, outline = true }: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrices: readonly THREE.Matrix4[];
  shadows?: boolean;
  outline?: boolean;
}) {
  if (!matrices.length) return null;
  return (
    <>
      <InstancedLayer geometry={geometry} material={material} matrices={matrices} shadows={shadows} />
      {outline && <InstancedLayer geometry={outlineGeometry(geometry)} material={outlineMaterial} matrices={matrices} shadows={false} />}
    </>
  );
}

/** A flat picture on a wall (sign, logo), nudged off the wall so it never flickers. */
export function Decal({ map, width, height, position, rotationY = 0, transparent = false, glow = 0 }: {
  map: THREE.Texture;
  width: number;
  height: number;
  position: Vec3;
  rotationY?: number;
  transparent?: boolean;
  /** 0 = lit by the scene; above 0 = shines by itself. */
  glow?: number;
}) {
  const material = useMemo(() => glow
    ? new THREE.MeshBasicMaterial({ map, transparent, alphaTest: transparent ? 0.05 : 0, toneMapped: false, color: new THREE.Color(glow, glow, glow), polygonOffset: true, polygonOffsetFactor: -2 })
    : new THREE.MeshLambertMaterial({ map, transparent, alphaTest: transparent ? 0.05 : 0, polygonOffset: true, polygonOffsetFactor: -2 }),
  [map, transparent, glow]);
  return (
    <mesh position={position as [number, number, number]} rotation={[0, rotationY, 0]} material={material}>
      <planeGeometry args={[width, height]} />
    </mesh>
  );
}

/** Rotation that turns a plane (facing +z) to face each compass direction. */
export const FACE = { south: 0, north: Math.PI, east: Math.PI / 2, west: -Math.PI / 2 } as const;

/** Keeps the outline width in step with the canvas size. */
export function ComicSync() {
  useFrame(({ size }) => { COMIC.resolution.value.set(size.width, size.height); });
  return null;
}

/** Box face order in three.js: +x, −x, +y, −y, +z, −z. */
export type BoxFaces = { east: THREE.Material; west: THREE.Material; top: THREE.Material; bottom?: THREE.Material; south: THREE.Material; north: THREE.Material };
export const boxMaterials = (f: BoxFaces) => [f.east, f.west, f.top, f.bottom ?? f.top, f.south, f.north];
