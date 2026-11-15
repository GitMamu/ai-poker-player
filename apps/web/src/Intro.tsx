import { useEffect, useRef, useState } from "react";
import { initialLang, makeI18n } from "./i18n.js";
import "./intro.css";

/**
 * Onboarding: an 8-bit arcade poker machine. Click the coin, it drops into the slot,
 * the screen deals a table, then the camera dives into the screen and the real app shows.
 * Shown once per browser session; add `?intro` to the URL to see it again.
 */
type Phase = "idle" | "inserting" | "credit" | "opening";

const SESSION_KEY = "ai-poker-intro-seen";

export function shouldShowIntro(): boolean {
  try {
    if (new URLSearchParams(window.location.search).has("intro")) return true;
    return window.sessionStorage.getItem(SESSION_KEY) !== "1";
  } catch {
    return true;
  }
}

function markSeen() {
  try { window.sessionStorage.setItem(SESSION_KEY, "1"); } catch { /* storage blocked: show again next time */ }
}

export function Intro({ onDone }: { onDone: () => void }) {
  const [t] = useState(() => makeI18n(initialLang()).intro);
  const [phase, setPhase] = useState<Phase>("idle");
  const coinRef = useRef<HTMLButtonElement>(null);
  const fast = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const finish = () => { markSeen(); onDone(); };

  useEffect(() => { coinRef.current?.focus(); }, []);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") finish(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    const step = (ms: number) => (fast ? Math.min(ms, 150) : ms);
    let timer: number | undefined;
    if (phase === "inserting") timer = window.setTimeout(() => setPhase("credit"), step(900));
    if (phase === "credit") timer = window.setTimeout(() => setPhase("opening"), step(1500));
    if (phase === "opening") timer = window.setTimeout(finish, step(1000));
    return () => window.clearTimeout(timer);
  }, [phase]);

  const insert = () => { if (phase === "idle") setPhase("inserting"); };

  return (
    <div className={`intro phase-${phase}`} role="dialog" aria-modal="true" aria-label={t.machine}>
      <div className="cabinet">
        <div className="marquee"><span>AI POKER</span></div>

        <div className="bezel">
          <div className="screen" aria-live="polite">
            {phase === "idle" || phase === "inserting" ? (
              <>
                <p className="screen-logo">♠ ♥ ♣ ♦</p>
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
          </div>
        </div>

        <div className="deck" aria-hidden="true">
          <span className="stick" />
          <span className="knob k1" /><span className="knob k2" /><span className="knob k3" />
        </div>

        <div className="coin-door">
          <div className="slot-plate">
            <span className="slot-led" aria-hidden="true">25¢</span>
            <span className="slot" aria-hidden="true" />
          </div>
          <button ref={coinRef} type="button" className="coin" aria-label={t.coin} onClick={insert}
            disabled={phase !== "idle"}>
            <span aria-hidden="true">$</span>
          </button>
        </div>
      </div>

      <button type="button" className="intro-skip secondary" onClick={finish}>{t.skip}</button>
    </div>
  );
}
