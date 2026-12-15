import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { INK } from "./textures.js";

/**
 * The comic look, in three parts:
 *  - toon shading: light falls in three flat bands instead of a smooth gradient;
 *  - halftone: where a surface is turned from the moon or sits in shadow, printed dots appear,
 *    sized in screen pixels like the dots of a comic page;
 *  - ink: every object gets a dark outline of constant on-screen width (an inverted hull pushed
 *    out in screen space), so the city reads as an inked drawing at any zoom.
 */

export const COMIC = {
  /** Halftone cell size in device pixels. */
  dotSize: { value: 6 },
  /** How lit a surface must be (0…1 of full moonlight) before the dots fade out. */
  dotLit: { value: 0.55 },
  /** How much a full dot darkens what it covers. */
  dotStrength: { value: 0.42 },
  /** Outline width in CSS pixels, and the canvas size it is measured against. */
  outline: { value: 2.2 },
  resolution: { value: new THREE.Vector2(1, 1) }
};

const gradientMap = (() => {
  const t = new THREE.DataTexture(new Uint8Array([70, 150, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
})();

/** Adds halftone dots to a toon material's shaded side. Emissive light (lit windows, neon) is never dotted. */
function withHalftone(material: THREE.MeshToonMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDotSize = COMIC.dotSize;
    shader.uniforms.uDotLit = COMIC.dotLit;
    shader.uniforms.uDotStrength = COMIC.dotStrength;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uDotSize;\nuniform float uDotLit;\nuniform float uDotStrength;")
      .replace("#include <opaque_fragment>", `
        {
          float albedo = max(dot(diffuseColor.rgb, vec3(0.3333)), 0.02);
          float lit = dot(reflectedLight.directDiffuse, vec3(0.3333)) / albedo * PI;
          float shade = clamp(1.0 - lit / uDotLit, 0.0, 1.0);
          vec2 p = mat2(0.7071, -0.7071, 0.7071, 0.7071) * gl_FragCoord.xy / uDotSize;
          float d = length(fract(p) - 0.5);
          float r = 0.5 * sqrt(shade);
          float dotMask = (1.0 - smoothstep(r - 0.08, r + 0.02, d)) * step(0.05, shade);
          vec3 surface = outgoingLight - totalEmissiveRadiance;
          outgoingLight = surface * (1.0 - dotMask * uDotStrength) + totalEmissiveRadiance;
        }
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => "halftone";
  return material;
}

export type ToonParams = THREE.MeshToonMaterialParameters & { halftone?: boolean };

export function toon({ halftone = true, ...params }: ToonParams = {}) {
  const material = new THREE.MeshToonMaterial({ gradientMap, ...params });
  if (params.emissiveMap && !params.emissive) material.emissive = new THREE.Color("#ffffff");
  return halftone ? withHalftone(material) : material;
}

/** Shared material for kits painted with vertex colours. */
export const kitToon = toon({ vertexColors: true });

/* ---------- Ink outlines ---------- */

export const outlineMaterial = (() => {
  const material = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uOutline = COMIC.outline;
    shader.uniforms.uResolution = COMIC.resolution;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uOutline;\nuniform vec2 uResolution;")
      .replace("#include <project_vertex>", `#include <project_vertex>
        {
          vec3 n = normal;
          #ifdef USE_INSTANCING
            n = mat3(instanceMatrix) * n;
          #endif
          vec4 clipNormal = projectionMatrix * modelViewMatrix * vec4(n, 0.0);
          vec2 dir = clipNormal.xy;
          float len = length(dir);
          if (len > 1e-5) gl_Position.xy += dir / len * uOutline * 2.0 / uResolution * gl_Position.w;
        }`);
  };
  material.customProgramCacheKey = () => "ink-outline";
  return material;
})();

const hulls = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/**
 * The outline needs normals that agree at shared corners, so the hull pushed out from a box stays
 * closed instead of splitting at its edges. Weld the vertices and average the normals.
 */
export function outlineGeometry(geometry: THREE.BufferGeometry) {
  const hit = hulls.get(geometry);
  if (hit) return hit;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", geometry.getAttribute("position").clone());
  if (geometry.index) g.setIndex(geometry.index.clone());
  const welded = mergeVertices(g, 1e-3);
  welded.computeVertexNormals();
  welded.computeBoundingSphere();
  hulls.set(geometry, welded);
  return welded;
}
