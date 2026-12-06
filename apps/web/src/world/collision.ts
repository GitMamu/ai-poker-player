import type { Box, Spot } from "./layout.js";

/** Pure movement and visibility maths for the city. No three.js, so it can be tested in Node. */

export type Point = Readonly<{ x: number; z: number }>;
export type Bounds = Readonly<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
export type Vec3 = Readonly<{ x: number; y: number; z: number }>;

/** Pushes a circle (the walker's feet) out of every box it overlaps, then keeps it inside the bounds. */
export function resolveCircle(point: Point, radius: number, boxes: readonly Box[], bounds: Bounds): Point {
  let { x, z } = point;
  // Two passes settle corners where two boxes meet.
  for (let pass = 0; pass < 2; pass++) {
    for (const b of boxes) {
      const nearestX = Math.min(Math.max(x, b.minX), b.maxX);
      const nearestZ = Math.min(Math.max(z, b.minZ), b.maxZ);
      const dx = x - nearestX;
      const dz = z - nearestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq >= radius * radius) continue;
      if (distSq > 1e-9) {
        // Outside the box but closer than the radius: slide along the nearest face or corner.
        const dist = Math.sqrt(distSq);
        x = nearestX + (dx / dist) * radius;
        z = nearestZ + (dz / dist) * radius;
      } else {
        // The centre is inside the box: leave by the nearest face.
        const exits = [
          { d: x - b.minX, x: b.minX - radius, z },
          { d: b.maxX - x, x: b.maxX + radius, z },
          { d: z - b.minZ, x, z: b.minZ - radius },
          { d: b.maxZ - z, x, z: b.maxZ + radius }
        ];
        const best = exits.reduce((a, c) => (c.d < a.d ? c : a));
        x = best.x;
        z = best.z;
      }
    }
  }
  return {
    x: Math.min(Math.max(x, bounds.minX), bounds.maxX),
    z: Math.min(Math.max(z, bounds.minZ), bounds.maxZ)
  };
}

/** Moves by (dx, dz) in steps no longer than the radius, so a fast walker cannot tunnel through a thin wall. */
export function move(point: Point, dx: number, dz: number, radius: number, boxes: readonly Box[], bounds: Bounds): Point {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (radius * 0.9)));
  let current = point;
  for (let i = 0; i < steps; i++) {
    current = resolveCircle({ x: current.x + dx / steps, z: current.z + dz / steps }, radius, boxes, bounds);
  }
  return current;
}

/**
 * How far along the segment from `from` to `to` (0…1) the first box is hit; 1 when nothing is in the way.
 * Boxes stand on the ground (y = 0) and reach up to their height. Used to keep the camera out of walls.
 */
export function segmentHit(from: Vec3, to: Vec3, boxes: readonly Box[]): number {
  const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
  let nearest = 1;
  for (const b of boxes) {
    let tMin = 0;
    let tMax = nearest;
    const axes: [number, number, number, number][] = [
      [from.x, d.x, b.minX, b.maxX],
      [from.y, d.y, 0, b.height],
      [from.z, d.z, b.minZ, b.maxZ]
    ];
    let hit = true;
    for (const [origin, dir, lo, hi] of axes) {
      if (Math.abs(dir) < 1e-9) {
        if (origin < lo || origin > hi) { hit = false; break; }
        continue;
      }
      let t1 = (lo - origin) / dir;
      let t2 = (hi - origin) / dir;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) { hit = false; break; }
    }
    if (hit) nearest = Math.min(nearest, tMin);
  }
  return nearest;
}

/** The closest spot whose circle contains the point, or null. */
export function spotAt<K extends string>(point: Point, spots: Readonly<Record<K, Spot>>): K | null {
  let best: K | null = null;
  let bestDist = Infinity;
  for (const key of Object.keys(spots) as K[]) {
    const spot = spots[key];
    const dist = Math.hypot(point.x - spot.x, point.z - spot.z);
    if (dist <= spot.radius && dist < bestDist) {
      best = key;
      bestDist = dist;
    }
  }
  return best;
}

/** Shortest signed turn from angle a to angle b, in (-π, π]. */
export function angleDelta(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

/** Frame-rate independent smoothing factor: how much of the gap to close this frame. */
export function damp(lambda: number, dt: number): number {
  return 1 - Math.exp(-lambda * dt);
}

/** Smooth 0…1 ease for camera moves. */
export function easeInOut(t: number): number {
  const c = Math.min(Math.max(t, 0), 1);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}
