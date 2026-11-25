import { useEffect, useState } from "react";
import { dailyStreak, dailyTotals, parseDateKey, type DailyChallenge, type DailyResult } from "./daily.js";
import { useI18n } from "./i18n.js";

const RECENT_DAYS = 7;

/**
 * The daily challenge card in the Game tab: today's fixed hand and opponent, your score and streak,
 * and the latest days. Everything shown comes from the results saved in this browser.
 */
export function DailySection({ challenge, results, running, voided, onPlay, onClear }: Readonly<{
  challenge: DailyChallenge;
  results: readonly DailyResult[];
  /** Today's hand is being played right now. */
  running: boolean;
  /** The hand just played did not count, because the opponent or the computer was changed during it. */
  voided: boolean;
  onPlay: () => void;
  onClear: () => void;
}>) {
  const t = useI18n();
  const d = t.daily;
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const signed = (value: number) => `${value > 0 ? "+" : ""}${t.num(value)}`;
  const opponent = t.botLabel(challenge.opponentId);
  const todays = results.find((result) => result.dateKey === challenge.dateKey);
  const totals = dailyTotals(results);
  const streak = dailyStreak(results, challenge.dateKey);
  const recent = results.slice(-RECENT_DAYS).reverse();
  const share = todays ? d.share(challenge.dateKey, opponent, signed(todays.netChips)) : null;
  const midnight = parseDateKey(challenge.dateKey);

  const copy = async () => {
    if (!share) return;
    try {
      await navigator.clipboard.writeText(share);
      setCopied(true);
    } catch {
      // The text is shown above, so it can still be copied by hand.
    }
  };

  return (
    <section className="panel-section daily" aria-label={d.title}>
      <h2>{d.title}</h2>
      <p>{d.today(challenge.dateKey, opponent, t.levels[challenge.level])}</p>
      <p className="note">{d.rule}</p>
      {midnight !== null && <p className="note">{d.resets(t.time(midnight + 86_400_000))}</p>}

      {todays && <p><strong>{d.score(signed(todays.netChips))}</strong></p>}
      {running && <p className="helper-wait">{d.inProgress}</p>}
      {voided && !running && <p role="alert">{d.notCounted}</p>}
      {share && (
        <>
          <p className="share-text"><code>{share}</code></p>
          <button type="button" className="secondary" onClick={copy}>{copied ? d.copied : d.copy}</button>
        </>
      )}
      <div className="action-row">
        <button type="button" className={todays ? "secondary" : undefined} onClick={onPlay}>{todays ? d.practice : d.play}</button>
      </div>

      {totals.played > 0 && (
        <>
          <p>{d.streak(streak)}</p>
          <p>{d.totals(totals.played, totals.wins, signed(totals.netChips))}</p>
          {totals.best && <p>{d.best(signed(totals.best.netChips), totals.best.dateKey)}</p>}
          <h3>{d.historyTitle}</h3>
          <ol className="decision-list">
            {recent.map((result) => (
              <li key={result.dateKey}>
                <span>{d.historyLine(result.dateKey, t.botLabel(result.opponentId), signed(result.netChips))}</span>
              </li>
            ))}
          </ol>
          {confirming ? (
            <>
              <p role="alert">{d.clearAsk(results.length)}</p>
              <div className="action-row">
                <button type="button" onClick={() => { setConfirming(false); onClear(); }}>{d.clearYes}</button>
                <button type="button" className="secondary" onClick={() => setConfirming(false)}>{d.clearNo}</button>
              </div>
            </>
          ) : <button type="button" className="secondary" onClick={() => setConfirming(true)}>{d.clear}</button>}
        </>
      )}
    </section>
  );
}
