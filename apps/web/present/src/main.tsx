import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/rubik";
import "./present.css";
import { Deck } from "./Deck.js";
import { AZIMUTH, fit, Rig } from "./rig.js";
import { Scene } from "./Scene.js";
import { DECK, type Frame, type Lang, STATIONS } from "./stations.js";
import { STADIUM } from "../../src/world/layout.js";

/**
 * The presentation: the city at night as the deck's home screen. Each station is a building; click
 * it (or press →) and the camera flies there and its slides open out of it. Esc, or → past the
 * last slide, closes them and flies back out.
 *
 *   map:    → Space PageDown  next station   ← PageUp  back into the last one   1–9  a station
 *   slides: → Space PageDown  next slide, past the last one on to the next station
 *           ← PageUp          previous slide, before the first one back to the previous station
 *           Esc               back to map
 *   F fullscreen · drag to move the map · scroll to zoom
 */

type Phase = "map" | "flying" | "deck" | "closing";

/** Everything the talk visits, for the overview. */
const ALL: Frame = STATIONS.reduce((a, s) => ({
  minX: Math.min(a.minX, s.frame.minX), maxX: Math.max(a.maxX, s.frame.maxX),
  minZ: Math.min(a.minZ, s.frame.minZ), maxZ: Math.max(a.maxZ, s.frame.maxZ), height: Math.max(a.height, s.frame.height)
}), { minX: Infinity, maxX: STADIUM.maxX as number, minZ: Infinity, maxZ: -Infinity, height: 0 });

const overview = () => fit(ALL, innerWidth, innerHeight, AZIMUTH, 0.08);
/** Each station seen from a slightly different side, so every flight turns a little. */
const stationView = (i: number) => fit(STATIONS[i]!.frame, innerWidth, innerHeight, AZIMUTH + (i % 2 ? 0.28 : -0.22), 0.3);

/** The station whose building is under a screen point, if any. */
function pick(rig: Rig, px: number, py: number) {
  let best: number | null = null, area = Infinity;
  STATIONS.forEach((s, i) => {
    const f = s.frame, m = 8;
    for (const y of [0, f.height * 0.5, f.height]) {
      const p = rig.ground(px, py, y);
      if (p.x > f.minX - m && p.x < f.maxX + m && p.z > f.minZ - m && p.z < f.maxZ + m) {
        const a = (f.maxX - f.minX) * (f.maxZ - f.minZ);
        if (a < area) { area = a; best = i; }
        break;
      }
    }
  });
  return best;
}

