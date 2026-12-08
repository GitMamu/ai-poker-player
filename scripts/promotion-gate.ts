import { readFileSync, writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { addToHall, currentChampion, earlierMembers, HALL_PATH, loadHall, runGate } from "./promotion.js";

// Usage: npm run network:gate -- ml/models/<candidate>.json [--promote]
// Measures the candidate against the current champion (the newest hall-of-fame member) and, heads-up, against
// every earlier member, writes ml/models/<candidate>.gate.json, and with --promote copies a passing model into
// the app and adds it to the hall of fame (ml/models/hall-of-fame.json).
const candidatePath = process.argv[2];
if (!candidatePath) throw new Error("usage: npm run network:gate -- ml/models/<candidate>.json [--promote]");
const webPath = "apps/web/src/models/network.json";
const hall = loadHall();
const champion = currentChampion(hall);
const earlier = earlierMembers(hall);
const promote = process.argv.includes("--promote");
// The hall loads members from ml/models/<name>.json, so only a model saved there can join it.
if (promote && !/^ml\/models\/[^/]+\.json$/.test(relative(process.cwd(), resolve(candidatePath)))) {
  throw new Error("--promote needs a model saved as ml/models/<name>.json");
}

const result = runGate(candidatePath, champion, undefined, earlier);
const out = candidatePath.replace(/\.json$/, ".gate.json");
writeFileSync(out, JSON.stringify(result, null, 2) + "\n");
console.log(`${result.candidate} against ${champion.name}${earlier.length ? ` and past champions ${earlier.map((m) => m.name).join(", ")}` : ""}, ${result.deals} deals from seed ${result.seed}`);
for (const check of result.checks) console.log(`${check.passed ? "PASS" : "FAIL"}  ${check.rule}`);
console.log(JSON.stringify({ vsChampion: result.vsChampion, vsRuleBased: result.vsRuleBased, vsHall: result.vsHall }));
console.log(result.passed ? `PASSED: wrote ${out}` : `FAILED: wrote ${out}; the model may not ship`);
if (promote) {
  if (!result.passed) process.exit(1);
  // Build the new hall first: it refuses a model that is already a member, before anything is written.
  const joined = new Date().toISOString().slice(0, 10);
  const nextHall = addToHall(hall, { name: result.candidate, kind: "network", sha256: result.candidateSha256, joined });
  const model = JSON.parse(readFileSync(candidatePath, "utf8"));
  writeFileSync(webPath, JSON.stringify({ format: model.format, observationVersion: model.observationVersion, source: result.candidate, layers: model.layers }) + "\n");
  writeFileSync(HALL_PATH, JSON.stringify(nextHall, null, 2) + "\n");
  console.log(`Promoted ${result.candidate}: wrote ${webPath} and added it to ${HALL_PATH}`);
}
