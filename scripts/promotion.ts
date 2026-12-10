import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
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
  /** Heads-up chips per hand with 95% ranges against each earlier hall-of-fame member (roadmap 4.1). */
  vsHall?: Readonly<Record<string, Range>>;
  checks: readonly Readonly<{ rule: string; passed: boolean }>[];
  passed: boolean;
}>;

export const sha256 = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");

/** Each candidate gets its own fresh seed range, derived from its file, so no two candidates share deals. */
export function gateSeed(candidateSha256: string): number {
  return GATE_SEED_BASE + (parseInt(candidateSha256.slice(0, 8), 16) % 4_000) * 2_500;
}

/** One past champion. The first member is the Thinker, the champion before any network passed the gate. */
export type HallMember = Readonly<{ name: string; kind: "rule-based" | "network"; sha256?: string; joined: string }>;
export type Hall = Readonly<{ members: readonly HallMember[] }>;
export const HALL_PATH = "ml/models/hall-of-fame.json";

/** Reads the hall and refuses one that is missing or malformed, so the gate never falls back to a weaker champion. */
export function loadHall(path = HALL_PATH): Hall {
  if (!existsSync(path)) throw new Error(`no hall of fame at ${path}: the gate cannot know the current champion`);
  return checkHall(JSON.parse(readFileSync(path, "utf8")) as Hall);
}

export function checkHall(hall: Hall): Hall {
  if (!Array.isArray(hall.members) || hall.members.length === 0) throw new Error("the hall of fame has no members");
  if (hall.members[0]!.name !== "thinker" || hall.members[0]!.kind !== "rule-based") throw new Error("the hall of fame must start with the Thinker");
  for (const member of hall.members) {
    if (member.kind === "rule-based" && member.name !== "thinker") throw new Error(`unknown rule-based member ${member.name}`);
    if (member.kind === "network" && !member.sha256) throw new Error(`network member ${member.name} has no sha256`);
  }
  return hall;
}

/** The current champion is the newest member of the hall of fame. */
export const currentChampion = (hall: Hall) => hall.members[hall.members.length - 1]!;

/** The members a candidate must hold its own against, apart from the current champion, which is measured in full. */
export const earlierMembers = (hall: Hall) => hall.members.slice(0, -1);

/** Adds a model that passed the gate as the newest member. */
export function addToHall(hall: Hall, member: HallMember): Hall {
  if (hall.members.some((m) => m.name === member.name)) throw new Error(`${member.name} is already in the hall of fame`);
  return checkHall({ members: [...hall.members, member] });
}

/** The rules, kept apart from the measuring so they can be tested on their own. */
/** The hall-of-fame name of the Thinker, the bot behind the Master level. */
export const MASTER = "thinker";

export function gateChecks(vsChampion: Record<string, Range>, vsRuleBased: Record<string, Range>, vsHall: Record<string, Range> = {}) {
  return [
    { rule: "beats the current champion heads-up (95% range above zero)", passed: vsChampion["2"]![0] > 0 },
    { rule: "does not clearly lose to it at 3 seats (top of the range above zero)", passed: vsChampion["3"]![1] > 0 },
    { rule: "does not clearly lose to it at 6 seats (top of the range above zero)", passed: vsChampion["6"]![1] > 0 },
    ...SEAT_COUNTS.map((seats) => ({
      rule: `beats the rule-based Champion at ${seats} seats (95% range above zero)`,
      passed: vsRuleBased[String(seats)]![0] > 0
    })),
    ...Object.entries(vsHall).map(([member, range]) => member === MASTER
      // The shipped network is Grandmaster, the level above Master (the Thinker), so it must clearly beat the
      // Thinker, not only hold level with it, or the difficulty ladder would no longer be ordered by strength.
      ? { rule: `beats ${MASTER} (Master) heads-up, so Grandmaster stays above Master (95% range above zero)`, passed: range[0] > 0 }
      : { rule: `does not clearly lose to past champion ${member} heads-up (top of the range above zero)`, passed: range[1] > 0 })
  ];
}

export function loadModelAgent(path: string): Agent {
  return createNetworkAgent(loadNetwork(JSON.parse(readFileSync(path, "utf8"))));
}

/** A hall-of-fame member as a player: the Thinker, or a model from ml/models that must be the exact file that joined. */
export function memberAgent(member: HallMember): Agent {
  if (member.kind === "rule-based") return resolveBot({ id: "search" }).agent;
  const path = `ml/models/${member.name}.json`;
  if (sha256(path) !== member.sha256) throw new Error(`${path} is not the file that joined the hall of fame (sha256 differs)`);
  return loadModelAgent(path);
}

export function runGate(candidatePath: string, champion: HallMember, deals = GATE_DEALS, earlier: readonly HallMember[] = []): GateResult {
  const candidateSha256 = sha256(candidatePath);
  const seed = gateSeed(candidateSha256);
  const candidate = loadModelAgent(candidatePath);
  const current = memberAgent(champion);
  const ruleBased = resolveBot({ id: "champion" }).agent;
  const measure = (opponent: Agent) => Object.fromEntries(SEAT_COUNTS.map((seats) => {
    const result = evaluateTable(candidate, Array<Agent>(seats - 1).fill(opponent), seed, deals);
    return [String(seats), result.confidence95ChipsPerHand.map((x) => Math.round(x * 1000) / 1000) as unknown as Range];
  }));
  const vsChampion = measure(current);
  const vsRuleBased = measure(ruleBased);
  const round = (x: number) => Math.round(x * 1000) / 1000;
  const vsHall = Object.fromEntries(earlier.map((member) => {
    const [low, high] = evaluateTable(candidate, [memberAgent(member)], seed, deals).confidence95ChipsPerHand;
    return [member.name, [round(low), round(high)] as Range];
  }));
  const checks = gateChecks(vsChampion, vsRuleBased, vsHall);
  return {
    candidate: candidatePath.split("/").pop()!.replace(/\.json$/, ""),
    candidateSha256, champion: champion.name, seed, deals, vsChampion, vsRuleBased, vsHall, checks,
    passed: checks.every((check) => check.passed)
  };
}
