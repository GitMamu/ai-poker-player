import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Props are built from simple parts, each painted one colour, merged into a single geometry with
 * vertex colours. One prop = one draw call, and many copies of it = one instanced draw call.
 */
export type Part = {
  geometry: THREE.BufferGeometry;
  color: string;
  position?: readonly [number, number, number];
  rotation?: readonly [number, number, number];
  scale?: readonly [number, number, number];
};

const tmp = new THREE.Object3D();

export function kit(parts: readonly Part[]): THREE.BufferGeometry {
  const pieces = parts.map((part) => {
    const g = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
    tmp.position.set(...(part.position ?? [0, 0, 0]));
    tmp.rotation.set(...(part.rotation ?? [0, 0, 0]));
    tmp.scale.set(...(part.scale ?? [1, 1, 1]));
    tmp.updateMatrix();
    g.applyMatrix4(tmp.matrix);
    const color = new THREE.Color(part.color);
    const count = g.getAttribute("position").count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors.set([color.r, color.g, color.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    // Keep only what every piece has, so the merge lines up.
    for (const name of Object.keys(g.attributes)) if (!["position", "normal", "color"].includes(name)) g.deleteAttribute(name);
    return g;
  });
  const merged = mergeGeometries(pieces, false)!;
  merged.computeBoundingSphere();
  return merged;
}

/** Shared geometry primitives, so the kits do not each build their own. */
export const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 14),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  cone: new THREE.ConeGeometry(0.5, 1, 14),
  sphere: new THREE.SphereGeometry(0.5, 14, 10),
  blob: new THREE.IcosahedronGeometry(0.5, 1),
  torus: new THREE.TorusGeometry(0.5, 0.06, 8, 20)
} as const;

export const vertexColorMaterial = (options: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.05, ...options });

/** Builds the instance matrices for a list of [x, y, z, rotationY, scale] placements. */
export function placements(list: readonly (readonly [number, number, number, number?, number?])[]): THREE.Matrix4[] {
  return list.map(([x, y, z, ry = 0, s = 1]) => {
    tmp.position.set(x, y, z);
    tmp.rotation.set(0, ry, 0);
    tmp.scale.setScalar(s);
    tmp.updateMatrix();
    return tmp.matrix.clone();
  });
}
