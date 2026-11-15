import type { GameEvent } from "@ai-poker/poker-engine";

export const REPLAY_SPEEDS = [1, 4, 16] as const;
export type ReplaySpeed = (typeof REPLAY_SPEEDS)[number];

function describe(entry: GameEvent | undefined): string {
  if (!entry) return "";
  const payload = (entry.payload ?? {}) as { playerId?: string; action?: { type: string; amount?: number }; street?: string };
  if (entry.type === "action" && payload.action) {
    return `${payload.playerId}: ${payload.action.type}${payload.action.amount === undefined ? "" : ` ${payload.action.amount}`}`;
  }
  if (entry.type === "street-dealt") return `${payload.street} wurde aufgedeckt`;
  if (entry.type === "settled") return "Pot wurde ausbezahlt";
  if (entry.type === "hand-started") return "Hand hat begonnen";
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
        <h2>Diese Hand nochmal anschauen</h2>
        <p className="note">Geh Schritt für Schritt durch die Hand. Das ist nur zum Anschauen. Das laufende Spiel ändert sich dabei nicht.</p>
        <div className="action-row replay-controls" aria-label="Steuerung">
          <button className="secondary" aria-label="Zum Anfang" disabled={position <= 1} onClick={() => onSeek(1)}>|&lt;</button>
          <button className="secondary" aria-label="Einen Schritt zurück" disabled={position <= 1} onClick={() => onSeek(position - 1)}>&lt;</button>
          <button onClick={onTogglePlay}>{playing ? "Pause" : "Abspielen"}</button>
          <button className="secondary" aria-label="Einen Schritt vor" disabled={position >= last} onClick={() => onSeek(position + 1)}>&gt;</button>
          <button className="secondary" aria-label="Zum Ende" disabled={position >= last} onClick={() => onSeek(last)}>&gt;|</button>
        </div>
        <div className="action-row" role="group" aria-label="Tempo">
          {REPLAY_SPEEDS.map((value) => (
            <button key={value} className={value === speed ? "toggle on" : "toggle"} aria-pressed={value === speed}
              onClick={() => onSpeed(value)}>{value}x</button>
          ))}
        </div>
        <label className="field">
          <span>Schritt {position} von {last}</span>
          <input type="range" min={1} max={last} value={position} onChange={(event) => onSeek(Number(event.target.value))} />
        </label>
        <p aria-live="polite">{describe(history[position - 1])}</p>
      </section>
    </div>
  );
}