function Presentation() {
  const rig = useMemo(() => {
    const r = new Rig();
    const o = overview();
    // Start further out and settle in, as the page opens.
    r.view = { ...o, zoom: o.zoom * 0.55, az: o.az - 0.35 };
    r.W = innerWidth;
    r.H = innerHeight;
    return r;
  }, []);
  const pins = useRef<Record<string, HTMLElement | null>>({});
  const [phase, setPhase] = useState<Phase>("map");
  const [current, setCurrent] = useState<number | null>(null);
  const [slide, setSlide] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [origin, setOrigin] = useState({ x: innerWidth / 2, y: innerHeight / 2 });
  const [hover, setHover] = useState<number | null>(null);
  // German by default; the choice is remembered on this computer.
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem("present-lang") === "en" ? "en" : "de"));
  useEffect(() => { localStorage.setItem("present-lang", lang); document.documentElement.lang = lang; }, [lang]);
  /** The station last opened, for → and ← on the map. */
  const cursor = useRef(-1);
  const minZoom = useRef(0);

  useEffect(() => {
    // ?look=x,z[,zoom] points the camera somewhere fixed (for building the city).
    const look = new URLSearchParams(location.search).get("look")?.split(",").map(Number);
    if (look && look.length >= 2 && look.every(Number.isFinite)) {
      rig.view = { x: look[0]!, z: look[1]!, zoom: look[2] ?? 4, az: AZIMUTH };
      minZoom.current = overview().zoom * 0.8;
      return;
    }
    rig.flyTo(overview());
    minZoom.current = overview().zoom * 0.8;
  }, [rig]);

  rig.highlight = current !== null ? STATIONS[current]!.id : hover !== null ? STATIONS[hover]!.id : null;
  rig.swaying = phase === "deck";

  const open = useCallback((i: number, atSlide = 0) => {
    if (phase !== "map") return;
    cursor.current = i;
    setCurrent(i);
    setSlide(atSlide);
    setDir(1);
    setHover(null);
    setPhase("flying");
    rig.flyTo(stationView(i), () => {
      const pin = pins.current[STATIONS[i]!.id]?.getBoundingClientRect();
      setOrigin(pin ? { x: pin.left + pin.width / 2, y: pin.bottom } : { x: innerWidth / 2, y: innerHeight / 2 });
      setPhase("deck");
    });
  }, [phase, rig]);

  const close = useCallback(() => {
    if (phase !== "deck") return;
    setPhase("closing");
    setTimeout(() => {
      setPhase("flying");
      rig.flyTo(overview(), () => { setPhase("map"); setCurrent(null); });
    }, 600);
  }, [phase, rig]);

  /** From one station's slides straight to another's: the slides close, the camera flies over, the next open. */
  const travel = useCallback((to: number, atSlide: number, d: 1 | -1) => {
    if (phase !== "deck") return;
    setPhase("closing");
    setTimeout(() => {
      cursor.current = to;
      setCurrent(to);
      setSlide(atSlide);
      setDir(d);
      setPhase("flying");
      rig.flyTo(stationView(to), () => {
        const pin = pins.current[STATIONS[to]!.id]?.getBoundingClientRect();
        setOrigin(pin ? { x: pin.left + pin.width / 2, y: pin.bottom } : { x: innerWidth / 2, y: innerHeight / 2 });
        setPhase("deck");
      });
    }, 600);
  }, [phase, rig]);

  // → past a station's last slide goes on to the next station, ← before its first back to the
  // previous station's last slide; only the very start and the very end return to the map.
  const step = useCallback((d: 1 | -1) => {
    if (current === null) return;
    const next = slide + d;
    if (next >= STATIONS[current]!.slides.length) {
      return current + 1 < STATIONS.length ? travel(current + 1, 0, 1) : close();
    }
    if (next < 0) {
      return current > 0 ? travel(current - 1, STATIONS[current - 1]!.slides.length - 1, -1) : close();
    }
    setDir(d);
    setSlide(next);
  }, [current, slide, close, travel]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const k = e.key;
      if (k === "l" || k === "L") { setLang((l) => (l === "de" ? "en" : "de")); return; }
      if (k === "f" || k === "F") {
        if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen();
        return;
      }
      const fwd = k === "ArrowRight" || k === " " || k === "PageDown" || k === "ArrowDown" || k === "Enter";
      const back = k === "ArrowLeft" || k === "PageUp" || k === "ArrowUp" || k === "Backspace";
      if (phase === "deck") {
        if (fwd) step(1);
        else if (back) step(-1);
        else if (k === "Escape") close();
        else return;
      } else if (phase === "map") {
        if (fwd) { if (cursor.current + 1 < STATIONS.length) open(cursor.current + 1); }
        else if (back) { if (cursor.current >= 0) open(cursor.current, STATIONS[cursor.current]!.slides.length - 1); }
        else if (/^[1-9]$/.test(k) && Number(k) <= STATIONS.length) open(Number(k) - 1);
        else if (k === "Escape" || k === "o") rig.flyTo(overview());
        else return;
      } else return;
      e.preventDefault();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [phase, step, close, open, rig]);

  // Dragging moves the map, a click (a drag of a few pixels at most) opens the building under it.
  const drag = useRef<{ x: number; y: number; moved: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if (phase !== "map") return;
    drag.current = { x: e.clientX, y: e.clientY, moved: 0 };
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (phase !== "map") return;
    const d = drag.current;
    if (d) {
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      d.moved += Math.hypot(dx, dy);
      d.x = e.clientX; d.y = e.clientY;
      if (d.moved > 5) { rig.flight = null; rig.pan(dx, dy); }
      return;
    }
    const h = pick(rig, e.clientX, e.clientY);
    if (h !== hover) setHover(h);
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved > 5 || phase !== "map") return;
    const i = pick(rig, e.clientX, e.clientY);
    if (i !== null) open(i);
  };
  const onWheel = (e: React.WheelEvent) => {
    if (phase !== "map") return;
    rig.flight = null;
    rig.zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY, minZoom.current);
  };

  const station = current !== null ? STATIONS[current]! : null;
  return (
    <div className={`present phase-${phase}`} style={{ cursor: hover !== null && phase === "map" ? "pointer" : "grab" }}>
      <div className="world" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onWheel={onWheel}>
        <Scene rig={rig} pins={pins} />
      </div>
      <div className="pins">
        {STATIONS.map((s, i) => (
          <button key={s.id} ref={(el) => { pins.current[s.id] = el; }} className={`pin${hover === i || current === i ? " on" : ""}`}
            style={{ "--accent": s.color } as React.CSSProperties} onClick={() => open(i)}
            onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
            <b>{i + 1}</b>{s.label}
          </button>
        ))}
      </div>
      <header className="masthead">
        <h1>{DECK.title}</h1>
        <p>{DECK.subtitle}</p>
      </header>
      <footer className="mapbar">
        <div className="stations">
          {STATIONS.map((s, i) => (
            <button key={s.id} style={{ "--accent": s.color } as React.CSSProperties} className={i <= cursor.current ? "seen" : ""} onClick={() => open(i)}>
              <b>{i + 1}</b>{s.label}
            </button>
          ))}
        </div>
        <span className="hint">{DECK.hint[lang]}, {DECK.fullscreen[lang]}</span>
      </footer>
      <div className="lang" role="group" aria-label="Sprache / Language">
        {(["de", "en"] as const).map((l) => (
          <button key={l} className={lang === l ? "on" : ""} aria-pressed={lang === l} onClick={() => setLang(l)}>{l.toUpperCase()}</button>
        ))}
      </div>
      {station && current !== null && (phase === "deck" || phase === "closing") && (
        <Deck station={station} n={current + 1} index={slide} dir={dir} origin={origin} closing={phase === "closing"}
          onNext={() => step(1)} onBack={close} lang={lang} />
      )}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><Presentation /></StrictMode>);
