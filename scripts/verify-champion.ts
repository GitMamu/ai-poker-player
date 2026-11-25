import { CHAMPION_GENOME, CHAMPION_RUN } from "../apps/web/src/bots.js";
import { runEvolveLab } from "../apps/web/src/lab.js";

// Re-runs the seeded evolution behind the built-in Champion and compares the result with the
// genome stored in apps/web/src/bots.ts. Takes about 20 seconds, so it is not part of `npm test`.
const { champion } = runEvolveLab({ kind: "evolve", ...CHAMPION_RUN });
const same = (["callThreshold", "raiseThreshold", "bluffFrequency"] as const)
  .every((key) => champion.genome[key] === CHAMPION_GENOME[key]);
console.log(`Run settings: ${JSON.stringify(CHAMPION_RUN)}`);
console.log(`Champion of the run: ${champion.id}`);
console.log(`Genome of the run:   ${JSON.stringify(champion.genome)}`);
console.log(`Genome in bots.ts:   ${JSON.stringify(CHAMPION_GENOME)}`);
if (same) {
  console.log("OK: the stored genome matches the run.");
} else {
  console.error("MISMATCH: paste the genome of the run into CHAMPION_GENOME in apps/web/src/bots.ts, then re-run npm test.");
  process.exit(1);
}
