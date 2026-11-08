import type { GameEvent } from "@ai-poker/poker-engine";

export const REPLAY_SPEEDS = [1, 4, 16] as const;
export type ReplaySpeed = (typeof REPLAY_SPEEDS)[number];

function describe(entry: GameEvent | undefined): string {
  if (!entry) return "";
  const payload = (entry.payload ?? {}) as { playerId?: string; action?: { type: string; amount?: number }; street?: string };
  if (entry.type === "action" && payload.action) {
    return `${payload.playerId}: ${payload.action.type}${payload.action.amount === undefined ? "" : ` ${payload.action.amount}`}`;
  }
  if (entry.type === "street-dealt") return `Dealt the ${payload.street}`;
  if (entry.type === "settled") return "Pot paid out";
  if (entry.type === "hand-started") return "Hand started";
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
  const last = history.length;
  return (
    <div className="panel-stack">
      <section className="panel-section">
        <h2>Replay this hand</h2>
        <p className="note">Step through every event of the current hand. Replay only shows the past; it never changes the live hand.</p>
        <div className="action-row replay-controls" aria-label="Replay controls">
          <button className="secondary" aria-label="Go to start" disabled={position <= 1} onClick={() => onSeek(1)}>|&lt;</button>
          <button className="secondary" aria-label="Step back" disabled={position <= 1} onClick={() => onSeek(position - 1)}>&lt;</button>
          <button onClick={onTogglePlay}>{playing ? "Pause" : "Auto-play"}</button>
          <button className="secondary" aria-label="Step forward" disabled={position >= last} onClick={() => onSeek(position + 1)}>&gt;</button>
          <button className="secondary" aria-label="Go to end" disabled={position >= last} onClick={() => onSeek(last)}>&gt;|</button>
        </div>
        <div className="action-row" role="group" aria-label="Replay speed">
          {REPLAY_SPEEDS.map((value) => (
            <button key={value} className={value === speed ? "toggle on" : "toggle"} aria-pressed={value === speed}
              onClick={() => onSpeed(value)}>{value}x</button>
          ))}
        </div>
        <label className="field">
          <span>Event {position} of {last}</span>
          <input type="range" min={1} max={last} value={position} onChange={(event) => onSeek(Number(event.target.value))} />
        </label>
        <p aria-live="polite">{describe(history[position - 1])}</p>
      </section>
    </div>
  );
}
