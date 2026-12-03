import { useState } from "react";
import type { BotInfo, BotRef } from "../bots.js";
import { NumberInput, SEED_LIMITS, percent, useNumberField } from "../fields.js";
import { useI18n } from "../i18n.js";
import type { BotSettings } from "../builder.js";
import type { CustomBot } from "../customBots.js";
import { LAB_LIMITS, type MatchupLabResult } from "../lab.js";
import { ArenaSection } from "./ArenaSection.js";
import { ChartSection } from "./ChartSection.js";
import { ExploitSection } from "./ExploitSection.js";
import { CritiqueSection } from "./CritiqueSection.js";
import { BotBuilder } from "./BotBuilder.js";
import { useLabJob } from "../useLabJob.js";

export function BotsTab({ bots, toRef, customBots, onSaveCustom, onDeleteCustom, onPlayCustom }: Readonly<{
  bots: readonly BotInfo[];
  toRef: (id: string) => BotRef;
  /** The bots you built, and what to do with them. */
  customBots: readonly CustomBot[];
  onSaveCustom: (name: string, settings: BotSettings, editingId: string | null) => string | null;
  onDeleteCustom: (id: string) => void;
  onPlayCustom: (id: string) => void;
}>) {
  const t = useI18n();
  const [botA, setBotA] = useState("probability");
  const [botB, setBotB] = useState("check-call");
  // A bot you built can be deleted while it is chosen here (or in another tab): fall back to a bot that exists.
  const chosenA = bots.some((bot) => bot.id === botA) ? botA : "probability";
  const chosenB = bots.some((bot) => bot.id === botB) ? botB : "check-call";
  const deals = useNumberField(1_000, LAB_LIMITS.matchupDeals);
  const seed = useNumberField(42, SEED_LIMITS);
  const job = useLabJob();
  const valid = deals.valid && seed.valid;
  const result = job.state.status === "done" && job.state.result.kind === "matchup" ? job.state.result : null;

  return (
    <div className="panel-stack">
      <BotBuilder customBots={customBots} onSave={onSaveCustom} onDelete={onDeleteCustom} onPlay={onPlayCustom} />
      <section className="panel-section">
        <h2>{t.botsTitle}</h2>
        <ul className="bot-list">
          {bots.map((bot) => <li key={bot.id}><strong>{t.botLabel(bot.id)}</strong> <span className="note">{t.describeBot(bot)}</span></li>)}
        </ul>
        <p className="note">{t.botsPickNote}</p>
      </section>

      <section className="panel-section">
        <h2>{t.compareTitle}</h2>
        <p className="note">{t.compareNote}</p>
        <div className="field-grid">
          <label className="field">
            <span>Bot A</span>
            <select value={chosenA} onChange={(event) => setBotA(event.target.value)}>
              {bots.map((bot) => <option key={bot.id} value={bot.id}>{t.botLabel(bot.id)}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Bot B</span>
            <select value={chosenB} onChange={(event) => setBotB(event.target.value)}>
              {bots.map((bot) => <option key={bot.id} value={bot.id}>{t.botLabel(bot.id)}</option>)}
            </select>
          </label>
          <NumberInput label={t.rounds} field={deals} />
          <NumberInput label={t.startNumber} field={seed} />
        </div>
        <div className="action-row">
          <button disabled={!valid || job.state.status === "running"} onClick={() => job.run({
            kind: "matchup", botA: toRef(chosenA), botB: toRef(chosenB), deals: deals.value, seed: seed.value
          })}>{t.startCompare}</button>
          {job.state.status === "running" && <button className="secondary" onClick={job.cancel}>{t.cancel}</button>}
        </div>
        {job.state.status === "running" && <p className="note" aria-live="polite">{t.runningBackground}</p>}
        {job.state.status === "error" && <p className="error" role="alert">{job.state.message}</p>}
        {result && <MatchupResult result={result} />}
      </section>

      <ArenaSection bots={bots} toRef={toRef} />
      <ChartSection bots={bots} toRef={toRef} />
      <ExploitSection bots={bots} toRef={toRef} />
      <CritiqueSection bots={bots} toRef={toRef} />
    </div>
  );
}

function MatchupResult({ result }: Readonly<{ result: MatchupLabResult }>) {
  const t = useI18n();
  const { evaluation: e } = result;
  const labelA = t.botLabel(result.request.botA.id);
  const labelB = t.botLabel(result.request.botB.id);
  const [low, high] = e.confidence95AgentANetChipsPerDeal;
  const verdict = low > 0 ? t.isBetter(labelA) : high < 0 ? t.isBetter(labelB) : t.noClearWinner;
  const rows = [
    { label: labelA, net: e.agentANetChips, wins: e.agentAWins, telemetry: e.agentATelemetry },
    { label: labelB, net: e.agentBNetChips, wins: e.agentBWins, telemetry: e.agentBTelemetry }
  ];
  return (
    <div className="result" aria-label="Bot comparison result">
      <p><strong>{verdict}</strong></p>
      <p className="note">
        {t.matchupSummary(t.num(e.deals), t.num(e.mirroredHands), e.seed, t.num(e.ties))}
      </p>
      <p>{t.matchupMean(labelA, t.num(e.meanAgentANetChipsPerDeal, 2), t.num(low, 2), t.num(high, 2))}</p>
      {[result.request.botA, result.request.botB].filter((bot) => bot.id === "adaptive" && bot.genome).map((bot, index) => (
        <p key={index} className="note">{t.exploit.usedGenome(`${t.num(bot.genome!.bluffFrequency * 100, 0)}%`)}</p>
      ))}
      <div className="table-scroll">
        <table>
          <thead><tr><th>{t.colBot}</th><th>{t.colChips}</th><th>{t.colWon}</th><th>Fold</th><th>Check</th><th>Call</th><th>Raise</th></tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <td>{row.label}</td>
                <td>{t.num(row.net)}</td>
                <td>{t.num(row.wins)}</td>
                <td>{percent(row.telemetry.folds, row.telemetry.decisions)}</td>
                <td>{percent(row.telemetry.checks, row.telemetry.decisions)}</td>
                <td>{percent(row.telemetry.calls, row.telemetry.decisions)}</td>
                <td>{percent(row.telemetry.raises, row.telemetry.decisions)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
