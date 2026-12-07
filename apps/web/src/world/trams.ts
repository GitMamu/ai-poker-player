/**
 * The tram timetable: where every tram is at any moment, worked out from the clock alone. The
 * renderer draws them there and the walker rides them, so both always agree. Pure TypeScript.
 *
 * A tram drives its route from stop to stop, easing off and on, waits at each stop, and at the
 * last stop turns back the way it came.
 */
export type TramStop = Readonly<{ name: string; at: number }>;
export type TramRoute = Readonly<{
  name: string;
  route: readonly (readonly [number, number])[];
  /** Stops along the route, by distance from its start, in order. */
  stops: readonly TramStop[];
  color: string;
  /** Seconds the whole timetable is shifted by, so trams on different lines don't move in step. */
  offset: number;
}>;
export type TramPose = Readonly<{ x: number; z: number; yaw: number; stop: TramStop | null; next: TramStop }>;

/** Half a tram's length and width: three sections and the noses. */
export const TRAM_HALF = { length: 14, width: 1.25 } as const;
const SPEED = 15;
const DWELL = 9;

/** How long a leg of `d` metres takes, easing out and in. */
const legTime = (d: number) => 3 + (d / SPEED) * 1.15;
const ease = (u: number) => u * u * u * (u * (u * 6 - 15) + 10);

function legs(line: TramRoute) {
  const s = line.stops;
  const order = [...s.map((_, i) => i), ...s.map((_, i) => s.length - 2 - i).filter((i) => i > 0)];
  return order.map((from, k) => {
    const to = order[(k + 1) % order.length]!;
    return { from: s[from]!, to: s[to]!, time: legTime(Math.abs(s[to]!.at - s[from]!.at)) };
  });
}

export function routeLength(route: TramRoute["route"]) {
  let l = 0;
  for (let i = 1; i < route.length; i++) l += Math.hypot(route[i]![0] - route[i - 1]![0], route[i]![1] - route[i - 1]![1]);
  return l;
}

/** The point at distance `d` along a route, and which way the route runs there. */
function along(route: TramRoute["route"], d: number) {
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1]!, b = route[i]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d <= l || i === route.length - 1) {
      const u = Math.min(1, Math.max(0, d / l));
      return { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, yaw: -Math.atan2(b[1] - a[1], b[0] - a[0]) };
    }
    d -= l;
  }
  return { x: route[0]![0], z: route[0]![1], yaw: 0 };
}

/** Where a tram is at `time` seconds, which way it faces, and the stop it waits at (if any). */
export function tramPose(line: TramRoute, time: number): TramPose {
  const ls = legs(line);
  const cycle = ls.reduce((sum, l) => sum + DWELL + l.time, 0);
  let t = (((time + line.offset) % cycle) + cycle) % cycle;
  for (const leg of ls) {
    if (t < DWELL) return { ...along(line.route, leg.from.at), stop: leg.from, next: leg.to };
    t -= DWELL;
    if (t < leg.time) {
      const d = leg.from.at + (leg.to.at - leg.from.at) * ease(t / leg.time);
      return { ...along(line.route, d), stop: null, next: leg.to };
    }
    t -= leg.time;
  }
  return { ...along(line.route, ls[0]!.from.at), stop: ls[0]!.from, next: ls[0]!.to };
}

/** Whether a point is close enough to a tram's side to step on or off. */
export function besideTram(pose: TramPose, x: number, z: number, reach = 2.6) {
  const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw);
  // The tram's length runs along its local x; yaw turns local x to world (cos, -sin).
  const lx = (x - pose.x) * c - (z - pose.z) * s, lz = (x - pose.x) * s + (z - pose.z) * c;
  return Math.abs(lx) < TRAM_HALF.length + 1 && Math.abs(lz) < TRAM_HALF.width + reach;
}

/** The two spots on either side of a tram's middle door, where you step off. */
export function tramDoors(pose: TramPose, out = 2.4): [number, number][] {
  const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw), d = TRAM_HALF.width + out;
  // Local +z in world: (sin, cos).
  return [[pose.x + s * d, pose.z + c * d], [pose.x - s * d, pose.z - c * d]];
}
