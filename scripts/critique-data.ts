import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolveBot } from "../apps/web/src/bots.js";
import { critiqueBot, toJsonLines, type MistakeRecord } from "../apps/web/src/critique.js";
import { currentChampion, loadHall, loadModelAgent } from "./promotion.js";

/**
 * Critique training data (roadmap 4.5): the self-critique (2.4) reviews a network's heads-up play and writes every
 * flagged mistake, with the network's view of the decision and the better move, as JSON Lines for training.
 *
 *   npm run critique:data -- [--model ml/models/<name>.json] [--deals 300] [--seed 180000000] [--out <file.jsonl>]
 *
 * The model defaults to the current champion, which must be a network. It plays the Thinker and the rule-based Champion, each deal twice
 * with the seats swapped. The last line printed is a JSON summary: decisions, mistakes and chips lost per 100
 * decisions, in total and per opponent.
 */
export const CRITIQUE_DATA_SEED = 180_000_000; // apart from training (30M to 160M) and the gate (80M to 90M)
/** Fresh deals to compare models on, never trained on: the training loop measures champion and candidate here. */
export const CRITIQUE_CHECK_SEED = 185_000_000;
export const CRITIQUE_OPPONENTS = ["search", "champion"] as const;

export function critiqueModel(modelPath: string, name: string, deals: number, seed: number) {
  const model = loadModelAgent(modelPath);
  const records: MistakeRecord[] = [];
  const perOpponent: Record<string, { decisions: number; mistakes: number; chipsLost: number }> = {};
  CRITIQUE_OPPONENTS.forEach((id, index) => {
    // Each opponent gets its own deals, so the two reviews never share a hand.
    const report = critiqueBot(model, name, resolveBot({ id }).agent, id, deals, seed + index * deals, undefined, true);
    records.push(...report.records);
    perOpponent[id] = { decisions: report.decisions, mistakes: report.mistakes, chipsLost: report.chipsLost };
  });
  const total = Object.values(perOpponent).reduce((sum, x) => ({
    decisions: sum.decisions + x.decisions, mistakes: sum.mistakes + x.mistakes, chipsLost: sum.chipsLost + x.chipsLost
  }), { decisions: 0, mistakes: 0, chipsLost: 0 });
  const per100 = (x: { decisions: number; mistakes: number; chipsLost: number }) => ({
    ...x, mistakesPer100: Math.round((x.mistakes / Math.max(1, x.decisions)) * 10000) / 100,
    chipsLostPer100: Math.round((x.chipsLost / Math.max(1, x.decisions)) * 10000) / 100
  });
  return {
    records,
    summary: { model: name, deals, seed, ...per100(total), perOpponent: Object.fromEntries(Object.entries(perOpponent).map(([k, v]) => [k, per100(v)])) }
  };
}

function option(name: string, fallback: string): string {
  const index = process.argv.indexOf(name);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1]! : fallback;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const champion = currentChampion(loadHall());
  if (!process.argv.includes("--model") && champion.kind !== "network") {
    throw new Error(`the champion ${champion.name} is not a network; pass --model ml/models/<name>.json`);
  }
  const modelPath = option("--model", `ml/models/${champion.name}.json`);
  const name = modelPath.split("/").at(-1)!.replace(/\.json$/, "");
  const deals = Number(option("--deals", "300"));
  const seed = Number(option("--seed", String(CRITIQUE_DATA_SEED)));
  if (!Number.isInteger(deals) || deals < 1 || !Number.isInteger(seed)) throw new Error("--deals and --seed must be whole numbers, --deals at least 1");
  const { records, summary } = critiqueModel(modelPath, name, deals, seed);
  const out = option("--out", "");
  if (out) writeFileSync(out, toJsonLines(records));
  console.log(JSON.stringify(summary));
}
