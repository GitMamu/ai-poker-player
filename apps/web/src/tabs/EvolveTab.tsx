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
        <h2>Evolve bots</h2>
        <p className="note">
          Each generation, every bot plays every other bot. The best survive, the rest are eliminated, and each survivor
          gets slightly mutated children. Survivors are chosen on training deals; the champion is judged on separate held-out deals.
        </p>
        <div className="field-grid">
          <NumberInput label="Generations" field={generations} />
          <NumberInput label="Survivors" field={elite} />
          <NumberInput label="Children each" field={children} />
          <NumberInput label="Deals per match" field={deals} />
          <NumberInput label="Mutation" field={mutation} />
          <NumberInput label="Seed" field={seed} />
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
          })}>Run evolution</button>
          {job.state.status === "running" && <button className="secondary" onClick={job.cancel}>Cancel</button>}
        </div>
        {job.state.status === "running" && <p className="note" aria-live="polite">Running tournaments in the background…</p>}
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
        <p className="note">{describeGenome(champion.genome)} · born in generation {champion.generation}{champion.parentId ? ` from ${champion.parentId}` : ""}</p>
        <p className="note">Seed {evolution.seed}. The same settings always produce the same champion.</p>
        <button onClick={() => onPlayChampion(champion)}>Play against champion</button>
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
          <thead><tr><th>Bot</th><th>Net chips</th><th>± 95%</th><th>Result</th></tr></thead>
          <tbody>
            {standings.map((standing) => {
              const survived = kept.has(standing.name);
              const genome = genomes.get(standing.name);
              return (
                <tr key={standing.name} className={survived ? "kept" : "eliminated"}>
                  <td title={genome ? describeGenome(genome.genome) : undefined}>{standing.name}</td>
                  <td>{standing.netChips.toLocaleString()}</td>
                  <td>{formatNumber((standing.confidence95Upper - standing.confidence95Lower) / 2, 0)}</td>
                  <td>{survived ? "KEPT" : "ELIMINATED"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="note">
        New children: {step.nextGeneration.children.map((child) => `${child.id} (from ${child.parentId})`).join(", ")}
      </p>
    </section>
  );
}
