import type { GameEvent } from "@ai-poker/poker-engine";
import { useI18n, type I18n } from "../i18n.js";

export const REPLAY_SPEEDS = [1, 4, 16] as const;
export type ReplaySpeed = (typeof REPLAY_SPEEDS)[number];

function describe(entry: GameEvent | undefined, t: I18n): string {
  if (!entry) return "";
  const payload = (entry.payload ?? {}) as { playerId?: string; action?: { type: string; amount?: number }; street?: string };
  if (entry.type === "action" && payload.action) {
    return `${payload.playerId}: ${payload.action.type}${payload.action.amount === undefined ? "" : ` ${payload.action.amount}`}`;
  }
  if (entry.type === "street-dealt") return t.streetDealt(payload.street ?? "");
  if (entry.type === "settled") return t.potPaid;
  if (entry.type === "hand-started") return t.handStarted;
  return entry.type;
}

export function ReplayTab({ history, position, playing, speed, onSeek, onTogglePlay, onSpeed }: Readonly<{
  history: readonly GameEvent[];
  position: number;
  playing: boolean;
  speed: ReplaySpeed;
  onSeek: (position: number) => void;
  onTogglePlay: () => void;
  onSpeed: (speed: ReplaySpeed) => void;
}>) {
  const t = useI18n();
  const last = history.length;
  return (
    <div className="panel-stack">
      <section className="panel-section">
        <h2>{t.replayTitle}</h2>
        <p className="note">{t.replayNote}</p>
        <div className="action-row replay-controls" aria-label={t.controls}>
          <button className="secondary" aria-label={t.toStart} disabled={position <= 1} onClick={() => onSeek(1)}>|&lt;</button>
          <button className="secondary" aria-label={t.stepBack} disabled={position <= 1} onClick={() => onSeek(position - 1)}>&lt;</button>
          <button onClick={onTogglePlay}>{playing ? t.pause : t.play}</button>
          <button className="secondary" aria-label={t.stepForward} disabled={position >= last} onClick={() => onSeek(position + 1)}>&gt;</button>
          <button className="secondary" aria-label={t.toEnd} disabled={position >= last} onClick={() => onSeek(last)}>&gt;|</button>
        </div>
        <div className="action-row" role="group" aria-label={t.speed}>
          {REPLAY_SPEEDS.map((value) => (
            <button key={value} className={value === speed ? "toggle on" : "toggle"} aria-pressed={value === speed}
              onClick={() => onSpeed(value)}>{value}x</button>
          ))}
        </div>
        <label className="field">
          <span>{t.stepOf(position, last)}</span>
          <input type="range" min={1} max={last} value={position} onChange={(event) => onSeek(Number(event.target.value))} />
        </label>
        <p aria-live="polite">{describe(history[position - 1], t)}</p>
      </section>
    </div>
  );
}
