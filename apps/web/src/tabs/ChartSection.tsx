import { useState } from "react";
import type { BotInfo, BotRef } from "../bots.js";
import { CHART_RANKS, CHART_SPOTS, rankLetter, type ChartCell, type ChartSpot } from "../chart.js";
import { NumberInput, SEED_LIMITS, useNumberField } from "../fields.js";
import { useI18n } from "../i18n.js";
import { LAB_LIMITS, type ChartLabResult } from "../lab.js";
import { useLabJob } from "../useLabJob.js";

const MOVES = ["raise", "call", "check", "fold"] as const;
type Move = (typeof MOVES)[number];

/** The cell's colours as bands in proportion to how often the bot made each move. */
function background(cell: ChartCell): string {
  let start = 0;
  const stops = MOVES.filter((move) => cell[move] > 0).map((move) => {
    const end = start + cell[move] * 100;
    const stop = `var(--chart-${move}) ${start}% ${end}%`;
    start = end;
    return stop;
  });
  return stops.length === 1 ? `var(--chart-${MOVES.find((move) => cell[move] > 0)})` : `linear-gradient(to right, ${stops.join(", ")})`;
}

/**
 * Strategy charts (roadmap 2.6): the 13 x 13 grid of starting hands, coloured by what a bot does with each
 * before the flop. Runs in the background worker like the arena, with the seed shown so a chart can be repeated.
 */
export function ChartSection({ bots, toRef }: Readonly<{ bots: readonly BotInfo[]; toRef: (id: string) => BotRef }>) {
  const t = useI18n();
  const c = t.chart;
  const [botId, setBotId] = useState("search");
  const [spot, setSpot] = useState<ChartSpot>("open");
  const samples = useNumberField(10, LAB_LIMITS.chartSamples);
  const seed = useNumberField(7, SEED_LIMITS);
  const job = useLabJob();
  const chosen = bots.some((bot) => bot.id === botId) ? botId : "search";
  const result: ChartLabResult | null = job.state.status === "done" && job.state.result.kind === "chart" ? job.state.result : null;
  const percent = (value: number) => `${t.num(value * 100, 0)}%`;
  const describe = (cell: ChartCell) => `${cell.hand}: ${MOVES.filter((move) => cell[move] > 0).map((move) => `${c.moves[move]} ${percent(cell[move])}`).join(", ")}`;

  return (
    <section className="panel-section chart" aria-label={c.title}>
      <h2>{c.title}</h2>
      <p className="note">{c.intro}</p>
      <div className="field-grid">
        <label className="field">
          <span>{c.bot}</span>
          <select value={chosen} onChange={(event) => { setBotId(event.target.value); job.cancel(); }}>
            {bots.map((bot) => <option key={bot.id} value={bot.id}>{t.botLabel(bot.id)}</option>)}
          </select>
        </label>
        <label className="field">
          <span>{c.spot}</span>
          <select value={spot} onChange={(event) => { setSpot(event.target.value as ChartSpot); job.cancel(); }}>
            {CHART_SPOTS.map((value) => <option key={value} value={value}>{c.spots[value]}</option>)}
          </select>
        </label>
        <NumberInput label={c.samples} field={samples} />
        <NumberInput label={t.startNumber} field={seed} />
      </div>
      <div className="action-row">
        <button type="button" disabled={!samples.valid || !seed.valid || job.state.status === "running"}
          onClick={() => job.run({ kind: "chart", bot: toRef(chosen), spot, samples: samples.value, seed: seed.value })}>{c.run}</button>
        {job.state.status === "running" && <button type="button" className="secondary" onClick={job.cancel}>{t.cancel}</button>}
      </div>
      {job.state.status === "running" && <p className="note" aria-live="polite">{t.runningBackground}</p>}
      {job.state.status === "error" && <p className="error" role="alert">{job.state.message}</p>}
      {result && (
        <div className="result" role="region" aria-label={c.resultLabel(t.botLabel(result.request.bot.id), c.spots[result.request.spot])}>
          <p><strong>{c.heading(t.botLabel(result.request.bot.id), c.spots[result.request.spot])}</strong></p>
          <p>{c.totals(percent(result.chart.totals.raise), percent(result.chart.totals.call + result.chart.totals.check), percent(result.chart.totals.fold))}</p>
          <ul className="chart-legend" aria-label={c.legend}>
            {MOVES.map((move: Move) => <li key={move}><span className={`chart-swatch chart-${move}`} aria-hidden="true" />{c.moves[move]}</li>)}
          </ul>
          <div className="table-scroll">
            <table className="hand-chart">
              <thead>
                <tr><th scope="col"><span className="visually-hidden">{c.corner}</span></th>{CHART_RANKS.map((rank) => <th scope="col" key={rank}>{rankLetter(rank)}</th>)}</tr>
              </thead>
              <tbody>
                {CHART_RANKS.map((rank, row) => (
                  <tr key={rank}>
                    <th scope="row">{rankLetter(rank)}</th>
                    {result.chart.cells.filter((cell) => cell.row === row).map((cell) => (
                      <td key={cell.hand} style={{ background: background(cell) }} title={describe(cell)} aria-label={describe(cell)}>{cell.hand}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="note">{c.note(result.chart.samples, result.chart.seed)}</p>
        </div>
      )}
    </section>
  );
}
