import { useState } from "react";
import type { BotInfo, BotRef } from "../bots.js";
import { toJsonLines, type MistakeKind } from "../critique.js";
import { NumberInput, SEED_LIMITS, useNumberField } from "../fields.js";
import { useI18n } from "../i18n.js";
import { LAB_LIMITS, type CritiqueLabResult } from "../lab.js";
import { useLabJob } from "../useLabJob.js";

const KINDS: readonly MistakeKind[] = ["bad-call", "bad-fold", "free-fold"];
const SHOWN = 5;

/**
 * Self-critique (roadmap 2.4): a bot's own decisions in seeded hands, judged with the coach's rules. The
 * flagged mistakes can be downloaded as JSON Lines, to become training data later (roadmap 4.5).
 */
export function CritiqueSection({ bots, toRef }: Readonly<{ bots: readonly BotInfo[]; toRef: (id: string) => BotRef }>) {
  const t = useI18n();
  const c = t.critique;
  const [botId, setBotId] = useState("champion");
  const [opponentId, setOpponentId] = useState("search");
  const deals = useNumberField(100, LAB_LIMITS.critiqueDeals);
  const seed = useNumberField(42, SEED_LIMITS);
  const job = useLabJob();
  const pick = (id: string, fallback: string) => (bots.some((bot) => bot.id === id) ? id : fallback);
  const bot = pick(botId, "champion");
  const opponent = pick(opponentId, "search");
  const result: CritiqueLabResult | null = job.state.status === "done" && job.state.result.kind === "critique" ? job.state.result : null;
  const report = result?.report;
  const percent = (value: number) => `${t.num(value * 100, value > 0 && value < 0.1 ? 1 : 0)}%`;
  const download = () => {
    if (!result) return;
    const blob = new Blob([toJsonLines(result.report.records)], { type: "application/x-ndjson" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `mistakes-${result.request.bot.id}-vs-${result.request.opponent.id}-seed-${result.request.seed}.jsonl`;
    link.click();
    URL.revokeObjectURL(url);
  };
  const select = (label: string, value: string, onChange: (value: string) => void) => (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(event) => { onChange(event.target.value); job.cancel(); }}>
        {bots.map((entry) => <option key={entry.id} value={entry.id}>{t.botLabel(entry.id)}</option>)}
      </select>
    </label>
  );

  return (
    <section className="panel-section critique" aria-label={c.title}>
      <h2>{c.title}</h2>
      <p className="note">{c.intro}</p>
      <div className="field-grid">
        {select(c.bot, bot, setBotId)}
        {select(c.opponent, opponent, setOpponentId)}
        <NumberInput label={t.rounds} field={deals} />
        <NumberInput label={t.startNumber} field={seed} />
      </div>
      <div className="action-row">
        <button type="button" disabled={!deals.valid || !seed.valid || job.state.status === "running"}
          onClick={() => job.run({ kind: "critique", bot: toRef(bot), opponent: toRef(opponent), deals: deals.value, seed: seed.value })}>{c.run}</button>
        {job.state.status === "running" && <button type="button" className="secondary" onClick={job.cancel}>{t.cancel}</button>}
      </div>
      {job.state.status === "running" && <p className="note" aria-live="polite">{t.runningBackground}</p>}
      {job.state.status === "error" && <p className="error" role="alert">{job.state.message}</p>}
      {result && report && (
        <div className="result" role="region" aria-label={c.resultLabel(t.botLabel(result.request.bot.id))}>
          <p><strong>{c.summary(t.botLabel(result.request.bot.id), report.mistakes, report.decisions,
            percent(report.decisions ? report.mistakes / report.decisions : 0), t.num(report.decisions ? 100 * report.chipsLost / report.decisions : 0, 1))}</strong></p>
          <ul className="bot-list">
            {KINDS.map((kind) => <li key={kind}>{c.kinds[kind]}: {report.byKind[kind]}</li>)}
          </ul>
          {report.records.length > 0 && (
            <>
              <h3>{c.worst}</h3>
              <ol className="bot-list">
                {report.records.slice(0, SHOWN).map((record, index) => (
                  <li key={index}>{c.line(record.street, `${record.hole.join(" ")}${record.board.length ? ` | ${record.board.join(" ")}` : ""}`,
                    record.action.type, record.better, percent(record.equity), percent(record.needed), t.num(record.chipsLost, 1))}</li>
                ))}
              </ol>
              <button type="button" className="secondary" onClick={download}>{c.download(report.records.length)}</button>
            </>
          )}
          {report.mistakes === 0 && <p className="note">{c.none}</p>}
          <p className="note">{c.note(t.num(report.hands), result.request.seed)}</p>
        </div>
      )}
    </section>
  );
}
