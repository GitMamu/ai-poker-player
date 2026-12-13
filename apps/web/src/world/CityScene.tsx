import { useEffect, useMemo, useRef, useState } from "react";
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
import { Railway } from "./environment/Railway.js";
import { Rhine } from "./environment/Rhine.js";
import { Zoo, ZolliPlaza } from "./environment/Zoo.js";
import { Klybeck } from "./environment/Klybeck.js";
import { Claraplatz } from "./environment/Claraplatz.js";
import { Novartis } from "./environment/Novartis.js";
import { Dreispitz } from "./environment/Dreispitz.js";
import { Grossbasel } from "./environment/Grossbasel.js";
import { StJohann } from "./environment/StJohann.js";
import { Industry } from "./environment/Industry.js";
import { Uni } from "./environment/Uni.js";
import { Neighbourhood } from "./environment/Neighbourhood.js";
import { Birskoepfli } from "./environment/Birskoepfli.js";
import { Sports } from "./environment/Sports.js";
import { Roads } from "./environment/Roads.js";
import { StreetProps } from "./environment/StreetProps.js";
import { CASINO, FHMM, FHMM_BLOCKS, FHMM_HEIGHT, ISLAND, MAP } from "./layout.js";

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

/** The moon, and soft sky light. */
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

/** Everything the city is made of, the same in both views. */
function City({ onPick, hover, onHover }: { onPick?: (place: Place) => void; hover?: Place | null; onHover?: (place: Place | null) => void }) {
  return (
    <>
      <Ground />
      <Roads />
      <Houses />
      <Pickable place="fhmm" onPick={onPick} hover={hover} onHover={onHover}><FHMMCampus /></Pickable>
      <Pickable place="casino" onPick={onPick} hover={hover} onHover={onHover}><AICasino /></Pickable>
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
    </>
  );
}

export function CityScene({ interactive = true, onPick, hover, onHover, labels }: { interactive?: boolean; onPick?: (place: Place) => void; hover?: Place | null; onHover?: (place: Place | null) => void; labels?: React.RefObject<Partial<Record<Place, HTMLElement | null>>> }) {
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
      <City onPick={onPick} hover={hover} onHover={onHover} />
      {labels && <LabelTracker labels={labels} />}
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

/** The two places you can open from the city: FHMM teaches, the casino plays. */
export type Place = "fhmm" | "casino";
export const PLACES: Record<Place, { name: string; tag: string; text: string; points: string[]; enter: string; tab: string; color: string; at: [number, number, number] }> = {
  fhmm: {
    name: "FHNW FHMM",
    tag: "Learn",
    text: "The school: poker theory and the concepts behind the AI players, step by step.",
    points: ["Hand rankings, odds and pot odds", "How the bots think: strategy and reasoning", "Lessons and a coach that explains your hands"],
    enter: "Go to class",
    tab: "learn",
    color: "#7fd1ff",
    at: [(FHMM.minX + FHMM.maxX) / 2, FHMM_HEIGHT + 8, (FHMM_BLOCKS[0]!.minZ + FHMM_BLOCKS[0]!.maxZ) / 2]
  },
  casino: {
    name: "AI CASINO",
    tag: "Play",
    text: "Sit down at the table and play against the AI agents, or set them against each other.",
    points: ["Play hands against the AI players", "Build your own bots and let them compete", "Watch the agents evolve in the arena"],
    enter: "Enter the casino",
    tab: "play",
    color: "#ffcf7a",
    at: [CASINO.center[0], CASINO.height + 9, CASINO.center[1]]
  }
};

/** Wraps a building so it can be hovered and clicked (a click, not the end of a drag). */
function Pickable({ place, onPick, hover, onHover, children }: { place: Place; onPick?: (place: Place) => void; hover?: Place | null; onHover?: (place: Place | null) => void; children: React.ReactNode }) {
  const on = hover === place;
  useEffect(() => {
    if (!on) return;
    document.body.style.cursor = "pointer";
    return () => { document.body.style.cursor = ""; };
  }, [on]);
  if (!onPick) return <>{children}</>;
  return (
    <group
      onPointerOver={(e) => { e.stopPropagation(); onHover?.(place); }}
      onPointerOut={() => onHover?.(null)}
      onClick={(e) => { e.stopPropagation(); if (e.delta < 6) onPick(place); }}
    >
      {children}
    </group>
  );
}

/** Keeps each place's label (a page element) over its building as the camera moves. */
function LabelTracker({ labels }: { labels: React.RefObject<Partial<Record<Place, HTMLElement | null>>> }) {
  const { camera, size } = useThree();
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    for (const place of Object.keys(PLACES) as Place[]) {
      const el = labels.current?.[place];
      if (!el) continue;
      v.set(...PLACES[place].at).project(camera);
      el.style.transform = `translate(-50%, -50%) translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px)`;
      el.style.visibility = Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05 ? "hidden" : "visible";
    }
  });
  return null;
}

