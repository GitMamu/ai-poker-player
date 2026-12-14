import { useState } from "react";
import { summarizeCoached, type CoachedDecision } from "./coach.js";
import { useI18n, type I18n } from "./i18n.js";

const actionText = (item: CoachedDecision) =>
  `${item.decision.action.type}${item.decision.action.amount === undefined ? "" : ` ${item.decision.action.amount}`}`;

/** The coach's sentence for one decision, from its numbers only. */
export function coachText(item: CoachedDecision, t: I18n): string {
  const c = t.coach;
  const eq = `${t.num(item.equity * 100, 0)}%`;
  const need = `${t.num(item.needed * 100, 0)}%`;
  const loss = t.num(item.chipsLost, 1);
  switch (item.decision.action.type) {
    case "check": return c.goodCheck;
    case "raise": return item.verdict === "bluff" ? c.bluff(eq) : c.goodRaise(eq);
    case "fold":
      if (item.freeFold) return c.freeFold(eq, loss);
      return item.verdict === "mistake" ? c.mistakeFold(eq, need, loss) : item.verdict === "close" ? c.close(eq, need) : c.goodFold(eq, need);
    default:
      return item.verdict === "mistake" ? c.mistakeCall(eq, need, loss) : item.verdict === "close" ? c.close(eq, need) : c.goodCall(eq, need);
  }
}

/**
 * Shown under the result of a finished hand when Coach mode is on. `coached` is null while the
 * coach is still counting; `available` is false for hands the coach does not review.
 */
/**
 * Ask the coach (roadmap 5.4): a question about the hand, answered by the language model from the hand record.
 * `ask` resolves to null when the model's answer used a number the record does not have; then the coach's own
 * sentences above stand, and the panel says so instead of showing the answer.
 */
function CoachAsk({ ask }: Readonly<{ ask: (question: string) => Promise<string | null> }>) {
  const t = useI18n();
  const [question, setQuestion] = useState("");
  const [state, setState] = useState<{ question: string; answer: string | null } | "waiting" | null>(null);
  const send = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || state === "waiting") return;
    setState("waiting");
    ask(trimmed).then((answer) => setState({ question: trimmed, answer }), () => setState({ question: trimmed, answer: null }));
    setQuestion("");
  };
  return (
    <div className="coach-ask" aria-label={t.coach.askTitle}>
      <h3>{t.coach.askTitle}</h3>
      <div className="action-row">
        {t.coach.askSuggestions.map((suggestion) => (
          <button key={suggestion} type="button" className="secondary" disabled={state === "waiting"} onClick={() => send(suggestion)}>{suggestion}</button>
        ))}
      </div>
      <form className="action-row" onSubmit={(submit) => { submit.preventDefault(); send(question); }}>
        <input type="text" value={question} maxLength={200} aria-label={t.coach.askInput} placeholder={t.coach.askPlaceholder}
          disabled={state === "waiting"} onChange={(change) => setQuestion(change.target.value)} />
        <button type="submit" className="secondary" disabled={state === "waiting" || !question.trim()}>{t.coach.askSend}</button>
      </form>
      {state === "waiting" && <p className="helper-wait" role="status">{t.coach.askThinking}</p>}
      {state && state !== "waiting" && (
        <div role="status">
          <p><strong>{state.question}</strong></p>
          {state.answer ? <><p>{state.answer}</p><p className="note">{t.coach.askNote}</p></> : <p className="note">{t.coach.askFailed}</p>}
        </div>
      )}
    </div>
  );
}

export function CoachPanel({ coached, available, ask }: Readonly<{
  coached: readonly CoachedDecision[] | null;
  available: boolean;
  /** Ask the coach, when the language model is loaded. */
  ask?: (question: string) => Promise<string | null>;
}>) {
  const t = useI18n();
  const summary = coached ? summarizeCoached(coached) : null;
  return (
    <section className="panel-section coach-panel" aria-label={t.coach.title}>
      <h2>{t.coach.title}</h2>
      {!available ? <p>{t.coach.notAvailable}</p> : !coached || !summary ? <p className="helper-wait">{t.coach.thinking}</p> : (
        <>
          <p><strong>{summary.decisions === 0 ? t.coach.noDecisions
            : summary.mistakes > 0 ? t.coach.mistakes(summary.mistakes, summary.decisions, t.num(summary.chipsLost, 1))
            : t.coach.clean(summary.decisions)}</strong></p>
          <ul className="coach-list">
            {coached.map((item) => (
              <li key={item.decision.eventIndex} className={`coach-${item.verdict}`}>
                {t.coach.line(item.decision.street, actionText(item), coachText(item, t))}
              </li>
            ))}
          </ul>
          <p className="note">{t.coach.note}</p>
          {ask && coached.length > 0 && <CoachAsk ask={ask} />}
        </>
      )}
    </section>
  );
}
