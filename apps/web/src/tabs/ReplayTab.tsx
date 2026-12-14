import type { GameEvent } from "@ai-poker/poker-engine";
import { useI18n, type I18n } from "../i18n.js";
import { explainReason, reasonText } from "../botReason.js";
import type { DecisionRecord } from "../review.js";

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

const actionText = (record: DecisionRecord) =>
  `${record.action.type}${record.action.amount === undefined ? "" : ` ${record.action.amount}`}`;

export function ReplayTab({ history, position, playing, speed, decisions, current, equity, onSeek, onTogglePlay, onSpeed }: Readonly<{
  history: readonly GameEvent[];
  position: number;
  playing: boolean;
  speed: ReplaySpeed;
  /** Every player decision in the hand, with the facts at the time (see review.ts). */
  decisions: readonly DecisionRecord[];
  /** The decision at the current step, if this step is one (see decisionAt in review.ts). */
  current: DecisionRecord | undefined;
  /** Win chance (win plus split share) of the current decision's player; null while counting. */
  equity: number | null;
  onSeek: (position: number) => void;
  onTogglePlay: () => void;
  onSpeed: (speed: ReplaySpeed) => void;
}>) {
  const t = useI18n();
  const last = history.length;
  const percent = (value: number) => `${t.num(value * 100, value > 0 && value < 0.1 ? 1 : 0)}%`;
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
      <section className="panel-section" aria-label={t.review.title}>
        <h2>{t.review.title}</h2>
        {current ? (
          <div className="review-facts">
            <p><strong>{t.review.headline(current.playerId, current.actor === "bot" ? t.review.bot : t.review.human, actionText(current), current.street)}</strong></p>
            <p>{t.review.pot(t.review.chips(t.num(current.pot), current.pot))}</p>
            <p>{current.toCall > 0
              ? t.review.toCall(t.review.chips(t.num(current.toCall), current.toCall), percent(current.potOddsNeeded))
              : t.review.freeCheck}</p>
            {current.opponents > 0 && (
              <p>{equity === null ? t.review.computing : t.review.equity(percent(equity), current.opponents)}</p>
            )}
            <p className="note">{t.review.note}</p>
            {current.actor === "bot" && (
              <div className="review-why" aria-label={t.review.why.title}>
                <h3>{t.review.why.title}</h3>
                {current.llm ? (
                  <>
                    {current.llm.reason && <p>{current.llm.reason}</p>}
                    {current.llm.talk && <p>{t.llm.said(current.llm.talk)}</p>}
                    <p className="note">{t.llm.ownWords}</p>
                  </>
                ) : current.reason ? (
                  <>
                    <p>{explainReason(reasonText(current.reason, current.action.type, t.num), t.review.why).join(" ")}</p>
                    {current.reason.strength !== undefined && <p className="note">{t.review.why.scoreNote}</p>}
                  </>
                ) : <p className="note">{t.review.why.missing}</p>}
              </div>
            )}
          </div>
        ) : <p className="note">{t.review.none}</p>}
        {decisions.length > 0 && (
          <>
            <h3>{t.review.listTitle}</h3>
            <ol className="decision-list">
              {decisions.map((decision, index) => (
                <li key={decision.eventIndex}>
                  <button type="button" className={decision === current ? "toggle on" : "toggle"} aria-current={decision === current ? "step" : undefined}
                    onClick={() => onSeek(decision.eventIndex + 1)}>
                    {index + 1}. {decision.playerId} · {actionText(decision)} · {decision.street}
                  </button>
                </li>
              ))}
            </ol>
          </>
        )}
      </section>
    </div>
  );
}
