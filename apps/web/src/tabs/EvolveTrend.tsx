import { useI18n } from "../i18n.js";
import {
  YARDSTICK_BOT_IDS, YARDSTICK_DEALS, hundredths, strategyChange, winRate, type GenerationPoint
} from "../evolveTrend.js";

/**
 * How a breeding run is going: for each finished generation, its best bot's results against the same five
 * built-in bots on the same fresh deals, and how its strategy differs from the previous generation's best bot.
 * `total` is the number of generations while the run is still going, and null once it is finished.
 */
export function EvolveTrend({ points, total }: Readonly<{ points: readonly GenerationPoint[]; total: number | null }>) {
  const t = useI18n();
  const e = t.evolveLive;
  const signed = (change: number, digits: number) =>
    change === 0 ? null : `${change > 0 ? "+" : "-"}${t.num(Math.abs(change) / (digits === 2 ? 100 : 1), digits)}`;
  const shown = (hundredthsValue: number, digits: number) => t.num(hundredthsValue / (digits === 2 ? 100 : 1), digits);

  return (
    <section className="panel-section evolve-live" aria-label={e.title}>
      <h2>{e.title}</h2>
      <p className="note">{e.intro(YARDSTICK_BOT_IDS.map((id) => t.botLabel(id)).join(", "), YARDSTICK_DEALS)}</p>
      {total !== null && (
        <>
          <p className="note" aria-live="polite">{e.progress(points.length, total)}</p>
          <div className="bar" role="progressbar" aria-label={e.title} aria-valuemin={0} aria-valuemax={total} aria-valuenow={points.length}>
            <span style={{ width: `${(points.length / total) * 100}%` }} />
          </div>
        </>
      )}
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">{e.colGeneration}</th><th scope="col">{e.colWinRate}</th><th scope="col">{e.colChips}</th>
              <th scope="col">{e.colCall}</th><th scope="col">{e.colRaise}</th><th scope="col">{e.colBluff}</th>
            </tr>
          </thead>
          {points.map((point, index) => {
              const rate = winRate(point);
              const change = index === 0 ? null : strategyChange(points[index - 1]!.genome, point.genome);
              const call = signed(change?.callThreshold ?? 0, 2);
              const raise = signed(change?.raiseThreshold ?? 0, 2);
              const bluff = signed(change?.bluffFrequency ?? 0, 0);
              // One body for each generation: its numbers, and under them which bot they belong to.
              return (
                <tbody key={point.generation}>
                  <tr>
                    <td>{point.generation}</td>
                    <td>{rate === null ? e.noDecided : `${t.num(rate * 100, 0)}%`}</td>
                    <td>{t.num(point.chipsPerDeal, 2)}<small className="range">{e.rangeLabel(t.num(point.chipsPerDealRange, 2))}</small></td>
                    <td>{shown(hundredths(point.genome.callThreshold), 2)}{call && <small className="delta">({call})</small>}</td>
                    <td>{shown(hundredths(point.genome.raiseThreshold), 2)}{raise && <small className="delta">({raise})</small>}</td>
                    <td>{shown(hundredths(point.genome.bluffFrequency), 0)}%{bluff && <small className="delta">({bluff})</small>}</td>
                  </tr>
                  <tr className="best">
                    <td colSpan={6}>{e.colBest}: {point.leaderId} · {e.counts(point.dealsWon, point.dealsLost, point.dealsTied)}</td>
                  </tr>
                </tbody>
              );
            })}
        </table>
      </div>
      <p className="note">{e.note}</p>
      <p className="note">{e.noteBest}</p>
    </section>
  );
}
