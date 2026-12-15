import { describe, expect, it } from "vitest";
import { resolveBot } from "../bots.js";
import { gateAgainst, llmGateChecks, meanWithRange, teacherOnTable, type Ask } from "./gate.js";

/** A stand-in model that plays like the check-call bot: check when it may, otherwise call. */
const checkOrCall: Ask = async (messages) => {
  const legal = messages[1]!.content.match(/Legal moves: (.*)\./)![1]!.split(", ");
  return legal.includes("check") ? "Check\nfree card." : `${legal.find((move) => move.startsWith("call"))}\nprice is fine.`;
};

describe("language-model gate", () => {
  const teacher = resolveBot({ id: "check-call" }).agent;
  const opponent = { id: "search", agent: resolveBot({ id: "search" }).agent };

  it("deals the same cards and settles the same chips as the network gate", async () => {
    const report = await gateAgainst(checkOrCall, teacher, opponent, 1234, 6);
    expect(report.hands).toBe(12);
    expect(report.illegal).toBe(0);
    expect(report.sameAsTeacher).toBe(report.decisions);
    expect(report.model[0]).toBeCloseTo(report.teacher[0], 9);
    expect(report.gain[0]).toBeCloseTo(0, 9);
    expect(report.teacher[0]).toBeCloseTo(teacherOnTable(teacher, opponent.agent, 1234, 6), 9);
  });

  it("counts an answer that is no legal move, keeps it for the record, and plays on with check or fold", async () => {
    const report = await gateAgainst(async () => "I am not sure.", teacher, opponent, 99, 2);
    expect(report.illegal).toBe(report.decisions);
    expect(report.badAnswers.length).toBeGreaterThan(0);
    expect(report.badAnswers.length).toBeLessThanOrEqual(5);
    expect(report.asked.length).toBe(report.decisions);
    expect(report.asked[0]!.prompt).toContain("Legal moves:");
  });

  it("gives a 95% range around the mean", () => {
    const [mean, low, high] = meanWithRange([1, 2, 3, 4]);
    expect(mean).toBe(2.5);
    expect(low).toBeLessThan(mean);
    expect(high).toBeGreaterThan(mean);
  });
});

describe("language-model gate checks", () => {
  const report = (illegal: number, gain: readonly [number, number, number]) => ({
    opponent: "search", deals: 10, hands: 20, decisions: 100, illegal, sameAsTeacher: 50,
    model: [0, 0, 0] as const, teacher: [0, 0, 0] as const, gain, badAnswers: [], asked: []
  });
  it("passes a model that is legal 99% of the time and not clearly worse than its teacher", () => {
    expect(llmGateChecks([report(1, [-0.1, -0.5, 0.3])]).every((check) => check.passed)).toBe(true);
  });
  it("fails too many illegal answers, or a model clearly worse than its teacher", () => {
    expect(llmGateChecks([report(2, [0, -0.1, 0.1])])[0]!.passed).toBe(false);
    expect(llmGateChecks([report(0, [-0.5, -0.9, -0.1])])[1]!.passed).toBe(false);
  });
});

describe("agreement with the teacher", () => {
  it("never counts a non-answer as agreeing, even when the fallback is the teacher's move", async () => {
    const teacher = resolveBot({ id: "check-call" }).agent;
    const report = await gateAgainst(async () => "no idea", teacher, { id: "search", agent: resolveBot({ id: "search" }).agent }, 7, 2);
    expect(report.sameAsTeacher).toBe(0);
  });
});
