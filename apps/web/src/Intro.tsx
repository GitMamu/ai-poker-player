import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { initialLang, makeI18n } from "./i18n.js";
import "./intro.css";
import { SHARE_PREFIX } from "./shareHand.js";

/**
 * Onboarding: an 8-bit arcade poker machine. Click the coin (or drag it into the slot),
 * it turns edge-on and drops in, the screen deals a table, then the view dives into the
 * screen and the real app shows. Shown once per browser session; `?intro` forces it.
 */
type Phase = "idle" | "inserting" | "credit" | "opening";
type Offset = Readonly<{ x: number; y: number }>;

const SESSION_KEY = "ai-poker-intro-seen";
/** Phase lengths in ms; they match the CSS animations in intro.css. */
const TIMING = { inserting: 1000, credit: 1600, opening: 1000 } as const;
/** A press that moves less than this many pixels counts as a click, not a drag. */
const DRAG_THRESHOLD = 6;

export function shouldShowIntro(): boolean {
  try {
    if (new URLSearchParams(window.location.search).has("intro")) return true;
    // Someone who opens a link to a hand wants the hand, not the coin machine.
    if (window.location.hash.startsWith(SHARE_PREFIX)) return false;
    // Someone who walks in from the city chose a building: take them straight there.
    if (new URLSearchParams(window.location.search).has("tab")) return false;
    return window.sessionStorage.getItem(SESSION_KEY) !== "1";
  } catch {
    return true;
  }
}

function markSeen() {
  try { window.sessionStorage.setItem(SESSION_KEY, "1"); } catch { /* storage blocked: show again next time */ }
}

/** Classic two-note coin chime, square wave, quiet. Only ever called from a click or drag. */
function playCoinSound() {
  try {
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const audio = new AudioCtx();
    const note = (frequency: number, start: number, length: number) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = "square";
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.05, audio.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + start + length);
      osc.connect(gain).connect(audio.destination);
      osc.start(audio.currentTime + start);
      osc.stop(audio.currentTime + start + length);
    };
    note(988, 0, 0.08);
    note(1319, 0.08, 0.35);
    window.setTimeout(() => void audio.close(), 800);
  } catch { /* no audio: the animation still plays */ }
}

