import { useState } from "react";
import { BUILT_IN_BOTS, type BotInfo, type BotRef } from "../bots.js";
import { NumberInput, SEED_LIMITS, useNumberField } from "../fields.js";
import { useI18n } from "../i18n.js";
import { ARENA_MAX_WORK, LAB_LIMITS, type ArenaLabResult } from "../lab.js";
import { useLabJob } from "../useLabJob.js";

/**
 * The bot arena: pick bots, and every one plays every other on the same deals. The table ranks them by
 * chips won per deal. It runs in a background worker, with a fixed seed shown on the page so a result can
 * be repeated.
 */
export function ArenaSection({ bots, toRef }: Readonly<{
  bots: readonly BotInfo[];
  toRef: (id: string) => BotRef;
}>) {
  const t = useI18n();
  const a = t.arena;
  const [chosen, setChosen] = useState<readonly string[]>(() => BUILT_IN_BOTS.map((bot) => bot.id));
  const deals = useNumberField(200, LAB_LIMITS.arenaDeals);
  const seed = useNumberField(42, SEED_LIMITS);
  const job = useLabJob();
  // Bots you built can be deleted while chosen here: only bots that exist still play.
  const players = bots.filter((bot) => chosen.includes(bot.id));
  const pairs = (players.length * (players.length - 1)) / 2;
  const problem = players.length < LAB_LIMITS.arenaBots.min ? a.tooFew
    : players.length > LAB_LIMITS.arenaBots.max ? a.tooMany(LAB_LIMITS.arenaBots.max)
    : deals.valid && pairs * deals.value > ARENA_MAX_WORK ? a.tooMuch
    : null;
  const valid = problem === null && deals.valid && seed.valid;
  const result: ArenaLabResult | null = job.state.status === "done" && job.state.result.kind === "arena" ? job.state.result : null;
  const toggle = (id: string) => setChosen((current) => (current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]));
  const verdict = (match: ArenaLabResult["matches"][number]) => {
    const [low, high] = match.evaluation.confidence95AgentANetChipsPerDeal;
    return low > 0 ? t.isBetter(t.botLabel(match.botA)) : high < 0 ? t.isBetter(t.botLabel(match.botB)) : t.noClearWinner;
  };

  return (
    <section className="panel-section arena" aria-label={a.title}>
      <h2>{a.title}</h2>
      <p className="note">{a.intro}</p>
      <fieldset className="arena-pick">
        <legend>{a.pick}</legend>
        {bots.map((bot) => (
          <label className="checkbox" key={bot.id}>
            <input type="checkbox" checked={chosen.includes(bot.id)} onChange={() => { toggle(bot.id); job.cancel(); }} />
            {t.botLabel(bot.id)}
          </label>
        ))}
      </fieldset>
      <div className="field-grid">
        <NumberInput label={t.rounds} field={deals} />
        <NumberInput label={t.startNumber} field={seed} />
      </div>
      {problem && <p className="note" role="status">{problem}</p>}
      <div className="action-row">
        <button type="button" disabled={!valid || job.state.status === "running"} onClick={() => job.run({
          kind: "arena", bots: players.map((bot) => toRef(bot.id)), deals: deals.value, seed: seed.value
        })}>{a.run}</button>
        {job.state.status === "running" && <button type="button" className="secondary" onClick={job.cancel}>{t.cancel}</button>}
      </div>
      {job.state.status === "running" && <p className="note" aria-live="polite">{t.runningBackground}</p>}
      {job.state.status === "error" && <p className="error" role="alert">{job.state.message}</p>}
      {result && (
        <div className="result" role="region" aria-label={a.title}>
          <div className="table-scroll">
            <table>
              <thead><tr><th scope="col">{a.colRank}</th><th scope="col">{a.colBot}</th><th scope="col">{a.colScore}</th><th scope="col">{a.colRecord}</th></tr></thead>
              <tbody>
                {result.standings.map((standing, index) => (
                  <tr key={standing.botId}>
                    <td>{index + 1}</td>
                    <td>{t.botLabel(standing.botId)}</td>
                    <td>{t.num(standing.score, 2)}</td>
                    <td>{a.record(standing.beats, standing.loses, standing.even)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details>
            <summary>{a.matches}</summary>
            <ul className="bot-list">
              {result.matches.map((match) => {
                const [low, high] = match.evaluation.confidence95AgentANetChipsPerDeal;
                return (
                  <li key={`${match.botA}-${match.botB}`}>
                    {a.matchLine(t.botLabel(match.botA), t.botLabel(match.botB), t.num(match.evaluation.meanAgentANetChipsPerDeal, 2), t.num(low, 2), t.num(high, 2), verdict(match))}
                  </li>
                );
              })}
            </ul>
          </details>
          <p className="note">{a.note(t.num(result.request.deals), t.num(result.matches[0]?.evaluation.mirroredHands ?? 0), result.request.seed)}</p>
        </div>
      )}
      <p className="note">{a.cfr}</p>
    </section>
  );
}
