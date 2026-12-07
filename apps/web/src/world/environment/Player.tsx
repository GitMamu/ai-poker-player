import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { angleDelta, damp, spotAt } from "../collision.js";
import { CITY_SPOTS, SPAWN, type CitySpot } from "../layout.js";
import { G, kit } from "../kit.js";
import { kitToon } from "../toon.js";
import { walkWorld, type WalkWorld } from "../walk.js";
import { Inked } from "./common.js";

/** Where the walker is, shared with the lights so the moon's shadows follow them. */
export const walker: { x: number; z: number } = { x: SPAWN.x, z: SPAWN.z };

const WALK = 4.2, RUN = 9, RADIUS = 0.45;
const HEAD = 1.6;
const DIST = { min: 3.2, max: 26, start: 8 };
const PITCH = { min: 0.06, max: 1.35, start: 0.42 };

/** A comic city walker: orange hoodie, jeans, white trainers, a mop of dark hair. */
function useFigure() {
  return useMemo(() => {
    const hoodie = "#ef6a3a", jeans = "#34508a", skin = "#f1c7a0", hair = "#3a2a22", shoe = "#f3f1ea";
    return {
      body: kit([
        { geometry: G.box, color: hoodie, position: [0, 1.17, 0], scale: [0.64, 0.74, 0.38] },
        { geometry: G.box, color: hoodie, position: [0, 1.5, -0.16], scale: [0.5, 0.2, 0.18] },
        { geometry: G.box, color: "#2b2c33", position: [0, 0.82, 0], scale: [0.62, 0.1, 0.36] }
      ]),
      head: kit([
        { geometry: G.sphere, color: skin, position: [0, 1.83, 0], scale: [0.46, 0.5, 0.46] },
        { geometry: G.sphere, color: hair, position: [0, 1.95, -0.04], scale: [0.5, 0.34, 0.5] },
        { geometry: G.box, color: "#1d1e24", position: [-0.09, 1.85, 0.22], scale: [0.05, 0.08, 0.02] },
        { geometry: G.box, color: "#1d1e24", position: [0.09, 1.85, 0.22], scale: [0.05, 0.08, 0.02] }
      ]),
      // Limbs hang from their pivot (hip or shoulder) at the origin.
      leg: kit([
        { geometry: G.box, color: jeans, position: [0, -0.37, 0], scale: [0.22, 0.74, 0.24] },
        { geometry: G.box, color: shoe, position: [0, -0.76, 0.05], scale: [0.24, 0.12, 0.34] }
      ]),
      arm: kit([
        { geometry: G.box, color: hoodie, position: [0, -0.3, 0], scale: [0.17, 0.6, 0.19] },
        { geometry: G.sphere, color: skin, position: [0, -0.64, 0], scale: [0.16, 0.16, 0.16] }
      ])
    };
  }, []);
}

/**
 * The walker and the third-person camera. WASD or the arrow keys walk, Shift runs; drag with the
 * mouse to turn the camera round the walker and tilt it, scroll to bring it closer or further.
 * The camera keeps out of walls by sliding in towards the walker's head.
 */
