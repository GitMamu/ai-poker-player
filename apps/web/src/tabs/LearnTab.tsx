import { NumberInput, SEED_LIMITS, useNumberField } from "../fields.js";
import { useI18n } from "../i18n.js";
import { KUHN_GAME_VALUE, LAB_LIMITS, type KuhnLabResult } from "../lab.js";
import { useLabJob } from "../useLabJob.js";

const KUHN_CARDS = ["J", "Q", "K"];

export function LearnTab() {
  const t = useI18n();
  const iterations = useNumberField(3_000, LAB_LIMITS.kuhnIterations);
  const hands = useNumberField(5_000, LAB_LIMITS.kuhnEvaluationHands);
  const seed = useNumberField(42, SEED_LIMITS);
  const job = useLabJob();
  const valid = iterations.valid && hands.valid && seed.valid;
  const result = job.state.status === "done" && job.state.result.kind === "kuhn" ? job.state.result : null;

  return (
    <div className="panel-stack">
      <section className="panel-section">
        <h2>{t.learnTitle}</h2>
        <p className="note">{t.learnIntro}</p>
        <div className="field-grid">
          <NumberInput label={t.trainingRounds} field={iterations} />
          <NumberInput label={t.testGames} field={hands} />
          <NumberInput label={t.startNumber} field={seed} />
        </div>
        <div className="action-row">
          <button disabled={!valid || job.state.status === "running"} onClick={() => job.run({
            kind: "kuhn", iterations: iterations.value, evaluationHands: hands.value, seed: seed.value
          })}>{t.train}</button>
          {job.state.status === "running" && <button className="secondary" onClick={job.cancel}>{t.cancel}</button>}
        </div>
        {job.state.status === "running" && <p className="note" aria-live="polite">{t.trainingBackground}</p>}
        {job.state.status === "error" && <p className="error" role="alert">{job.state.message}</p>}
      </section>
      {result && <KuhnResult result={result} />}
    </div>
  );
}

function KuhnResult({ result }: Readonly<{ result: KuhnLabResult }>) {
  const t = useI18n();
  const worst = Math.max(...result.checkpoints.map((point) => point.exploitability), 1e-9);
  const { cfr, qLearning, untrained } = result.vsCautious;
  const strategyRows = Object.entries(result.cfrStrategy).sort(([a], [b]) => a.localeCompare(b));
  return (
    <>
      <section className="panel-section" aria-label="Learning curve">
        <h2>{t.curveTitle}</h2>
        <p className="note">{t.curveNote}</p>
        <ol className="bars">
          {result.checkpoints.map((point) => (
            <li key={point.iterations}>
              <span>{t.num(point.iterations)}</span>
              <span className="bar"><span style={{ width: `${Math.max(2, (point.exploitability / worst) * 100)}%` }} /></span>
              <span>{t.num(point.exploitability, 3)}</span>
            </li>
          ))}
        </ol>
        <p className="note">{t.expectedValue(t.num(result.cfrExploitability.value, 4), t.num(KUHN_GAME_VALUE, 4))}</p>
      </section>
      <section className="panel-section" aria-label="Test results">
        <h2>{t.testTitle}</h2>
        <p className="note">{t.testSummary(t.num(result.request.evaluationHands), result.request.seed, result.evaluationSeed)}</p>
        <div className="table-scroll">
          <table>
            <thead><tr><th>{t.colBot}</th><th>{t.colChipsPerGame}</th><th>{t.colWonShort}</th><th>{t.colLostShort}</th></tr></thead>
            <tbody>
              {([[t.untrained, untrained], ["Q-learning", qLearning], ["CFR", cfr]] as const).map(([label, value]) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td>{t.num(value.utility, 3)}</td>
                  <td>{t.num(value.wins)}</td>
                  <td>{t.num(value.losses)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note">{t.testNote}</p>
      </section>
      <section className="panel-section" aria-label="Learned strategy">
        <h2>{t.learnedTitle}</h2>
        <div className="table-scroll">
          <table>
            <thead><tr><th>{t.colCard}</th><th>{t.colSituation}</th><th>{t.colBetCall}</th></tr></thead>
            <tbody>
              {strategyRows.map(([key, strategy]) => {
                const [card, history = ""] = key.split(":");
                const aggressive = history === "" || history === "c" ? strategy.bet : strategy.call;
                return (
                  <tr key={key}>
                    <td>{KUHN_CARDS[Number(card)] ?? card}</td>
                    <td>{t.kuhnHistory[history] ?? history}</td>
                    <td>{(aggressive * 100).toFixed(0)}% {history === "" || history === "c" ? t.betWord : t.callWord}</td>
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