export function Intro({ onDone }: { onDone: () => void }) {
  const [t] = useState(() => makeI18n(initialLang()).intro);
  const [phase, setPhase] = useState<Phase>("idle");
  /** Where the coin starts its flight, relative to the slot centre; null = its resting spot. */
  const [from, setFrom] = useState<Offset | null>(null);
  const [drag, setDrag] = useState<Offset | null>(null);
  const [nearSlot, setNearSlot] = useState(false);
  const coinRef = useRef<HTMLButtonElement>(null);
  const slotRef = useRef<HTMLSpanElement>(null);
  const cabinetRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ id: number; startX: number; startY: number; base: Offset; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const fast = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const finish = () => { markSeen(); onDone(); };

  useEffect(() => {
    coinRef.current?.focus({ preventScroll: true });
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => { root.style.overflow = previous; };
  }, []);

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => { if (event.key === "Escape") finish(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (phase === "idle") return;
    if (phase === "opening") {
      // Dive into the real centre of the screen, wherever the layout put it.
      const cabinet = cabinetRef.current?.getBoundingClientRect();
      const screen = screenRef.current?.getBoundingClientRect();
      if (cabinet && screen && cabinetRef.current) {
        const x = ((screen.left + screen.width / 2 - cabinet.left) / cabinet.width) * 100;
        const y = ((screen.top + screen.height / 2 - cabinet.top) / cabinet.height) * 100;
        cabinetRef.current.style.transformOrigin = `${x}% ${y}%`;
      }
    }
    const next: Record<Exclude<Phase, "idle">, () => void> = {
      inserting: () => setPhase("credit"),
      credit: () => setPhase("opening"),
      opening: finish
    };
    const timer = window.setTimeout(next[phase], fast ? 150 : TIMING[phase]);
    return () => window.clearTimeout(timer);
  }, [phase]);

  /** Offset of the coin's centre from the slot's centre, in pixels. */
  const coinOffset = (): Offset => {
    const coin = coinRef.current?.getBoundingClientRect();
    const slot = slotRef.current?.getBoundingClientRect();
    if (!coin || !slot) return { x: 0, y: 0 };
    return {
      x: coin.left + coin.width / 2 - (slot.left + slot.width / 2),
      y: coin.top + coin.height / 2 - (slot.top + slot.height / 2)
    };
  };

  const insert = (start: Offset | null) => {
    if (phase !== "idle") return;
    setFrom(start);
    setDrag(null);
    setNearSlot(false);
    playCoinSound();
    setPhase("inserting");
  };

  const isNearSlot = (offset: Offset) => {
    const size = coinRef.current?.offsetWidth ?? 60;
    return Math.hypot(offset.x, offset.y) < size * 0.9;
  };

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (phase !== "idle" || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointer.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, base: coinOffset(), moved: false };
  };
  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const press = pointer.current;
    if (!press || press.id !== event.pointerId) return;
    const dx = event.clientX - press.startX;
    const dy = event.clientY - press.startY;
    if (!press.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    press.moved = true;
    const offset = { x: press.base.x + dx, y: press.base.y + dy };
    setDrag(offset);
    setNearSlot(isNearSlot(offset));
  };
  const onPointerEnd = (event: PointerEvent<HTMLButtonElement>) => {
    const press = pointer.current;
    if (!press || press.id !== event.pointerId) return;
    pointer.current = null;
    if (!press.moved) return; // a plain click; onClick handles it
    suppressClick.current = true;
    window.setTimeout(() => { suppressClick.current = false; }, 0);
    const offset = { x: press.base.x + event.clientX - press.startX, y: press.base.y + event.clientY - press.startY };
    if (event.type === "pointerup" && isNearSlot(offset)) insert(offset);
    else { setDrag(null); setNearSlot(false); }
  };

  const coinStyle = (drag
    ? { "--dx": `${drag.x}px`, "--dy": `${drag.y}px` }
    : from
      ? { "--fx": `${from.x}px`, "--fy": `${from.y}px` }
      : {}) as CSSProperties;

  return (
    <div className={`intro phase-${phase}`} role="dialog" aria-modal="true" aria-label={t.machine}>
      <div className="intro-floor" aria-hidden="true" />
      <div className="cabinet" ref={cabinetRef}>
        <div className="marquee"><span>AI POKER</span></div>

        <div className="bezel">
          <div className="screen" ref={screenRef} aria-live="polite">
            {phase === "idle" || phase === "inserting" ? (
              <>
                <p className="screen-logo" aria-hidden="true"><span>♠</span><span>♥</span><span>♣</span><span>♦</span></p>
                <p className="screen-blink">{t.insertCoin}</p>
                <p className="screen-small">{phase === "idle" ? t.hint : "· · ·"}</p>
              </>
            ) : (
              <>
                <p className="screen-credit">{phase === "credit" ? t.credit : t.opening}</p>
                <div className="mini-table" aria-hidden="true">
                  <span className="mini-card red">A♥</span>
                  <span className="mini-card">K♠</span>
                  <span className="mini-chip" />
                </div>
              </>
            )}
            <span className="glare" aria-hidden="true" />
          </div>
        </div>

        <div className="deck" aria-hidden="true">
          <span className="stick" />
          <span className="knob k1" /><span className="knob k2" /><span className="knob k3" />
        </div>

        <div className="coin-door">
          <div className={nearSlot ? "slot-plate ready" : "slot-plate"}>
            <span className="slot-led" aria-hidden="true">25¢</span>
            <span className="slot-wrap">
              <span className="slot" ref={slotRef} aria-hidden="true" />
              <button ref={coinRef} type="button" className={drag ? "coin dragging" : "coin"} style={coinStyle}
                aria-label={t.coin} disabled={phase !== "idle"}
                onClick={() => { if (!suppressClick.current) insert(null); }}
                onPointerDown={onPointerDown} onPointerMove={onPointerMove}
                onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
                <span aria-hidden="true">$</span>
              </button>
            </span>
          </div>
          <span className="speaker" aria-hidden="true" />
        </div>
      </div>

      <button type="button" className="intro-skip secondary" onClick={finish}>{t.skip}</button>
    </div>
  );
}
