import { useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { AICasino } from "../../src/world/environment/AICasino.js";
import { Altstadt } from "../../src/world/environment/Altstadt.js";
import { CityFill } from "../../src/world/environment/CityFill.js";
import { Claraplatz } from "../../src/world/environment/Claraplatz.js";
import { ComicSync } from "../../src/world/environment/common.js";
import { FHMMCampus } from "../../src/world/environment/FHMM.js";
import { Ground } from "../../src/world/environment/Ground.js";
import { Houses } from "../../src/world/environment/Houses.js";
import { Klybeck } from "../../src/world/environment/Klybeck.js";
import { Landmarks } from "../../src/world/environment/Landmarks.js";
import { Novartis } from "../../src/world/environment/Novartis.js";
import { Dreispitz } from "../../src/world/environment/Dreispitz.js";
import { Grossbasel } from "../../src/world/environment/Grossbasel.js";
import { StJohann } from "../../src/world/environment/StJohann.js";
import { Industry } from "../../src/world/environment/Industry.js";
import { Uni } from "../../src/world/environment/Uni.js";
import { Neighbourhood } from "../../src/world/environment/Neighbourhood.js";
import { Birskoepfli } from "../../src/world/environment/Birskoepfli.js";
import { Sports } from "../../src/world/environment/Sports.js";
import { Railway } from "../../src/world/environment/Railway.js";
import { Rhine } from "../../src/world/environment/Rhine.js";
import { Roads } from "../../src/world/environment/Roads.js";
import { StreetProps } from "../../src/world/environment/StreetProps.js";
import { ZolliPlaza, Zoo } from "../../src/world/environment/Zoo.js";
import type { Rig } from "./rig.js";
import { STATIONS } from "./stations.js";

/** The moon and a soft sky light, as in the city. */
function Lights() {
  const moon = useMemo(() => {
    const light = new THREE.DirectionalLight("#c9d6ff", 2.4);
    light.position.set(-90, 210, 165);
    light.castShadow = true;
    light.shadow.mapSize.set(4096, 4096);
    const cam = light.shadow.camera;
    cam.left = -480; cam.right = 480; cam.top = 440; cam.bottom = -440; cam.near = 1; cam.far = 1200;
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

/** Drives the camera from the rig, and keeps each pin over its building. */
function Driver({ rig, pins }: { rig: Rig; pins: React.RefObject<Record<string, HTMLElement | null>> }) {
  const { camera, size } = useThree();
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    rig.W = size.width;
    rig.H = size.height;
    rig.step(Math.min(dt, 0.05));
    rig.apply(camera as THREE.OrthographicCamera);
    camera.updateMatrixWorld();
    for (const s of STATIONS) {
      const el = pins.current?.[s.id];
      if (!el) continue;
      const f = s.frame;
      v.set((f.minX + f.maxX) / 2, f.height + 6, (f.minZ + f.maxZ) / 2).project(camera);
      el.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px)`;
      el.style.visibility = Math.abs(v.x) > 1.02 || Math.abs(v.y) > 1.02 ? "hidden" : "visible";
    }
  });
  return null;
}

/** A glowing outline on the ground round the station under the pointer (or the one open). */
function Highlights({ rig }: { rig: Rig }) {
  const groups = useRef<Record<string, THREE.Group | null>>({});
  const mats = useMemo(() => Object.fromEntries(STATIONS.map((s) => [s.id, new THREE.MeshBasicMaterial({ color: s.color, transparent: true, toneMapped: false, depthWrite: false })])), []);
  const level = useRef<Record<string, number>>({});
  useFrame(({ clock }, dt) => {
    for (const s of STATIONS) {
      const target = rig.highlight === s.id ? 1 : 0;
      const k = (level.current[s.id] ?? 0) + (target - (level.current[s.id] ?? 0)) * Math.min(1, dt * 8);
      level.current[s.id] = k;
      const g = groups.current[s.id];
      if (g) g.visible = k > 0.01;
      mats[s.id]!.opacity = k * (0.65 + 0.3 * Math.sin(clock.elapsedTime * 4));
    }
  });
  return (
    <>
      {STATIONS.map((s) => {
        const f = s.frame, m = 4, w = f.maxX - f.minX + 2 * m, d = f.maxZ - f.minZ + 2 * m, cx = (f.minX + f.maxX) / 2, cz = (f.minZ + f.maxZ) / 2, t = 1.6;
        return (
          <group key={s.id} ref={(g) => { groups.current[s.id] = g; }} position={[cx, 0.7, cz]} visible={false}>
            <mesh material={mats[s.id]} position={[0, 0, -d / 2]}><boxGeometry args={[w + t, 0.4, t]} /></mesh>
            <mesh material={mats[s.id]} position={[0, 0, d / 2]}><boxGeometry args={[w + t, 0.4, t]} /></mesh>
            <mesh material={mats[s.id]} position={[-w / 2, 0, 0]}><boxGeometry args={[t, 0.4, d]} /></mesh>
            <mesh material={mats[s.id]} position={[w / 2, 0, 0]}><boxGeometry args={[t, 0.4, d]} /></mesh>
          </group>
        );
      })}
    </>
  );
}

export function Scene({ rig, pins }: { rig: Rig; pins: React.RefObject<Record<string, HTMLElement | null>> }) {
  return (
    <Canvas orthographic flat shadows dpr={[1, 2]} gl={{ antialias: true, alpha: true }}
      camera={{ position: [0, 500, 500], near: 1, far: 3000, zoom: 1 }} style={{ position: "absolute", inset: 0 }}>
      <ComicSync />
      <Lights />
      <Driver rig={rig} pins={pins} />
      <Highlights rig={rig} />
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
      <ZolliPlaza />
      <Klybeck />
      <Claraplatz />
      <Novartis />
      <Dreispitz />
      <Grossbasel />
      <StJohann />
      <Industry />
      <Uni />
      <Neighbourhood />
      <Birskoepfli />
      <Sports />
    </Canvas>
  );
}
