import { useState } from "react";
import { useI18n } from "../i18n.js";
import { MIN_PROFILE_HANDS, type Leak, type Profile } from "../profile.js";
import type { Stats } from "../stats.js";

/** Your numbers from saved hands, and a list of recent hands to watch again. */
export function StatsTab({ stats, storageBlocked, onWatch, onClear, exploit, onPlayAdaptive }: Readonly<{
  stats: Stats;
  /** What an opponent has learned about you (see profile.ts): the profile, your habits, and the Adaptive bot's bluff rate now and normally. */
  exploit: Readonly<{ profile: Profile; leaks: readonly Leak[]; adaptedBluff: number; normalBluff: number }>;
  onPlayAdaptive: () => void;
  /** True when the browser refused to save hands, so they only last until the page closes. */
  storageBlocked: boolean;
  onWatch: (handId: string, position?: number) => void;
  onClear: () => void;
}>) {
  const t = useI18n();
  const s = t.stats;
  const [confirming, setConfirming] = useState(false);
  const percent = (value: number | null) => value === null ? "–" : `${t.num(value * 100, 0)}%`;
  const share = (count: number) => stats.decisions === 0 ? "–" : percent(count / stats.decisions);
  const signed = (value: number) => `${value > 0 ? "+" : ""}${t.num(value)}`;
  const opponents = Object.entries(stats.byOpponent).sort((a, b) => b[1].hands - a[1].hands || a[0].localeCompare(b[0]));

  return (
    <div className="panel-stack">
      <section className="panel-section">
        <h2>{s.title}</h2>
        <p className="note">{s.note}</p>
        {storageBlocked && <p role="alert">{s.blocked}</p>}
        {stats.skipped > 0 && <p className="note">{s.skipped(stats.skipped)}</p>}
        {stats.hands === 0 ? <p>{s.empty}</p> : (
          <dl className="stat-grid">
            <div><dt>{s.played}</dt><dd>{t.num(stats.hands)}</dd></div>
            <div><dt>{s.won}</dt><dd>{t.num(stats.wins)} ({percent(stats.winRate)})</dd></div>
            <div><dt>{s.net}</dt><dd>{signed(stats.netChips)}</dd></div>
            <div><dt>{s.perHand}</dt><dd>{signed(Math.round(stats.chipsPerHand * 100) / 100)}</dd></div>
          </dl>
        )}
      </section>

      {stats.hands > 0 && (
        <>
          <section className="panel-section">
            <h2>{s.mixTitle}</h2>
            <div className="table-scroll">
              <table>
                <thead><tr><th>Fold</th><th>Check</th><th>Call</th><th>Raise</th></tr></thead>
                <tbody>
                  <tr><td>{share(stats.folds)}</td><td>{share(stats.checks)}</td><td>{share(stats.calls)}</td><td>{share(stats.raises)}</td></tr>
                </tbody>
              </table>
            </div>
            <h3>{s.habitsTitle}</h3>
            <dl className="stat-list">
              <div><dt>{s.vpip}</dt><dd>{percent(stats.vpip)}</dd></div>
              <div><dt>{s.pfr}</dt><dd>{percent(stats.pfr)}</dd></div>
              <div><dt>{s.foldToBet}</dt><dd>{stats.foldToBet === null ? s.noData : percent(stats.foldToBet)}</dd></div>
              <div><dt>{s.aggression}</dt><dd>{stats.aggression === null ? s.noData : t.num(stats.aggression, 2)}</dd></div>
            </dl>
          </section>

          <section className="panel-section">
            <h2>{s.coachTitle}</h2>
            {stats.pendingHands > 0 && <p className="note helper-wait">{s.analyzing(stats.pendingHands)}</p>}
            {stats.analyzedHands > 0 && (
              <>
                <p><strong>{stats.coachedDecisions === 0 ? t.coach.noDecisions
                  : stats.mistakes > 0 ? s.mistakesTotal(stats.mistakes, stats.coachedDecisions, t.num(stats.chipsLost, 1))
                  : t.coach.clean(stats.coachedDecisions)}</strong></p>
                <dl className="stat-list">
                  <div><dt>{s.bluffRate}</dt><dd>{stats.bluffRate === null ? s.noData : percent(stats.bluffRate)}</dd></div>
                </dl>
                {stats.worstMistakes.length > 0 && (
                  <>
                    <h3>{s.worstTitle}</h3>
                    <ol className="decision-list">
                      {stats.worstMistakes.map((mistake) => {
                        const action = `${mistake.action.type}${mistake.action.amount === undefined ? "" : ` ${mistake.action.amount}`}`;
                        const loss = t.num(mistake.chipsLost, 1);
                        return (
                          <li key={`${mistake.handId}-${mistake.position}`}>
                            <span>{mistake.freeFold
                              ? s.freeFoldLine(mistake.street, loss)
                              : s.mistakeLine(mistake.street, action, percent(mistake.equity), percent(mistake.needed), loss)}</span>
                            <button type="button" className="secondary" onClick={() => onWatch(mistake.handId, mistake.position)}>{s.watch}</button>
                          </li>
                        );
                      })}
                    </ol>
                  </>
                )}
                <p className="note">{t.coach.note}</p>
              </>
            )}
          </section>

          <section className="panel-section">
            <h2>{t.exploit.title}</h2>
            <p className="note">{t.exploit.intro}</p>
            {!exploit.profile.ready ? <p>{t.exploit.notReady(exploit.profile.hands, MIN_PROFILE_HANDS)}</p> : (
              <>
                {exploit.leaks.length === 0 ? <p>{t.exploit.noLeak}</p> : (
                  <ul className="coach-list">
                    {exploit.leaks.map((leak) => (
                      <li key={leak} className="coach-bluff">
                        {leak === "folds-too-much" ? t.exploit.foldsTooMuch(percent(exploit.profile.foldToBet), exploit.profile.betsFaced)
                          : leak === "calls-too-much" ? t.exploit.callsTooMuch(percent(exploit.profile.foldToBet), exploit.profile.betsFaced)
                          : t.exploit.raisesALot(percent(exploit.profile.pfr))}
                        {" "}
                        <span className="note">{leak === "folds-too-much" ? t.exploit.foldsFix : leak === "calls-too-much" ? t.exploit.callsFix : t.exploit.raisesFix}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <p><strong>{exploit.adaptedBluff !== exploit.normalBluff
                  ? t.exploit.adapted(percent(exploit.adaptedBluff), percent(exploit.normalBluff))
                  : t.exploit.keeps(percent(exploit.normalBluff))}</strong></p>
                <p className="note">{t.exploit.sample(exploit.profile.hands)}</p>
              </>
            )}
            <button type="button" onClick={onPlayAdaptive}>{t.exploit.play}</button>
          </section>

          <section className="panel-section">
            <h2>{s.opponentsTitle}</h2>
            <div className="table-scroll">
              <table>
                <thead><tr><th>{s.colOpponent}</th><th>{s.colHands}</th><th>{s.colWon}</th><th>{s.colChips}</th></tr></thead>
                <tbody>
                  {opponents.map(([id, row]) => (
                    <tr key={id}><td>{t.botLabel(id)}</td><td>{t.num(row.hands)}</td><td>{t.num(row.wins)}</td><td>{signed(row.netChips)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel-section">
            <h2>{s.recentTitle}</h2>
            <ol className="decision-list">
              {stats.recent.map((hand) => (
                <li key={hand.id}>
                  <span>{s.handLine(t.date(hand.savedAt), t.botLabel(hand.opponentId), signed(hand.netChips))}</span>
                  <button type="button" className="secondary" onClick={() => onWatch(hand.id)}>{s.watch}</button>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}

      {(stats.hands > 0 || stats.skipped > 0) && (
        <section className="panel-section">
          {confirming ? (
            <>
              <p role="alert">{s.clearAsk(stats.hands + stats.skipped)}</p>
              <div className="action-row">
                <button type="button" onClick={() => { setConfirming(false); onClear(); }}>{s.clearYes}</button>
                <button type="button" className="secondary" onClick={() => setConfirming(false)}>{s.clearNo}</button>
              </div>
            </>
          ) : <button type="button" className="secondary" onClick={() => setConfirming(true)}>{s.clear}</button>}
        </section>
      )}
    </div>
  );
}
