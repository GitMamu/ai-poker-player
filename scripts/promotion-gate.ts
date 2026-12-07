import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { runGate } from "./promotion.js";

// Usage: npm run network:gate -- ml/models/<candidate>.json [--promote]
// Measures the candidate against the current champion (the model the app ships, once one has passed this gate,
// else the Thinker), writes ml/models/<candidate>.gate.json, and with --promote copies a passing model into the app.
const candidatePath = process.argv[2];
if (!candidatePath) throw new Error("usage: npm run network:gate -- ml/models/<candidate>.json [--promote]");
const webPath = "apps/web/src/models/network.json";
const shipped = existsSync(webPath) ? JSON.parse(readFileSync(webPath, "utf8")).source as string : null;
const shippedGate = shipped ? `ml/models/${shipped}.gate.json` : null;
// Only a model that passed the gate counts as the champion; before the first promotion that is the Thinker.
const champion = shipped && shippedGate && existsSync(shippedGate) && JSON.parse(readFileSync(shippedGate, "utf8")).passed
  ? shipped : "thinker";

const result = runGate(candidatePath, champion);
const out = candidatePath.replace(/\.json$/, ".gate.json");
writeFileSync(out, JSON.stringify(result, null, 2) + "\n");
console.log(`${result.candidate} against ${champion}, ${result.deals} deals from seed ${result.seed}`);
for (const check of result.checks) console.log(`${check.passed ? "PASS" : "FAIL"}  ${check.rule}`);
console.log(JSON.stringify({ vsChampion: result.vsChampion, vsRuleBased: result.vsRuleBased }));
console.log(result.passed ? `PASSED: wrote ${out}` : `FAILED: wrote ${out}; the model may not ship`);
if (process.argv.includes("--promote")) {
  if (!result.passed) process.exit(1);
  const model = JSON.parse(readFileSync(candidatePath, "utf8"));
  writeFileSync(webPath, JSON.stringify({ format: model.format, observationVersion: model.observationVersion, source: result.candidate, layers: model.layers }) + "\n");
  console.log(`Promoted ${result.candidate}: wrote ${webPath}`);
}
