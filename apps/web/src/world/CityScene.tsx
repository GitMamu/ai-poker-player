import { useEffect, useMemo } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { AICasino } from "./environment/AICasino.js";
import { ComicSync } from "./environment/common.js";
import { FHMMCampus } from "./environment/FHMM.js";
import { Ground } from "./environment/Ground.js";
import { Houses } from "./environment/Houses.js";
import { Landmarks } from "./environment/Landmarks.js";
import { Rhine } from "./environment/Rhine.js";
import { StreetProps } from "./environment/StreetProps.js";
import { ISLAND, MAP } from "./layout.js";

/**
 * The street as an isometric diorama at night. The camera looks from the south-west, so FHMM sits
 * bottom-left and AI CASINO closes the street at the top right.
 */

/** The middle of the island, where the camera looks. */
const CENTER = (ISLAND.minX + ISLAND.maxX) / 2;
const CENTER_Z = (ISLAND.minZ + ISLAND.maxZ) / 2;

/**
 * Keep the view on the map: after every control update, find where the screen's corners meet the
 * ground; if that footprint is bigger than the map, zoom in; if it hangs over an edge, slide the
 * camera and its target back. So you can never zoom or pan out into the void.
 */
function KeepOnMap() {
  const { camera, controls } = useThree() as unknown as { camera: THREE.OrthographicCamera; controls: { target: THREE.Vector3 } | null };
  const tmp = useMemo(() => ({ o: new THREE.Vector3(), d: new THREE.Vector3() }), []);
  useFrame(() => {
    for (let pass = 0; pass < 3; pass++) {
      camera.updateMatrixWorld();
      camera.getWorldDirection(tmp.d);
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        tmp.o.set(x, y, -1).unproject(camera);
        const t = -tmp.o.y / tmp.d.y;
        const gx = tmp.o.x + tmp.d.x * t, gz = tmp.o.z + tmp.d.z * t;
        minX = Math.min(minX, gx); maxX = Math.max(maxX, gx); minZ = Math.min(minZ, gz); maxZ = Math.max(maxZ, gz);
      }
      const fit = Math.max((maxX - minX) / (MAP.maxX - MAP.minX - 2), (maxZ - minZ) / (MAP.maxZ - MAP.minZ - 2));
      if (fit > 1) { camera.zoom *= fit * 1.001; camera.updateProjectionMatrix(); continue; }
      const dx = minX < MAP.minX ? MAP.minX - minX : maxX > MAP.maxX ? MAP.maxX - maxX : 0;
      const dz = minZ < MAP.minZ ? MAP.minZ - minZ : maxZ > MAP.maxZ ? MAP.maxZ - maxZ : 0;
      if (!dx && !dz) break;
      camera.position.x += dx; camera.position.z += dz;
      if (controls) { controls.target.x += dx; controls.target.z += dz; }
    }
  }, 1);
  return null;
}

/** Pick an orthographic zoom that fits the island on screen. */
function FitZoom() {
  const { camera, size } = useThree();
  useEffect(() => {
    const ortho = camera as THREE.OrthographicCamera;
    // Seen from ~22° west of south: the island spans about 140 m across the screen and 95 m up it.
    const across = (ISLAND.maxX - ISLAND.minX) * 1.0, tall = (ISLAND.maxZ - ISLAND.minZ) * 1.25;
    ortho.zoom = Math.min(size.width / across, size.height / tall);
    ortho.updateProjectionMatrix();
  }, [camera, size]);
  return null;
}

function Lights() {
  const moon = useMemo(() => {
    const light = new THREE.DirectionalLight("#c9d6ff", 2.4);
    light.position.set(-30, 70, 55);
    light.castShadow = true;
    light.shadow.mapSize.set(4096, 4096);
    const cam = light.shadow.camera;
    cam.left = -220; cam.right = 220; cam.top = 200; cam.bottom = -200; cam.near = 1; cam.far = 600;
    light.shadow.bias = -0.0015;
    light.shadow.normalBias = 0.35;
    return light;
  }, []);
  return (
    <>
      <hemisphereLight args={["#7d8fd0", "#2c2540", 1.3]} />
      <primitive object={moon} />
      <primitive object={moon.target} />
    </>
  );
}

export function CityScene({ interactive = true }: { interactive?: boolean }) {
  return (
    <Canvas
      orthographic
      flat
      shadows
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
      camera={{ position: [CENTER - 62, 112, CENTER_Z + 152], near: 1, far: 900, zoom: 3 }}
      style={{ position: "absolute", inset: 0 }}
    >
      <ComicSync />
      <FitZoom />
      <Lights />
      <Ground />
      <Houses />
      <FHMMCampus />
      <AICasino />
      <StreetProps />
      <Rhine />
      <Landmarks />
      <KeepOnMap />
      {interactive && (
        <OrbitControls
          makeDefault
          target={[CENTER, 0, CENTER_Z]}
          enableDamping
          minPolarAngle={0.55}
          maxPolarAngle={1.1}
          minZoom={1}
          maxZoom={40}
          screenSpacePanning
        />
      )}
    </Canvas>
  );
}

/** A full-screen preview of the street, opened with ?city while the rest of the world is built. */
export default function CityPreview() {
  return (
    <div style={{ position: "fixed", inset: 0, background: "radial-gradient(ellipse at 60% 35%, #26315a 0%, #141a30 55%, #0b0e1c 100%)" }}>
      <CityScene />
      <div style={{ position: "absolute", left: 16, bottom: 14, color: "#c9d0e8", font: "500 13px/1.4 system-ui, sans-serif", opacity: 0.8, pointerEvents: "none" }}>
        AI Poker City, street preview. Drag to turn, scroll to zoom, right-drag to pan.
      </div>
    </div>
  );
}