/** Where a place opens in the app. */
export function placeUrl(place: Place) {
  return `${location.pathname}?tab=${PLACES[place].tab}`;
}

/** A full-screen preview of the city, opened with ?city. Click FHMM to learn, the casino to play. */
export default function CityPreview() {
  const [hover, setHover] = useState<Place | null>(null);
  const [open, setOpen] = useState<Place | null>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const labels = useRef<Partial<Record<Place, HTMLElement | null>>>({});
  const card = open ? PLACES[open] : null;
  return (
    <div style={{ position: "fixed", inset: 0, background: "radial-gradient(ellipse at 60% 35%, #26315a 0%, #141a30 55%, #0b0e1c 100%)" }}>
      <CityScene onPick={setOpen} hover={hover} onHover={setHover} labels={labels} />
      {(Object.keys(PLACES) as Place[]).map((place) => {
        const p = PLACES[place], on = hover === place || open === place;
        return (
          <button key={place} ref={(el) => { labels.current[place] = el; }} onClick={() => setOpen(place)}
            onPointerEnter={() => setHover(place)} onPointerLeave={() => setHover(null)}
            style={{
              position: "absolute", left: 0, top: 0, whiteSpace: "nowrap", cursor: "pointer", visibility: "hidden",
              padding: on ? "9px 15px" : "7px 12px", borderRadius: 999, transition: "padding .15s, background .15s, color .15s",
              background: on ? p.color : "rgba(20,26,48,.88)", color: on ? "#141a30" : p.color, border: `2px solid ${p.color}`,
              font: `700 ${on ? 15 : 13}px/1 system-ui, sans-serif`, letterSpacing: ".04em", boxShadow: "0 6px 18px rgba(0,0,0,.35)"
            }}>
            {p.tag}
          </button>
        );
      })}
      {card && open && (
        <div role="dialog" aria-label={card.name} style={{
          position: "absolute", right: 20, top: 20, width: 340, padding: "20px 22px", borderRadius: 14,
          background: "rgba(16,21,40,.94)", border: `2px solid ${card.color}`, color: "#e3e8f7", font: "400 14px/1.45 system-ui, sans-serif", boxShadow: "0 14px 40px rgba(0,0,0,.45)"
        }}>
          <div style={{ color: card.color, font: "700 12px/1 system-ui, sans-serif", letterSpacing: ".12em", textTransform: "uppercase" }}>{card.tag}</div>
          <div style={{ font: "800 22px/1.2 system-ui, sans-serif", margin: "6px 0 8px" }}>{card.name}</div>
          <div style={{ opacity: 0.9 }}>{card.text}</div>
          <ul style={{ margin: "12px 0 16px", paddingLeft: 18, opacity: 0.85 }}>{card.points.map((t) => <li key={t}>{t}</li>)}</ul>
          <div style={{ display: "flex", gap: 8 }}>
            <a href={placeUrl(open)} style={{ flex: 1, textAlign: "center", padding: "11px 14px", borderRadius: 9, background: card.color, color: "#141a30", font: "700 14px/1 system-ui, sans-serif", textDecoration: "none" }}>{card.enter}</a>
            <button onClick={() => setOpen(null)} style={{ padding: "11px 14px", borderRadius: 9, border: "1px solid #3b466f", background: "transparent", color: "#c9d0e8", font: "600 14px/1 system-ui, sans-serif", cursor: "pointer" }}>Close</button>
          </div>
        </div>
      )}
      <div style={{ position: "absolute", left: 16, bottom: 14, color: "#c9d0e8", font: "500 13px/1.4 system-ui, sans-serif", opacity: 0.85, pointerEvents: "none" }}>
        AI Poker City. Click FHMM to learn, or the AI CASINO to play. Drag to turn, scroll to zoom, right-drag to pan.
      </div>
    </div>
  );
}
