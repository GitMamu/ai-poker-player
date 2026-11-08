import { NumberInput, SEED_LIMITS, formatNumber, useNumberField } from "../fields.js";
import { KUHN_GAME_VALUE, LAB_LIMITS, type KuhnLabResult } from "../lab.js";
import { useLabJob } from "../useLabJob.js";

const KUHN_CARDS = ["J", "Q", "K"];
const HISTORY_LABELS: Record<string, string> = {
  "": "acts first",
  c: "after a check",
  b: "facing a bet",
  cb: "checked, then facing a bet"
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
        <h2>Watch a bot learn</h2>
        <p className="note">
          Kuhn poker is a tiny 3-card game (J, Q, K) used to show learning clearly. It is separate from the Hold'em table.
          CFR learns by reviewing its regrets; Q-learning learns from rewards against a fixed cautious opponent.
        </p>
        <div className="field-grid">
          <NumberInput label="Training rounds" field={iterations} />
          <NumberInput label="Test hands" field={hands} />
          <NumberInput label="Seed" field={seed} />
        </div>
        <div className="action-row">
          <button disabled={!valid || job.state.status === "running"} onClick={() => job.run({
            kind: "kuhn", iterations: iterations.value, evaluationHands: hands.value, seed: seed.value
          })}>Train</button>
          {job.state.status === "running" && <button className="secondary" onClick={job.cancel}>Cancel</button>}
        </div>
        {job.state.status === "running" && <p className="note" aria-live="polite">Training in the background…</p>}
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
        <h2>Learning curve (CFR)</h2>
        <p className="note">Exploitability = how much a perfect opponent could win against it. Lower is better; 0 is unbeatable.</p>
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
          Game value for the first player: {formatNumber(result.cfrExploitability.value, 4)} (theory: {formatNumber(KUHN_GAME_VALUE, 4)}).
        </p>
      </section>
      <section className="panel-section" aria-label="Test results">
        <h2>Test vs cautious opponent</h2>
        <p className="note">
          {result.request.evaluationHands.toLocaleString()} hands as first player · training seed {result.request.seed} · test seed {result.evaluationSeed}
        </p>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Policy</th><th>Chips / hand</th><th>W</th><th>L</th></tr></thead>
            <tbody>
              {([["Untrained", untrained], ["Q-learning", qLearning], ["CFR", cfr]] as const).map(([label, value]) => (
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
        <p className="note">Beating one fixed opponent is not the same as being unbeatable — compare with exploitability above.</p>
      </section>
      <section className="panel-section" aria-label="Learned strategy">
        <h2>What CFR learned</h2>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Card</th><th>Situation</th><th>Bet / call</th></tr></thead>
            <tbody>
              {strategyRows.map(([key, strategy]) => {
                const [card, history = ""] = key.split(":");
                const aggressive = history === "" || history === "c" ? strategy.bet : strategy.call;
                return (
                  <tr key={key}>
                    <td>{KUHN_CARDS[Number(card)] ?? card}</td>
                    <td>{HISTORY_LABELS[history] ?? history}</td>
                    <td>{(aggressive * 100).toFixed(0)}% {history === "" || history === "c" ? "bet" : "call"}</td>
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
