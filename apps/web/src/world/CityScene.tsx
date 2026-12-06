import { useEffect, useMemo } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { AICasino } from "./environment/AICasino.js";
import { ComicSync } from "./environment/common.js";
import { FHMMCampus } from "./environment/FHMM.js";
import { Ground } from "./environment/Ground.js";
import { Houses } from "./environment/Houses.js";
import { Rhine } from "./environment/Rhine.js";
import { StreetProps } from "./environment/StreetProps.js";
import { ISLAND } from "./layout.js";

/**
 * The street as an isometric diorama at night. The camera looks from the south-west, so FHMM sits
 * bottom-left and AI CASINO closes the street at the top right.
 */

/** The middle of the island, where the camera looks. */
const CENTER = (ISLAND.minX + ISLAND.maxX) / 2;

/** Pick an orthographic zoom that fits the island on screen. */
function FitZoom() {
  const { camera, size } = useThree();
  useEffect(() => {
    const ortho = camera as THREE.OrthographicCamera;
    // Seen from ~22° west of south: the island spans about 140 m across the screen and 95 m up it.
    const across = (ISLAND.maxX - ISLAND.minX) * 1.17, tall = (ISLAND.maxZ - ISLAND.minZ) * 1.3;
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
    light.shadow.mapSize.set(2048, 2048);
    const cam = light.shadow.camera;
    cam.left = -80; cam.right = 80; cam.top = 80; cam.bottom = -80; cam.near = 1; cam.far = 220;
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
      camera={{ position: [CENTER - 62, 112, 152], near: 1, far: 600, zoom: 6 }}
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
      {interactive && (
        <OrbitControls
          makeDefault
          target={[CENTER, 0, 0]}
          enableDamping
          minPolarAngle={0.55}
          maxPolarAngle={1.1}
          minZoom={3}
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
