import type { EvolutionStep, EvolvedGenome } from "@ai-poker/evolution";
import { NumberInput, SEED_LIMITS, useNumberField } from "../fields.js";
import { useI18n } from "../i18n.js";
import { LAB_LIMITS, type EvolveLabResult } from "../lab.js";
import { useLabJob } from "../useLabJob.js";
import { EvolveTrend } from "./EvolveTrend.js";

export function EvolveTab({ onPlayChampion }: Readonly<{ onPlayChampion: (champion: EvolvedGenome) => void }>) {
  const t = useI18n();
  const generations = useNumberField(4, LAB_LIMITS.evolveGenerations);
  const elite = useNumberField(2, LAB_LIMITS.evolveEliteCount);
  const children = useNumberField(2, LAB_LIMITS.evolveChildrenPerParent);
  const deals = useNumberField(100, LAB_LIMITS.evolveDealsPerMatchup);
  const mutation = useNumberField(0.05, LAB_LIMITS.evolveMutationRate, false);
  const seed = useNumberField(42, SEED_LIMITS);
  const job = useLabJob();
  const valid = [generations, elite, children, deals, mutation, seed].every((field) => field.valid);
  const result = job.state.status === "done" && job.state.result.kind === "evolve" ? job.state.result : null;
  // While the run goes, each finished generation arrives here, ahead of the final result.
  const live = job.state.status === "running" ? job.state.progress.filter((progress) => progress.kind === "evolve") : [];

  return (
    <div className="panel-stack">
      <section className="panel-section">
        <h2>{t.evolveTitle}</h2>
        <p className="note">{t.evolveIntro}</p>
        <div className="field-grid">
          <NumberInput label={t.generations} field={generations} />
          <NumberInput label={t.survivors} field={elite} />
          <NumberInput label={t.childrenPerBot} field={children} />
          <NumberInput label={t.roundsPerDuel} field={deals} />
          <NumberInput label={t.mutation} field={mutation} />
          <NumberInput label={t.startNumber} field={seed} />
        </div>
        <div className="action-row">
          <button disabled={!valid || job.state.status === "running"} onClick={() => job.run({
            kind: "evolve",
            generations: generations.value,
            eliteCount: elite.value,
            childrenPerParent: children.value,
            dealsPerMatchup: deals.value,
            mutationRate: mutation.value,
            seed: seed.value
          })}>{t.startEvolve}</button>
          {job.state.status === "running" && <button className="secondary" onClick={job.cancel}>{t.cancel}</button>}
        </div>
        {job.state.status === "running" && <p className="note" aria-live="polite">{t.tournamentsBackground}</p>}
        {job.state.status === "error" && <p className="error" role="alert">{job.state.message}</p>}
      </section>
      {live.length > 0 && (
        <>
          <EvolveTrend points={live.map((progress) => progress.point)} total={live[live.length - 1]!.total} />
          {live.map((progress) => <GenerationCard key={progress.step.generation} step={progress.step} />)}
        </>
      )}
      {result && <EvolveResult result={result} onPlayChampion={onPlayChampion} />}
    </div>
  );
}

function EvolveResult({ result, onPlayChampion }: Readonly<{
  result: EvolveLabResult;
  onPlayChampion: (champion: EvolvedGenome) => void;
}>) {
  const t = useI18n();
  const { champion, evolution } = result;
  return (
    <>
      <section className="panel-section champion" aria-label="Champion">
        <h2>{t.champion(champion.id)}</h2>
        <p className="note">{t.describeGenome(champion.genome)} · {t.bornIn(champion.generation, champion.parentId)}</p>
        <p className="note">{t.championSeed(evolution.seed)}</p>
        <button onClick={() => onPlayChampion(champion)}>{t.playChampion}</button>
      </section>
      <EvolveTrend points={result.trend} total={null} />
      {evolution.steps.map((step) => <GenerationCard key={step.generation} step={step} />)}
    </>
  );
}

function GenerationCard({ step }: Readonly<{ step: EvolutionStep }>) {
  const t = useI18n();
  const kept = new Set(step.selectedParents.map((parent) => parent.id));
  const genomes = new Map(step.population.map((genome) => [genome.id, genome]));
  const standings = [...step.tournament.standings].sort((a, b) => b.netChips - a.netChips);
  return (
    <section className="panel-section" aria-label={`Generation ${step.generation}`}>
      <h2>{t.generation(step.generation)}</h2>
      <div className="table-scroll">
        <table>
          <thead><tr><th>{t.colBot}</th><th>{t.colChips}</th><th>{t.colUncertainty}</th><th>{t.colResult}</th></tr></thead>
          <tbody>
            {standings.map((standing) => {
              const survived = kept.has(standing.name);
              const genome = genomes.get(standing.name);
              return (
                <tr key={standing.name} className={survived ? "kept" : "eliminated"}>
                  <td title={genome ? t.describeGenome(genome.genome) : undefined}>{standing.name}</td>
                  <td>{t.num(standing.netChips)}</td>
                  <td>{t.num((standing.confidence95Upper - standing.confidence95Lower) / 2, 0)}</td>
                  <td>{survived ? t.stays : t.out}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="note">
        {t.newChildren(step.nextGeneration.children.map((child) => t.childOf(child.id, child.parentId ?? "")).join(", "))}
      </p>
    </section>
  );
}
