import { NumberInput, SEED_LIMITS, formatNumber, useNumberField } from "../fields.js";
import { KUHN_GAME_VALUE, LAB_LIMITS, type KuhnLabResult } from "../lab.js";
import { useLabJob } from "../useLabJob.js";

const KUHN_CARDS = ["J", "Q", "K"];
const HISTORY_LABELS: Record<string, string> = {
  "": "ist zuerst dran",
  c: "nach einem Check",
  b: "Gegner hat gesetzt",
  cb: "erst Check, dann setzt der Gegner"
};

export function LearnTab() {
  const iterations = useNumberField(3_000, LAB_LIMITS.kuhnIterations);
  const hands = useNumberField(5_000, LAB_LIMITS.kuhnEvaluationHands);
  const seed = useNumberField(42, SEED_LIMITS);
  const job = useLabJob();
  const valid = iterations.valid && hands.valid && seed.valid;
  const result = job.state.status === "done" && job.state.result.kind === "kuhn" ? job.state.result : null;

  return (
    <div className="panel-stack">
      <section className="panel-section">
        <h2>Schau einem Bot beim Lernen zu</h2>
        <p className="note">
          Hier lernt ein Bot ein Mini-Poker mit nur 3 Karten (J, Q, K). Das hat nichts mit dem Tisch links zu tun.
          Zwei Arten zu lernen: CFR schaut zurück und merkt sich, was es besser hätte machen sollen.
          Q-Learning lernt durch Belohnung: gewinnen ist gut, verlieren ist schlecht.
        </p>
        <div className="field-grid">
          <NumberInput label="Übungsrunden" field={iterations} />
          <NumberInput label="Testspiele" field={hands} />
          <NumberInput label="Startzahl" field={seed} />
        </div>
        <div className="action-row">
          <button disabled={!valid || job.state.status === "running"} onClick={() => job.run({
            kind: "kuhn", iterations: iterations.value, evaluationHands: hands.value, seed: seed.value
          })}>Trainieren</button>
          {job.state.status === "running" && <button className="secondary" onClick={job.cancel}>Abbrechen</button>}
        </div>
        {job.state.status === "running" && <p className="note" aria-live="polite">Trainiert im Hintergrund …</p>}
        {job.state.status === "error" && <p className="error" role="alert">{job.state.message}</p>}
      </section>
      {result && <KuhnResult result={result} />}
    </div>
  );
}

function KuhnResult({ result }: Readonly<{ result: KuhnLabResult }>) {
  const worst = Math.max(...result.checkpoints.map((point) => point.exploitability), 1e-9);
  const { cfr, qLearning, untrained } = result.vsCautious;
  const strategyRows = Object.entries(result.cfrStrategy).sort(([a], [b]) => a.localeCompare(b));
  return (
    <>
      <section className="panel-section" aria-label="Learning curve">
        <h2>Lernkurve (CFR)</h2>
        <p className="note">Die Zahl zeigt, wie viel ein perfekter Gegner gegen den Bot gewinnen könnte. Je kleiner, desto besser. 0 heisst: nicht zu schlagen.</p>
        <ol className="bars">
          {result.checkpoints.map((point) => (
            <li key={point.iterations}>
              <span>{point.iterations.toLocaleString()}</span>
              <span className="bar"><span style={{ width: `${Math.max(2, (point.exploitability / worst) * 100)}%` }} /></span>
              <span>{formatNumber(point.exploitability, 3)}</span>
            </li>
          ))}
        </ol>
        <p className="note">
          Erwarteter Gewinn für den ersten Spieler: {formatNumber(result.cfrExploitability.value, 4)} (laut Theorie: {formatNumber(KUHN_GAME_VALUE, 4)}).
        </p>
      </section>
      <section className="panel-section" aria-label="Test results">
        <h2>Test gegen einen vorsichtigen Gegner</h2>
        <p className="note">
          {result.request.evaluationHands.toLocaleString()} Spiele als erster Spieler · Startzahl Übung {result.request.seed} · Startzahl Test {result.evaluationSeed}
        </p>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Bot</th><th>Chips pro Spiel</th><th>Gew.</th><th>Verl.</th></tr></thead>
            <tbody>
              {([["Ungeübt", untrained], ["Q-learning", qLearning], ["CFR", cfr]] as const).map(([label, value]) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td>{formatNumber(value.utility, 3)}</td>
                  <td>{value.wins.toLocaleString()}</td>
                  <td>{value.losses.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note">Einen bestimmten Gegner zu schlagen heisst noch nicht, unschlagbar zu sein. Dafür zählt die Lernkurve oben.</p>
      </section>
      <section className="panel-section" aria-label="Learned strategy">
        <h2>Was CFR gelernt hat</h2>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Karte</th><th>Situation</th><th>Setzen / Mitgehen</th></tr></thead>
            <tbody>
              {strategyRows.map(([key, strategy]) => {
                const [card, history = ""] = key.split(":");
                const aggressive = history === "" || history === "c" ? strategy.bet : strategy.call;
                return (
                  <tr key={key}>
                    <td>{KUHN_CARDS[Number(card)] ?? card}</td>
                    <td>{HISTORY_LABELS[history] ?? history}</td>
                    <td>{(aggressive * 100).toFixed(0)}% {history === "" || history === "c" ? "setzen" : "mitgehen"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
