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
export function CoachPanel({ coached, available }: Readonly<{ coached: readonly CoachedDecision[] | null; available: boolean }>) {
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
        </>
      )}
    </section>
  );
}
