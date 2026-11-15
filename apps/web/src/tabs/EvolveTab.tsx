import type { EvolutionStep, EvolvedGenome } from "@ai-poker/evolution";
import { describeGenome } from "../bots.js";
import { NumberInput, SEED_LIMITS, formatNumber, useNumberField } from "../fields.js";
import { LAB_LIMITS, type EvolveLabResult } from "../lab.js";
import { useLabJob } from "../useLabJob.js";

export function EvolveTab({ onPlayChampion }: Readonly<{ onPlayChampion: (champion: EvolvedGenome) => void }>) {
  const generations = useNumberField(4, LAB_LIMITS.evolveGenerations);
  const elite = useNumberField(2, LAB_LIMITS.evolveEliteCount);
  const children = useNumberField(2, LAB_LIMITS.evolveChildrenPerParent);
  const deals = useNumberField(100, LAB_LIMITS.evolveDealsPerMatchup);
  const mutation = useNumberField(0.05, LAB_LIMITS.evolveMutationRate, false);
  const seed = useNumberField(42, SEED_LIMITS);
  const job = useLabJob();
  const valid = [generations, elite, children, deals, mutation, seed].every((field) => field.valid);
  const result = job.state.status === "done" && job.state.result.kind === "evolve" ? job.state.result : null;

  return (
    <div className="panel-stack">
      <section className="panel-section">
        <h2>Bots züchten</h2>
        <p className="note">
          Wie in der Natur: Alle Bots spielen gegeneinander. Die besten überleben, die anderen fliegen raus.
          Jeder Überlebende bekommt Kinder, die ein bisschen anders spielen. Am Schluss wird der Champion mit neuen Karten getestet, damit es fair ist.
        </p>
        <div className="field-grid">
          <NumberInput label="Generationen" field={generations} />
          <NumberInput label="Überlebende" field={elite} />
          <NumberInput label="Kinder pro Bot" field={children} />
          <NumberInput label="Runden pro Duell" field={deals} />
          <NumberInput label="Veränderung" field={mutation} />
          <NumberInput label="Startzahl" field={seed} />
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
          })}>Zucht starten</button>
          {job.state.status === "running" && <button className="secondary" onClick={job.cancel}>Abbrechen</button>}
        </div>
        {job.state.status === "running" && <p className="note" aria-live="polite">Turniere laufen im Hintergrund …</p>}
        {job.state.status === "error" && <p className="error" role="alert">{job.state.message}</p>}
      </section>
      {result && <EvolveResult result={result} onPlayChampion={onPlayChampion} />}
    </div>
  );
}

function EvolveResult({ result, onPlayChampion }: Readonly<{
  result: EvolveLabResult;
  onPlayChampion: (champion: EvolvedGenome) => void;
}>) {
  const { champion, evolution } = result;
  return (
    <>
      <section className="panel-section champion" aria-label="Champion">
        <h2>Champion: {champion.id}</h2>
        <p className="note">{describeGenome(champion.genome)} · geboren in Generation {champion.generation}{champion.parentId ? `, Elternteil ${champion.parentId}` : ""}</p>
        <p className="note">Startzahl {evolution.seed}. Gleiche Einstellungen ergeben immer den gleichen Champion.</p>
        <button onClick={() => onPlayChampion(champion)}>Gegen den Champion spielen</button>
      </section>
      {evolution.steps.map((step) => <GenerationCard key={step.generation} step={step} />)}
    </>
  );
}

function GenerationCard({ step }: Readonly<{ step: EvolutionStep }>) {
  const kept = new Set(step.selectedParents.map((parent) => parent.id));
  const genomes = new Map(step.population.map((genome) => [genome.id, genome]));
  const standings = [...step.tournament.standings].sort((a, b) => b.netChips - a.netChips);
  return (
    <section className="panel-section" aria-label={`Generation ${step.generation}`}>
      <h2>Generation {step.generation}</h2>
      <div className="table-scroll">
        <table>
          <thead><tr><th>Bot</th><th>Chips</th><th>± Unsicherheit</th><th>Ergebnis</th></tr></thead>
          <tbody>
            {standings.map((standing) => {
              const survived = kept.has(standing.name);
              const genome = genomes.get(standing.name);
              return (
                <tr key={standing.name} className={survived ? "kept" : "eliminated"}>
                  <td title={genome ? describeGenome(genome.genome) : undefined}>{standing.name}</td>
                  <td>{standing.netChips.toLocaleString()}</td>
                  <td>{formatNumber((standing.confidence95Upper - standing.confidence95Lower) / 2, 0)}</td>
                  <td>{survived ? "BLEIBT" : "RAUS"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="note">
        Neue Kinder: {step.nextGeneration.children.map((child) => `${child.id} (von ${child.parentId})`).join(", ")}
      </p>
    </section>
  );
}
