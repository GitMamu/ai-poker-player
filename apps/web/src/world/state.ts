import { createContext, useContext } from "react";
import { HALL_SPAWN, SPAWN } from "./layout.js";

/**
 * The flow of the experience:
 *   overview → flyIn → explore ⇄ entering → hall ⇄ leaving → explore
 *                                            hall → seating → seated (the poker app takes over)
 */
export type Phase = "overview" | "flyIn" | "explore" | "entering" | "hall" | "leaving" | "seating" | "seated";

/** What the scene changes every frame. Kept outside React so 60 updates a second cause no re-render. */
export type WorldState = {
  phase: Phase;
  /** Seconds since the phase began. */
  phaseTime: number;
  player: { x: number; z: number; yaw: number; speed: number; running: boolean };
  /** Third-person orbit (yaw, elevation, distance) and first-person look (yaw, pitch). */
  orbit: { yaw: number; elevation: number; distance: number };
  look: { yaw: number; pitch: number };
  keys: Set<string>;
  /** Touch joystick, -1…1 on each axis (y up = forward). */
  stick: { x: number; y: number };
  /** 0 closed … 1 open, eased by the scene. */
  casinoDoor: number;
  reducedMotion: boolean;
  listeners: Set<() => void>;
};

export function createWorldState(start: "city" | "hall", reducedMotion: boolean): WorldState {
  const inHall = start === "hall";
  return {
    phase: inHall ? "hall" : "overview",
    phaseTime: 0,
    player: inHall
      ? { x: HALL_SPAWN.x, z: HALL_SPAWN.z - 4, yaw: HALL_SPAWN.yaw, speed: 0, running: false }
      : { x: SPAWN.x, z: SPAWN.z, yaw: SPAWN.yaw, speed: 0, running: false },
    orbit: { yaw: SPAWN.yaw, elevation: 0.36, distance: 7 },
    look: { yaw: HALL_SPAWN.yaw, pitch: -0.08 },
    keys: new Set(),
    stick: { x: 0, y: 0 },
    casinoDoor: 0,
    reducedMotion,
    listeners: new Set()
  };
}

export function setPhase(state: WorldState, phase: Phase) {
  if (state.phase === phase) return;
  state.phase = phase;
  state.phaseTime = 0;
  for (const listener of state.listeners) listener();
}

export const inHall = (phase: Phase) => phase === "hall" || phase === "seating" || phase === "seated" || phase === "leaving";

export const WorldContext = createContext<WorldState | null>(null);

export function useWorld(): WorldState {
  const state = useContext(WorldContext);
  if (!state) throw new Error("useWorld outside the world");
  return state;
}
