import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createNetworkAgent, evaluateTable, loadNetwork, type Agent } from "@ai-poker/agents";
import { resolveBot } from "../apps/web/src/bots.js";

/**
 * The promotion gate (roadmap 3.6): a model ships in the app only if it passes, measured in the TypeScript
 * engine on deals no model was trained or chosen on. Run: npm run network:gate -- ml/models/<model>.json
 */
export const GATE_SEED_BASE = 80_000_000; // training uses 30M, 40M (imitation) and 60M (self-play) on
export const GATE_DEALS = 2_000;
export const SEAT_COUNTS = [2, 3, 6] as const;

export type Range = readonly [number, number];
export type GateResult = Readonly<{
  candidate: string;
  candidateSha256: string;
  champion: string;
  seed: number;
  deals: number;
  /** Chips per hand with 95% ranges, by seat count. */
  vsChampion: Readonly<Record<string, Range>>;
  vsRuleBased: Readonly<Record<string, Range>>;
  checks: readonly Readonly<{ rule: string; passed: boolean }>[];
  passed: boolean;
}>;

export const sha256 = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");

/** Each candidate gets its own fresh seed range, derived from its file, so no two candidates share deals. */
export function gateSeed(candidateSha256: string): number {
  return GATE_SEED_BASE + (parseInt(candidateSha256.slice(0, 8), 16) % 4_000) * 2_500;
}

/** The rules, kept apart from the measuring so they can be tested on their own. */
export function gateChecks(vsChampion: Record<string, Range>, vsRuleBased: Record<string, Range>) {
  return [
    { rule: "beats the current champion heads-up (95% range above zero)", passed: vsChampion["2"]![0] > 0 },
    { rule: "does not clearly lose to it at 3 seats (top of the range above zero)", passed: vsChampion["3"]![1] > 0 },
    { rule: "does not clearly lose to it at 6 seats (top of the range above zero)", passed: vsChampion["6"]![1] > 0 },
    ...SEAT_COUNTS.map((seats) => ({
      rule: `beats the rule-based Champion at ${seats} seats (95% range above zero)`,
      passed: vsRuleBased[String(seats)]![0] > 0
    }))
  ];
}

export function loadModelAgent(path: string): Agent {
  return createNetworkAgent(loadNetwork(JSON.parse(readFileSync(path, "utf8"))));
}

/** The current champion: the model the app ships, or the Thinker if none has been promoted. */
export function championAgent(champion: string): Agent {
  return champion === "thinker" ? resolveBot({ id: "search" }).agent : loadModelAgent(`ml/models/${champion}.json`);
}

export function runGate(candidatePath: string, champion: string, deals = GATE_DEALS): GateResult {
  const candidateSha256 = sha256(candidatePath);
  const seed = gateSeed(candidateSha256);
  const candidate = loadModelAgent(candidatePath);
  const current = championAgent(champion);
  const ruleBased = resolveBot({ id: "champion" }).agent;
  const measure = (opponent: Agent) => Object.fromEntries(SEAT_COUNTS.map((seats) => {
    const result = evaluateTable(candidate, Array<Agent>(seats - 1).fill(opponent), seed, deals);
    return [String(seats), result.confidence95ChipsPerHand.map((x) => Math.round(x * 1000) / 1000) as unknown as Range];
  }));
  const vsChampion = measure(current);
  const vsRuleBased = measure(ruleBased);
  const checks = gateChecks(vsChampion, vsRuleBased);
  return {
    candidate: candidatePath.split("/").pop()!.replace(/\.json$/, ""),
    candidateSha256, champion, seed, deals, vsChampion, vsRuleBased, checks,
    passed: checks.every((check) => check.passed)
  };
}
