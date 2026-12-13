import * as THREE from "three";
import { MAP } from "../../src/world/layout.js";
import type { Frame } from "./stations.js";

/**
 * The presentation's camera, kept outside React: where it looks (x, z on the ground), how close
 * (orthographic zoom) and from which side (azimuth). Flights between views are eased, and a long
 * flight pulls back a little in the middle, the way map apps fly, so you see where you are going.
 */

/** Seen from the south-south-west and about 34° up, like the city's overview. */
export const ELEVATION = Math.atan2(112, Math.hypot(62, 152));
export const AZIMUTH = Math.atan2(-62, 152);
const DISTANCE = 900;

export type View = { x: number; z: number; zoom: number; az: number };

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** The camera's axes for an azimuth: f looks into the screen, r to the right, u up the screen. */
export function axes(az: number) {
  const back = new THREE.Vector3(Math.sin(az) * Math.cos(ELEVATION), Math.sin(ELEVATION), Math.cos(az) * Math.cos(ELEVATION));
  const f = back.clone().negate();
  const r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize();
  const u = new THREE.Vector3().crossVectors(r, f).normalize();
  return { back, f, r, u };
}

/** The view that fits a frame on a W×H screen, leaving `pad` (a fraction) free round it. */
export function fit(frame: Frame, W: number, H: number, az: number, pad = 0.18): View {
  const { f, r, u } = axes(az);
  let r0 = Infinity, r1 = -Infinity, u0 = Infinity, u1 = -Infinity;
  const p = new THREE.Vector3();
  for (const x of [frame.minX, frame.maxX]) for (const z of [frame.minZ, frame.maxZ]) for (const y of [0, frame.height]) {
    p.set(x, y, z);
    const pr = p.dot(r), pu = p.dot(u);
    r0 = Math.min(r0, pr); r1 = Math.max(r1, pr); u0 = Math.min(u0, pu); u1 = Math.max(u1, pu);
  }
  const zoom = Math.min((W * (1 - pad)) / (r1 - r0), (H * (1 - pad)) / (u1 - u0));
  // The point in the middle of the frame's picture, slid along the view line down to the ground.
  const c = r.clone().multiplyScalar((r0 + r1) / 2).addScaledVector(u, (u0 + u1) / 2);
  c.addScaledVector(f, -c.y / f.y);
  return { x: c.x, z: c.z, zoom, az };
}

type Flight = { from: View; to: View; t: number; duration: number; dip: number; done?: () => void };

export class Rig {
  view: View = { x: 0, z: -250, zoom: 1, az: AZIMUTH };
  W = 1;
  H = 1;
  flight: Flight | null = null;
  /** Slow sway while slides are open, so the city behind them stays alive. */
  sway = 0;
  /** Station ids to outline on the ground, and how strongly. */
  highlight: string | null = null;

  flyTo(to: View, done?: () => void) {
    const from = { ...this.view };
    // Distance in screen widths at the wider of the two zooms decides how long and how far out.
    const metres = Math.hypot(to.x - from.x, to.z - from.z);
    const screens = metres / (this.W / Math.min(from.zoom, to.zoom));
    const duration = Math.min(2.4, 1.1 + screens * 0.35);
    this.flight = { from, to, t: 0, duration, dip: Math.min(0.45, screens * 0.12), done };
  }

  get flying() {
    return this.flight !== null;
  }

  /** Turns the slow sway on (slides open) or lets it settle back. */
  swaying = false;
  private time = 0;

  /** Advances a flight; call every frame. */
  step(dt: number) {
    this.time += dt;
    const sway = this.swaying ? 0.07 * Math.sin(this.time * 0.3) : 0;
    this.sway += (sway - this.sway) * Math.min(1, dt * 1.5);
    const fl = this.flight;
    if (!fl) return;
    fl.t = Math.min(1, fl.t + dt / fl.duration);
    const k = ease(fl.t);
    const { from, to } = fl;
    this.view = {
      x: from.x + (to.x - from.x) * k,
      z: from.z + (to.z - from.z) * k,
      // Zoom moves evenly in scale, and pulls back in the middle of a long flight.
      zoom: Math.exp(Math.log(from.zoom) + (Math.log(to.zoom) - Math.log(from.zoom)) * k) * (1 - fl.dip * Math.sin(Math.PI * k)),
      az: from.az + (to.az - from.az) * k
    };
    if (fl.t >= 1) {
      this.flight = null;
      fl.done?.();
    }
  }

  /** Where a screen pixel meets the horizontal plane at height y. */
  ground(px: number, py: number, y = 0) {
    const { f, r, u } = axes(this.view.az);
    const p = new THREE.Vector3(this.view.x, 0, this.view.z)
      .addScaledVector(r, (px - this.W / 2) / this.view.zoom)
      .addScaledVector(u, -(py - this.H / 2) / this.view.zoom);
    return p.addScaledVector(f, (y - p.y) / f.y);
  }

  /** Drag the map by a pixel delta. */
  pan(dx: number, dy: number) {
    const { f, r } = axes(this.view.az);
    const g = new THREE.Vector3(f.x, 0, f.z).normalize();
    const s = 1 / this.view.zoom;
    this.view.x += -r.x * dx * s + (g.x * dy * s) / Math.sin(ELEVATION);
    this.view.z += -r.z * dx * s + (g.z * dy * s) / Math.sin(ELEVATION);
    this.clamp();
  }

  /** Zoom by a factor, keeping the ground under the cursor where it is. */
  zoomAt(factor: number, px: number, py: number, min: number) {
    const before = this.ground(px, py);
    this.view.zoom = Math.max(min, Math.min(40, this.view.zoom * factor));
    const after = this.ground(px, py);
    this.view.x += before.x - after.x;
    this.view.z += before.z - after.z;
    this.clamp();
  }

  clamp() {
    const M = 60;
    this.view.x = Math.max(MAP.minX + M, Math.min(MAP.maxX - M, this.view.x));
    this.view.z = Math.max(MAP.minZ + M, Math.min(MAP.maxZ - M, this.view.z));
  }

  /** Puts the camera where the view says. */
  apply(camera: THREE.OrthographicCamera) {
    const v = this.view;
    const { back } = axes(v.az + this.sway);
    camera.position.set(v.x + back.x * DISTANCE, back.y * DISTANCE, v.z + back.z * DISTANCE);
    camera.up.set(0, 1, 0);
    camera.lookAt(v.x, 0, v.z);
    if (camera.zoom !== v.zoom) {
      camera.zoom = v.zoom;
      camera.updateProjectionMatrix();
    }
  }
}
