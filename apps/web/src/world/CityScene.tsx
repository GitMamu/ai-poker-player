import { useEffect, useMemo, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { AICasino } from "./environment/AICasino.js";
import { Altstadt } from "./environment/Altstadt.js";
import { CityFill } from "./environment/CityFill.js";
import { ComicSync } from "./environment/common.js";
import { FHMMCampus } from "./environment/FHMM.js";
import { Ground } from "./environment/Ground.js";
import { Houses } from "./environment/Houses.js";
import { Landmarks } from "./environment/Landmarks.js";
import { Player, VIEWS, walker, type View } from "./environment/Player.js";
import { Railway } from "./environment/Railway.js";
import { Rhine } from "./environment/Rhine.js";
import { Zoo } from "./environment/Zoo.js";
import { Roads } from "./environment/Roads.js";
import { StreetProps } from "./environment/StreetProps.js";
import { ISLAND, MAP, type CitySpot } from "./layout.js";

/**
 * The street as an isometric diorama at night. The camera looks from the south-west, so FHMM sits
 * bottom-left and AI CASINO closes the street at the top right.
 */

/** The middle of the island, where the camera looks. */
const CENTER = (ISLAND.minX + ISLAND.maxX) / 2;
const CENTER_Z = (ISLAND.minZ + ISLAND.maxZ) / 2;

/** ?city&look=x,z points the overview somewhere else (handy while building the city). */
const LOOK = (() => {
  const v = new URLSearchParams(typeof location === "undefined" ? "" : location.search).get("look")?.split(",").map(Number);
  return v && v.length === 2 && v.every(Number.isFinite) ? (v as [number, number]) : null;
})();


/**
 * Keep the view on the map: after every control update, find where the screen's corners meet the
 * ground; if that footprint is bigger than the map, zoom in; if it hangs over an edge, slide the
 * camera and its target back. So you can never zoom or pan out into the void.
 */
function KeepOnMap() {
  const { camera, controls } = useThree() as unknown as { camera: THREE.OrthographicCamera; controls: { target: THREE.Vector3 } | null };
  const tmp = useMemo(() => ({ o: new THREE.Vector3(), d: new THREE.Vector3() }), []);
  useFrame(() => {
    for (let pass = 0; pass < 6; pass++) {
      camera.updateMatrixWorld();
      camera.getWorldDirection(tmp.d);
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        tmp.o.set(x, y, -1).unproject(camera);
        const t = -tmp.o.y / tmp.d.y;
        const gx = tmp.o.x + tmp.d.x * t, gz = tmp.o.z + tmp.d.z * t;
        minX = Math.min(minX, gx); maxX = Math.max(maxX, gx); minZ = Math.min(minZ, gz); maxZ = Math.max(maxZ, gz);
      }
      // Keep a margin inside the map's edge, so nothing past it shows even mid-way through a frame.
      const M = 30, x0 = MAP.minX + M, x1 = MAP.maxX - M, z0 = MAP.minZ + M, z1 = MAP.maxZ - M;
      const fit = Math.max((maxX - minX) / (x1 - x0), (maxZ - minZ) / (z1 - z0));
      if (fit > 1) { camera.zoom *= fit * 1.001; camera.updateProjectionMatrix(); continue; }
      const dx = minX < x0 ? x0 - minX : maxX > x1 ? x1 - maxX : 0;
      const dz = minZ < z0 ? z0 - minZ : maxZ > z1 ? z1 - maxZ : 0;
      if (!dx && !dz) break;
      camera.position.x += dx; camera.position.z += dz;
      if (controls) { controls.target.x += dx; controls.target.z += dz; }
    }
  });
  return null;
}

/** Pick an orthographic zoom that fits the island on screen. */
function FitZoom() {
  const { camera, size } = useThree();
  useEffect(() => {
    const ortho = camera as THREE.OrthographicCamera;
    // Seen from ~22° west of south: the island spans about 140 m across the screen and 95 m up it.
    const across = (ISLAND.maxX - ISLAND.minX) * 1.0, tall = (ISLAND.maxZ - ISLAND.minZ) * 1.25;
    ortho.zoom = Math.min(size.width / across, size.height / tall) * (LOOK ? 2.6 : 1);
    ortho.updateProjectionMatrix();
  }, [camera, size]);
  return null;
}

/** The moon, and soft sky light. Walking, the moon's shadow follows the walker so it stays crisp. */
function Lights({ walk = false }: { walk?: boolean }) {
  const moon = useMemo(() => {
    const light = new THREE.DirectionalLight("#c9d6ff", 2.4);
    light.position.set(-90, 210, 165);
    light.castShadow = true;
    light.shadow.mapSize.set(4096, 4096);
    const cam = light.shadow.camera;
    cam.left = -480; cam.right = 480; cam.top = 440; cam.bottom = -440; cam.near = 1; cam.far = 1200;
    light.shadow.bias = -0.0015;
    light.shadow.normalBias = 0.35;
    if (walk) {
      cam.left = -70; cam.right = 70; cam.top = 70; cam.bottom = -70; cam.far = 400;
      light.shadow.mapSize.set(2048, 2048);
      light.shadow.normalBias = 0.05;
      light.shadow.bias = -0.0008;
    }
    return light;
  }, [walk]);
  useFrame(() => {
    if (!walk) return;
    moon.position.set(walker.x - 54, 126, walker.z + 99);
    moon.target.position.set(walker.x, 0, walker.z);
    moon.target.updateMatrixWorld();
  });
  return (
    <>
      <hemisphereLight args={["#7d8fd0", "#2c2540", 1.3]} />
      <primitive object={moon} />
      <primitive object={moon.target} />
    </>
  );
}