export function Player({ onSpot }: { onSpot?: (spot: CitySpot | null) => void }) {
  const world: WalkWorld = useMemo(() => walkWorld(), []);
  const figure = useFigure();
  const { camera, gl } = useThree();
  const root = useRef<THREE.Group>(null);
  const limbs = useRef<{ legL: THREE.Group | null; legR: THREE.Group | null; armL: THREE.Group | null; armR: THREE.Group | null; body: THREE.Group | null }>({ legL: null, legR: null, armL: null, armR: null, body: null });
  // ?city&walk&at=x,z starts somewhere else (handy while building the city).
  const at = useMemo(() => new URLSearchParams(location.search).get("at")?.split(",").map(Number), []);
  const start = at && at.length === 2 && at.every(Number.isFinite) && world.free({ x: at[0]!, z: at[1]! }) ? { x: at[0]!, z: at[1]! } : SPAWN;
  const state = useRef({ x: start.x as number, z: start.z as number, heading: SPAWN.yaw as number, yaw: SPAWN.yaw + Math.PI, pitch: PITCH.start, dist: DIST.start, camDist: DIST.start, phase: 0, speed: 0, spot: null as CitySpot | null });
  const keys = useRef(new Set<string>());

  // Keyboard, mouse drag and wheel.
  useEffect(() => {
    const el = gl.domElement;
    const down = (e: KeyboardEvent) => keys.current.add(e.code);
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    const blur = () => keys.current.clear();
    let drag: { x: number; y: number } | null = null;
    const pointerDown = (e: PointerEvent) => { drag = { x: e.clientX, y: e.clientY }; el.setPointerCapture?.(e.pointerId); };
    const pointerMove = (e: PointerEvent) => {
      if (!drag) return;
      const s = state.current;
      s.yaw -= (e.clientX - drag.x) * 0.0055;
      s.pitch = THREE.MathUtils.clamp(s.pitch + (e.clientY - drag.y) * 0.0045, PITCH.min, PITCH.max);
      drag = { x: e.clientX, y: e.clientY };
    };
    const pointerUp = () => { drag = null; };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const s = state.current;
      s.dist = THREE.MathUtils.clamp(s.dist * Math.exp(e.deltaY * 0.0012), DIST.min, DIST.max);
    };
    const menu = (e: Event) => e.preventDefault();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    el.addEventListener("pointerdown", pointerDown);
    window.addEventListener("pointermove", pointerMove);
    window.addEventListener("pointerup", pointerUp);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("contextmenu", menu);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      el.removeEventListener("pointerdown", pointerDown);
      window.removeEventListener("pointermove", pointerMove);
      window.removeEventListener("pointerup", pointerUp);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("contextmenu", menu);
    };
  }, [gl]);

  const tmp = useMemo(() => ({ target: new THREE.Vector3(), cam: new THREE.Vector3() }), []);
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const s = state.current, k = keys.current;
    // Input, relative to where the camera looks.
    const f = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
    const r = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    if (k.has("KeyQ")) s.yaw += dt * 1.8;
    if (k.has("KeyE")) s.yaw -= dt * 1.8;
    const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw), rx = -fz, rz = fx;
    let mx = fx * f + rx * r, mz = fz * f + rz * r;
    const m = Math.hypot(mx, mz);
    const want = m > 0 ? (k.has("ShiftLeft") || k.has("ShiftRight") ? RUN : WALK) : 0;
    s.speed += (want - s.speed) * damp(10, dt);
    if (m > 0) {
      mx /= m; mz /= m;
      s.heading += angleDelta(s.heading, Math.atan2(mx, mz)) * damp(12, dt);
    }
    if (s.speed > 0.05) {
      const dx = Math.sin(s.heading) * s.speed * dt, dz = Math.cos(s.heading) * s.speed * dt;
      const p = world.step({ x: s.x, z: s.z }, dx, dz, RADIUS);
      s.x = p.x; s.z = p.z;
    }
    walker.x = s.x; walker.z = s.z;

    // The figure: face the way you walk, swing arms and legs, bob a little.
    const g = root.current;
    if (g) {
      g.position.set(s.x, 0.15, s.z);
      g.rotation.y = s.heading;
      s.phase += dt * s.speed * 2.1;
      const swing = Math.min(1, s.speed / WALK) * 0.65 * Math.sin(s.phase);
      const L = limbs.current;
      if (L.legL) L.legL.rotation.x = swing;
      if (L.legR) L.legR.rotation.x = -swing;
      if (L.armL) L.armL.rotation.x = -swing * 0.8;
      if (L.armR) L.armR.rotation.x = swing * 0.8;
      if (L.body) L.body.position.y = Math.abs(Math.cos(s.phase)) * 0.05 * Math.min(1, s.speed / WALK);
    }

    // The camera: orbit the head at yaw/pitch/distance, then pull in if a wall is in the way.
    tmp.target.set(s.x, HEAD + 0.15, s.z);
    const off = new THREE.Vector3(Math.sin(s.yaw) * Math.cos(s.pitch), Math.sin(s.pitch), Math.cos(s.yaw) * Math.cos(s.pitch));
    const desired = tmp.cam.copy(tmp.target).addScaledVector(off, s.dist);
    const clear = world.sightLine(tmp.target, desired);
    const allowed = Math.max(0.8, s.dist * clear - 0.3);
    // Pull in at once when blocked, ease back out when clear.
    s.camDist = allowed < s.camDist ? allowed : s.camDist + (allowed - s.camDist) * damp(3, dt);
    camera.position.copy(tmp.target).addScaledVector(off, s.camDist);
    camera.lookAt(tmp.target);

    // Tell the page when we reach FHMM's door or the casino's.
    const spot = spotAt({ x: s.x, z: s.z }, CITY_SPOTS);
    if (spot !== s.spot) { s.spot = spot; onSpot?.(spot); }
  });

  return (
    <group ref={root}>
      <group ref={(el) => { limbs.current.body = el; }}>
        <Inked geometry={figure.body} material={kitToon} />
        <Inked geometry={figure.head} material={kitToon} />
        <group position={[-0.41, 1.5, 0]} ref={(el) => { limbs.current.armL = el; }}><Inked geometry={figure.arm} material={kitToon} /></group>
        <group position={[0.41, 1.5, 0]} ref={(el) => { limbs.current.armR = el; }}><Inked geometry={figure.arm} material={kitToon} /></group>
      </group>
      <group position={[-0.13, 0.8, 0]} ref={(el) => { limbs.current.legL = el; }}><Inked geometry={figure.leg} material={kitToon} /></group>
      <group position={[0.13, 0.8, 0]} ref={(el) => { limbs.current.legR = el; }}><Inked geometry={figure.leg} material={kitToon} /></group>
    </group>
  );
}
