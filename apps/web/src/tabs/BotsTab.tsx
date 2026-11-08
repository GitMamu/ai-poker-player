import { useState } from "react";
import type { BotInfo, BotRef } from "../bots.js";
import { NumberInput, SEED_LIMITS, formatNumber, percent, useNumberField } from "../fields.js";
import { LAB_LIMITS, type MatchupLabResult } from "../lab.js";
import { useLabJob } from "../useLabJob.js";

export function BotsTab({ bots, toRef }: Readonly<{
  bots: readonly BotInfo[];
  toRef: (id: string) => BotRef;
}>) {
  const [botA, setBotA] = useState("probability");
  const [botB, setBotB] = useState("check-call");
  const deals = useNumberField(1_000, LAB_LIMITS.matchupDeals);
  const seed = useNumberField(42, SEED_LIMITS);
  const job = useLabJob();
  const valid = deals.valid && seed.valid;
  const result = job.state.status === "done" && job.state.result.kind === "matchup" ? job.state.result : null;

  return (
    <div className="panel-stack">
      <section className="panel-section">
        <h2>Bots</h2>
        <ul className="bot-list">
          {bots.map((bot) => <li key={bot.id}><strong>{bot.label}</strong> <span className="note">{bot.description}</span></li>)}
        </ul>
        <p className="note">Pick your table opponent on the Play tab.</p>
      </section>

      <section className="panel-section">
        <h2>Compare two bots</h2>
        <p className="note">Each deal is played twice with seats swapped, so luck of the cards mostly cancels out.</p>
        <div className="field-grid">
          <label className="field">
            <span>Bot A</span>
            <select value={botA} onChange={(event) => setBotA(event.target.value)}>
              {bots.map((bot) => <option key={bot.id} value={bot.id}>{bot.label}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Bot B</span>
            <select value={botB} onChange={(event) => setBotB(event.target.value)}>
              {bots.map((bot) => <option key={bot.id} value={bot.id}>{bot.label}</option>)}
            </select>
          </label>
          <NumberInput label="Deals" field={deals} />
          <NumberInput label="Seed" field={seed} />
        </div>
        <div className="action-row">
          <button disabled={!valid || job.state.status === "running"} onClick={() => job.run({
            kind: "matchup", botA: toRef(botA), botB: toRef(botB), deals: deals.value, seed: seed.value
          })}>Run comparison</button>
          {job.state.status === "running" && <button className="secondary" onClick={job.cancel}>Cancel</button>}
        </div>
        {job.state.status === "running" && <p className="note" aria-live="polite">Running in the background…</p>}
        {job.state.status === "error" && <p className="error" role="alert">{job.state.message}</p>}
        {result && <MatchupResult result={result} />}
      </section>
    </div>
  );
}

function MatchupResult({ result }: Readonly<{ result: MatchupLabResult }>) {
  const { evaluation: e, labelA, labelB } = result;
  const [low, high] = e.confidence95AgentANetChipsPerDeal;
  const verdict = low > 0 ? `${labelA} is ahead.` : high < 0 ? `${labelB} is ahead.`
    : "No clear winner: the 95% range includes 0. Try more deals.";
  const rows = [
    { label: labelA, net: e.agentANetChips, wins: e.agentAWins, telemetry: e.agentATelemetry },
    { label: labelB, net: e.agentBNetChips, wins: e.agentBWins, telemetry: e.agentBTelemetry }
  ];
  return (
    <div className="result" aria-label="Bot comparison result">
      <p><strong>{verdict}</strong></p>
      <p className="note">
        {e.deals.toLocaleString()} deals · {e.mirroredHands.toLocaleString()} hands · seed {e.seed} · ties {e.ties.toLocaleString()}
      </p>
      <p>{labelA} per deal: {formatNumber(e.meanAgentANetChipsPerDeal)} chips (95% range {formatNumber(low)} to {formatNumber(high)})</p>
      <div className="table-scroll">
        <table>
          <thead><tr><th>Bot</th><th>Net chips</th><th>Deals won</th><th>Fold</th><th>Check</th><th>Call</th><th>Raise</th></tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <td>{row.label}</td>
                <td>{row.net.toLocaleString()}</td>
                <td>{row.wins.toLocaleString()}</td>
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