/** Everything the city is made of, the same in both views. */
function City() {
  return (
    <>
      <Ground />
      <Roads />
      <Houses />
      <FHMMCampus />
      <AICasino />
      <StreetProps />
      <Rhine />
      <Landmarks />
      <CityFill />
      <Altstadt />
      <Railway />
      <Zoo />
    </>
  );
}

/** Night fog for the walking view: the far city fades into the sky. */
function Night() {
  const { scene } = useThree();
  useEffect(() => {
    const color = new THREE.Color("#1a2140");
    scene.background = color;
    scene.fog = new THREE.Fog(color, 90, 380);
    return () => { scene.background = null; scene.fog = null; };
  }, [scene]);
  return null;
}

/** Third person: walk the city. */
export function WalkScene({ onSpot, onHint, onView }: { onSpot?: (spot: CitySpot | null) => void; onHint?: (hint: string | null) => void; onView?: (view: View) => void }) {
  return (
    <Canvas flat shadows dpr={[1, 2]} gl={{ antialias: true }} camera={{ fov: 52, near: 0.25, far: 900 }} style={{ position: "absolute", inset: 0 }}>
      <ComicSync />
      <Night />
      <Lights walk />
      <City />
      <Player onSpot={onSpot} onHint={onHint} onView={onView} />
    </Canvas>
  );
}

export function CityScene({ interactive = true }: { interactive?: boolean }) {
  const [lx, lz] = LOOK ?? [CENTER, CENTER_Z];
  return (
    <Canvas
      orthographic
      flat
      shadows
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
      // Far back along the view line: an orthographic picture does not change with distance, and this keeps
      // the near plane from clipping the ground at the bottom of the screen when zoomed right out.
      camera={{ position: [lx - 62 * 4, 112 * 4, lz + 152 * 4], near: 1, far: 3000, zoom: 3 }}
      style={{ position: "absolute", inset: 0 }}
    >
      <ComicSync />
      <FitZoom />
      <Lights />
      <City />
      <KeepOnMap />
      {interactive && (
        <OrbitControls
          makeDefault
          target={[lx, 0, lz]}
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

const SPOT_LABEL: Record<CitySpot, string> = {
  fhmm: "FHMM · campus entrance",
  casino: "AI CASINO · the doors open in the next step"
};

const button = (active: boolean): React.CSSProperties => ({
  font: "600 13px/1 system-ui, sans-serif", padding: "9px 14px", borderRadius: 8, cursor: "pointer",
  border: "1px solid #3b466f", color: active ? "#141a30" : "#d6dcf0", background: active ? "#ffcf7a" : "rgba(20,26,48,.75)"
});

/** A full-screen preview of the city, opened with ?city: the overview, or walk it in third person. */
export default function CityPreview() {
  const [mode, setMode] = useState<"overview" | "walk">(() => (new URLSearchParams(location.search).has("walk") ? "walk" : "overview"));
  const [spot, setSpot] = useState<CitySpot | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [view, setView] = useState<View>("shoulder");
  return (
    <div style={{ position: "fixed", inset: 0, background: "radial-gradient(ellipse at 60% 35%, #26315a 0%, #141a30 55%, #0b0e1c 100%)" }}>
      {mode === "overview" ? <CityScene /> : <WalkScene onSpot={setSpot} onHint={setHint} onView={setView} />}
      <div style={{ position: "absolute", top: 14, right: 16, display: "flex", gap: 8 }}>
        <button style={button(mode === "overview")} onClick={() => setMode("overview")}>Overview</button>
        <button style={button(mode === "walk")} onClick={() => { setSpot(null); setMode("walk"); }}>Walk</button>
      </div>
      {mode === "walk" && (
        <div style={{ position: "absolute", top: 18, left: 16, color: "#c9d0e8", font: "600 12px/1 system-ui, sans-serif", letterSpacing: ".06em", textTransform: "uppercase", opacity: 0.85, pointerEvents: "none" }}>
          View: {VIEWS[view].label} · V to switch
        </div>
      )}
      {mode === "walk" && hint && (
        <div style={{ position: "absolute", left: "50%", bottom: spot ? 116 : 64, transform: "translateX(-50%)", padding: "10px 16px", borderRadius: 10, background: "rgba(20,26,48,.88)", border: "1px solid #7fd19a", color: "#d8f5e2", font: "600 15px/1.3 system-ui, sans-serif", pointerEvents: "none" }}>
          {hint}
        </div>
      )}
      {mode === "walk" && spot && (
        <div style={{ position: "absolute", left: "50%", bottom: 64, transform: "translateX(-50%)", padding: "10px 16px", borderRadius: 10, background: "rgba(20,26,48,.85)", border: "1px solid #ffcf7a", color: "#ffe7b5", font: "600 15px/1.3 system-ui, sans-serif", pointerEvents: "none" }}>
          {SPOT_LABEL[spot]}
        </div>
      )}
      <div style={{ position: "absolute", left: 16, bottom: 14, color: "#c9d0e8", font: "500 13px/1.4 system-ui, sans-serif", opacity: 0.85, pointerEvents: "none" }}>
        {mode === "overview"
          ? "AI Poker City. Drag to turn all the way round, scroll to zoom, right-drag to pan. Press Walk to explore on foot."
          : "WASD or arrows to walk · Shift to run · F to board or leave a tram · V to change the view · drag to turn the camera · scroll to zoom"}
      </div>
    </div>
  );
}
