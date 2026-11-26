import { VERDICT_MARGIN, type CoachedDecision } from "./coach.js";
import { coachText } from "./CoachPanel.js";
import { useI18n } from "./i18n.js";
import { LESSONS, type Lesson, type LessonFacts, type LessonProgress } from "./tutorial.js";

/**
 * The guided hands: the list of lessons, and while one is being played a box that says what to look at,
 * explains the buttons you may press, shows the numbers for the decision you face, and judges your last move.
 * Everything in the box comes from the game state and the coach's rules, not from text written for one hand.
 */
export function TutorialSection({ progress, run, facts, equity, decisions, feedback, net, onStart, onNext, onLeave }: Readonly<{
  progress: LessonProgress;
  /** The lesson being played, or null when none is. */
  run: Lesson | null;
  /** Your decision right now; null when it is not your turn or the hand is over. */
  facts: LessonFacts | null;
  /** Your chance to win at this decision; null while it is being counted. */
  equity: number | null;
  /** How many decisions you have made in this hand. */
  decisions: number;
  /** Your last move, judged; "unjudged" when you moved before your chance to win was counted. */
  feedback: CoachedDecision | "unjudged" | null;
  /** Chips won or lost once the hand is over, otherwise null. */
  net: number | null;
  onStart: (id: string) => void;
  onNext: () => void;
  onLeave: () => void;
}>) {
  const t = useI18n();
  const l = t.tutorial;
  const pct = (value: number) => `${t.num(value * 100, 0)}%`;
  const index = run ? LESSONS.findIndex((lesson) => lesson.id === run.id) : -1;
  const text = run ? l.lessons[run.id]! : null;
  const last = index === LESSONS.length - 1;
  const allDone = LESSONS.every((lesson) => progress[lesson.id] !== undefined);

  return (
    <section className="panel-section tutorial" aria-label={l.title}>
      <h2>{l.title}</h2>
      {!run ? (
        <>
          <p className="note">{l.intro}</p>
          <ol className="lesson-list">
            {LESSONS.map((lesson, position) => (
              <li key={lesson.id}>
                <span>{position + 1}. {l.lessons[lesson.id]!.title}{progress[lesson.id] !== undefined ? ` ✓ ${l.done}` : ""}</span>
                <button type="button" className={progress[lesson.id] !== undefined ? "secondary" : undefined} onClick={() => onStart(lesson.id)}>
                  {progress[lesson.id] !== undefined ? l.again : l.start}
                </button>
              </li>
            ))}
          </ol>
          {allDone && <p><strong>{l.allDone}</strong></p>}
        </>
      ) : (
        <>
          <h3>{l.lessonOf(index + 1, LESSONS.length)}: {text!.title}</h3>
          <p className="note">{text!.goal}</p>

          {net === null && facts && (
            <div className="lesson-now" aria-live="polite">
              {decisions === 0 && <p><strong>{text!.first}</strong></p>}
              <p>{l.yourHand(t.handNames[facts.category] ?? facts.category)} {facts.board.length === 0 ? l.noBoard : ""}</p>
              {facts.toCall > 0
                ? <p>{t.helper.potOdds(t.num(facts.toCall), t.num(facts.pot), pct(facts.needed))}</p>
                : <p>{t.helper.freeCheck}</p>}
              <p>{equity === null ? l.counting : l.chance(pct(equity), facts.opponents)}</p>
              {equity !== null && facts.toCall > 0 && (
                <p><strong>{equity > facts.needed + VERDICT_MARGIN ? t.helper.goodCall
                  : equity < facts.needed - VERDICT_MARGIN ? t.helper.badCall
                  : t.coach.close(pct(equity), pct(facts.needed))}</strong></p>
              )}
              <h3>{l.buttonsTitle}</h3>
              <ul className="coach-list">
                {facts.actions.map((action) => <li key={action.type}>{l.actions[action.type]}</li>)}
              </ul>
            </div>
          )}

          {feedback && (
            <div className="lesson-feedback">
              <h3>{l.moveTitle}</h3>
              {feedback === "unjudged"
                ? <p className="note">{l.unjudged}</p>
                : <p className={`coach-${feedback.verdict}`}>{coachText(feedback, t)}</p>}
            </div>
          )}

          {net !== null && (
            <div className="lesson-end">
              <p><strong>{l.result(net, t.num(Math.abs(net)))}</strong></p>
              <h3>{l.takeawayTitle}</h3>
              <p>{text!.takeaway}</p>
              {allDone && <p><strong>{l.allDone}</strong></p>}
            </div>
          )}

          <div className="action-row">
            {net !== null && !last && <button type="button" onClick={onNext}>{l.next}</button>}
            {net !== null && <button type="button" className="secondary" onClick={() => onStart(run.id)}>{l.again}</button>}
            <button type="button" className="secondary" onClick={onLeave}>{l.leave}</button>
          </div>
        </>
      )}
    </section>
  );
}
