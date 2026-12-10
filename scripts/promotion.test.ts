import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  addToHall, checkHall, currentChampion, earlierMembers, GATE_SEED_BASE, gateChecks, gateSeed, loadHall, sha256, type GateResult, type Range
} from "./promotion.js";

const r = (low: number, high: number): Range => [low, high];
const all = (range: Range) => ({ "2": range, "3": range, "6": range });

describe("promotion gate rules", () => {
  it("pass a model that wins heads-up, holds at bigger tables and still beats the rule-based bots", () => {
    expect(gateChecks({ "2": r(0.1, 0.4), "3": r(-0.2, 0.1), "6": r(-0.3, 0.05) }, all(r(0.5, 1))).every((c) => c.passed)).toBe(true);
  });

  it("fail a model that is level with the champion heads-up", () => {
    expect(gateChecks({ ...all(r(0.1, 0.3)), "2": r(-0.05, 0.3) }, all(r(0.5, 1)))[0]!.passed).toBe(false);
  });

  it("fail a model that clearly loses at a bigger table", () => {
    const checks = gateChecks({ ...all(r(0.1, 0.3)), "6": r(-0.4, -0.1) }, all(r(0.5, 1)));
    expect(checks.filter((c) => !c.passed).map((c) => c.rule)).toEqual([expect.stringContaining("6 seats")]);
  });

  it("fail a model that beats the champion but stopped beating the rule-based bots", () => {
    expect(gateChecks(all(r(0.1, 0.3)), { ...all(r(0.5, 1)), "6": r(-0.1, 0.4) }).some((c) => !c.passed)).toBe(true);
  });

  it("give each candidate fresh seeds, outside every training range", () => {
    const seed = gateSeed("ab".repeat(32));
    expect(seed).toBeGreaterThanOrEqual(GATE_SEED_BASE);
    expect(seed + 2_000).toBeLessThanOrEqual(GATE_SEED_BASE + 10_000_000);
    expect(gateSeed("00000001" + "0".repeat(56))).not.toBe(gateSeed("00000002" + "0".repeat(56)));
  });
});

describe("hall of fame rules", () => {
  const hall = { members: [{ name: "thinker", kind: "rule-based" as const, joined: "2026-12-07" }, { name: "a", kind: "network" as const, sha256: "a", joined: "2026-12-08" }] };

  it("fail a model that beats the champion but clearly loses to an earlier champion", () => {
    const checks = gateChecks(all(r(0.1, 0.3)), all(r(0.5, 1)), { thinker: r(0.1, 0.3), a: r(-0.4, -0.1) });
    expect(checks.filter((c) => !c.passed).map((c) => c.rule)).toEqual([expect.stringContaining("past champion a")]);
  });

  it("pass a model that is level with an earlier network champion", () => {
    expect(gateChecks(all(r(0.1, 0.3)), all(r(0.5, 1)), { thinker: r(0.1, 0.3), a: r(-0.2, 0.1) }).every((c) => c.passed)).toBe(true);
  });

  it("fail a model that is only level with the Thinker, so Grandmaster stays above Master", () => {
    const checks = gateChecks(all(r(0.1, 0.3)), all(r(0.5, 1)), { thinker: r(-0.2, 0.07), a: r(0.1, 0.3) });
    expect(checks.filter((c) => !c.passed).map((c) => c.rule)).toEqual([expect.stringContaining("Master")]);
  });

  it("make the newest member the champion and check the rest heads-up", () => {
    expect(currentChampion(hall).name).toBe("a");
    expect(earlierMembers(hall).map((m) => m.name)).toEqual(["thinker"]);
    const next = addToHall(hall, { name: "b", kind: "network", sha256: "b", joined: "2026-12-09" });
    expect(currentChampion(next).name).toBe("b");
    expect(earlierMembers(next).map((m) => m.name)).toEqual(["thinker", "a"]);
  });

  it("never add the same model twice, or a model named like the Thinker", () => {
    expect(() => addToHall(hall, { name: "a", kind: "network", sha256: "a", joined: "2026-12-09" })).toThrow(/already/);
    expect(() => addToHall(hall, { name: "thinker", kind: "network", sha256: "t", joined: "2026-12-09" })).toThrow(/already/);
  });

  it("refuse a hall that is empty, does not start with the Thinker, or has a network without its hash", () => {
    expect(() => checkHall({ members: [] })).toThrow(/no members/);
    expect(() => checkHall({ members: [{ name: "a", kind: "network", sha256: "a", joined: "x" }] })).toThrow(/start with the Thinker/);
    expect(() => checkHall({ members: [...hall.members, { name: "c", kind: "network", joined: "x" }] })).toThrow(/sha256/);
  });
});

describe("the model the app ships", () => {
  const web = JSON.parse(readFileSync("apps/web/src/models/network.json", "utf8")) as { source: string };
  const modelPath = `ml/models/${web.source}.json`;
  const gatePath = `ml/models/${web.source}.gate.json`;

  it("passed the promotion gate, and the record is for this exact file", () => {
    expect(existsSync(gatePath), `no gate record: run npm run network:gate -- ${modelPath}`).toBe(true);
    const gate = JSON.parse(readFileSync(gatePath, "utf8")) as GateResult;
    expect(gate.passed).toBe(true);
    expect(gate.checks.every((check) => check.passed)).toBe(true);
    expect(gate.candidateSha256).toBe(sha256(modelPath));
  });

  it("is the newest hall-of-fame member, and every network member is the file it passed the gate as", () => {
    const hall = loadHall();
    expect(currentChampion(hall).name).toBe(web.source);
    expect(new Set(hall.members.map((m) => m.name)).size).toBe(hall.members.length);
    for (const member of hall.members.filter((m) => m.kind === "network")) {
      expect(member.sha256).toBe(sha256(`ml/models/${member.name}.json`));
      const gate = JSON.parse(readFileSync(`ml/models/${member.name}.gate.json`, "utf8")) as GateResult;
      expect(gate.passed).toBe(true);
      expect(gate.candidateSha256).toBe(member.sha256);
      // Today's rules, re-applied to the recorded ranges: a rule added later must not leave a member that breaks it.
      expect(gateChecks(gate.vsChampion, gate.vsRuleBased, gate.vsHall).every((c) => c.passed)).toBe(true);
    }
  });
});
