import { useState } from "react";
import { DEFAULT_SETTINGS, SETTING_MAX, SETTING_MIN, settingStep, settingsToGenome, type BotSettings } from "../builder.js";
import { MAX_CUSTOM_BOTS, cleanName, limitName, type CustomBot } from "../customBots.js";
import { levelForBot } from "../difficulty.js";
import { useI18n } from "../i18n.js";
import type { GauntletLabResult } from "../lab.js";
import { useLabJob } from "../useLabJob.js";

/** Deals per built-in bot in the test, and its seed. A fixed seed, shown on the page, so a result can be repeated. */
export const GAUNTLET_DEALS = 300;
export const GAUNTLET_SEED = 4_242;
const SLIDERS = ["tightness", "aggression", "bluff"] as const;

/**
 * Build your own bot from three sliders, test it against every built-in bot, save it, and play against it.
 * Saved bots live in this browser; the App owns the list and passes the actions in.
 */
export function BotBuilder({ customBots, onSave, onDelete, onPlay }: Readonly<{
  customBots: readonly CustomBot[];
  /** Returns the id of the saved bot, or null when nothing was saved. */
  onSave: (name: string, settings: BotSettings, editingId: string | null) => string | null;
  onDelete: (id: string) => void;
  onPlay: (id: string) => void;
}>) {
  const t = useI18n();
  const b = t.builder;
  const [name, setName] = useState("");
  const [settings, setSettings] = useState<BotSettings>(DEFAULT_SETTINGS);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const job = useLabJob();
  const result: GauntletLabResult | null = job.state.status === "done" && job.state.result.kind === "gauntlet" ? job.state.result : null;
  const genome = settingsToGenome(settings);
  const full = customBots.length >= MAX_CUSTOM_BOTS;
  const editing = customBots.find((bot) => bot.id === editingId) ?? null;

  const change = (key: (typeof SLIDERS)[number], value: number) => {
    setSettings((current) => ({ ...current, [key]: value }));
    setNotice(null);
    job.cancel(); // A result for other settings would be misleading.
  };
  const label = { tightness: b.tightness, aggression: b.aggression, bluff: b.bluff };
  const hint = { tightness: b.tightnessHint, aggression: b.aggressionHint, bluff: b.bluffHint };

  const betterThan = result ? result.rows.filter((row) => row.evaluation.confidence95AgentANetChipsPerDeal[0] > 0).length : 0;

  return (
    <section className="panel-section" aria-label={b.title}>
      <h2>{b.title}</h2>
      <p className="note">{b.intro}</p>
      {editing && <p className="note">{b.editing(t.botLabel(editing.id))}</p>}
      <label className="field">
        <span>{b.name}</span>
        <input type="text" value={name} placeholder={b.namePlaceholder} onChange={(event) => { setName(limitName(event.target.value)); setNotice(null); }} />
      </label>
      {SLIDERS.map((key) => (
        <label className="field slider-field" key={key}>
          <span>{label[key]}: <strong>{b.steps[key]![settingStep(settings[key])]} ({settings[key]})</strong></span>
          <input type="range" min={SETTING_MIN} max={SETTING_MAX} step={1} value={settings[key]} aria-label={label[key]}
            onChange={(event) => change(key, Number(event.target.value))} />
          <small className="note">{hint[key]}</small>
        </label>
      ))}
      <p className="note">{b.preview(t.describeGenome(genome))}</p>

      <div className="action-row">
        <button type="button" disabled={job.state.status === "running"}
          onClick={() => job.run({ kind: "gauntlet", bot: { id: "custom-draft", genome }, deals: GAUNTLET_DEALS, seed: GAUNTLET_SEED })}>{b.test}</button>
        {job.state.status === "running" && <button type="button" className="secondary" onClick={job.cancel}>{t.cancel}</button>}
      </div>
      {job.state.status === "running" && <p className="note" aria-live="polite">{b.testing}</p>}
      {job.state.status === "error" && <p role="alert">{job.state.message}</p>}
      {result && (
        <div className="result" aria-label={b.test}>
          <p><strong>{b.summary(betterThan, result.rows.length)}</strong></p>
          <div className="table-scroll">
            <table>
              <thead><tr><th>{b.colBot}</th><th>{b.colChips}</th><th>{b.colVerdict}</th></tr></thead>
              <tbody>
                {result.rows.map((row) => {
                  const [low, high] = row.evaluation.confidence95AgentANetChipsPerDeal;
                  const level = levelForBot(row.opponentId);
                  return (
                    <tr key={row.opponentId}>
                      <td>{t.botLabel(row.opponentId)}{level ? ` (${t.levels[level]})` : ""}</td>
                      <td>{t.num(row.evaluation.meanAgentANetChipsPerDeal, 2)} ({t.num(low, 2)} … {t.num(high, 2)})</td>
                      <td>{low > 0 ? b.better : high < 0 ? b.worse : b.even}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="note">{b.testNote(result.request.deals, result.request.seed)}</p>
        </div>
      )}

      <div className="action-row">
        <button type="button" disabled={!editing && full} onClick={() => {
          const savedId = onSave(name, settings, editing ? editing.id : null);
          // A saved bot stays open for editing, so pressing Save again changes it instead of making a copy.
          setEditingId(savedId);
          setNotice(savedId ? b.savedAs(cleanName(name)) : b.notSaved);
        }}>{editing ? b.saveChanges : b.save}</button>
        {editing && <button type="button" className="secondary" onClick={() => setEditingId(null)}>{b.stopEditing}</button>}
      </div>
      {!editing && full && <p className="note">{b.full(MAX_CUSTOM_BOTS)}</p>}
      {notice && <p role="status">{notice}</p>}

      <h3>{b.yours}</h3>
      {customBots.length === 0 ? <p className="note">{b.none}</p> : (
        <ul className="bot-list">
          {customBots.map((bot) => (
            <li key={bot.id}>
              <strong>{t.botLabel(bot.id)}</strong>{" "}
              <span className="note">{t.describeGenome(settingsToGenome(bot.settings))}</span>
              <div className="action-row">
                <button type="button" onClick={() => onPlay(bot.id)}>{b.play}</button>
                <button type="button" className="secondary" onClick={() => { setName(bot.name); setSettings(bot.settings); setEditingId(bot.id); setNotice(null); job.cancel(); }}>{b.edit}</button>
                {confirming === bot.id ? (
                  <>
                    <button type="button" onClick={() => { setConfirming(null); if (editingId === bot.id) setEditingId(null); onDelete(bot.id); }}>{b.sure}</button>
                    <button type="button" className="secondary" onClick={() => setConfirming(null)}>{b.cancel}</button>
                  </>
                ) : <button type="button" className="secondary" onClick={() => setConfirming(bot.id)}>{b.remove}</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
