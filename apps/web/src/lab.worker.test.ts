// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { LabRequest, LabResponse } from "./lab.js";

/** Runs the worker's message handler the way the browser would, and collects what it posts back. */
function runWorker(request: unknown): LabResponse[] {
  const sent: LabResponse[] = [];
  // A real postMessage copies what it sends; structuredClone refuses anything that could not be copied.
  vi.spyOn(self, "postMessage").mockImplementation(((message: LabResponse) => { sent.push(structuredClone(message)); }) as typeof self.postMessage);
  (self.onmessage as (message: { data: unknown }) => void)({ data: request });
  return sent;
}

describe("lab worker", () => {
  beforeAll(async () => { await import("./lab.worker.js"); });
  afterEach(() => vi.restoreAllMocks());

  const evolve = { kind: "evolve", generations: 3, eliteCount: 2, childrenPerParent: 2, dealsPerMatchup: 10, mutationRate: 0.05, seed: 42 } as const satisfies LabRequest;

  it("reports each generation of a breeding run as it finishes, then the result, all in that order", () => {
    const sent = runWorker(evolve);
    expect(sent).toHaveLength(4);
    const progress = sent.slice(0, 3).map((message) => ("progress" in message ? message.progress : null));
    expect(progress.every((entry) => entry !== null)).toBe(true);
    expect(progress.map((entry) => entry!.step.generation)).toEqual([0, 1, 2]);
    expect(progress.every((entry) => entry!.kind === "evolve" && entry!.total === 3)).toBe(true);
    const last = sent[3]!;
    expect("result" in last && last.ok).toBe(true);
    if (!("result" in last) || last.result.kind !== "evolve") throw new Error("expected the evolve result last");
    expect(last.result.trend).toEqual(progress.map((entry) => entry!.point));
    expect(last.result.evolution.steps).toEqual(progress.map((entry) => entry!.step));
  });

  it("posts one answer for a job that runs in one go", () => {
    const sent = runWorker({ kind: "matchup", botA: { id: "champion" }, botB: { id: "random" }, deals: 10, seed: 1 });
    expect(sent).toHaveLength(1);
    expect("result" in sent[0]! && sent[0]!.result.kind).toBe("matchup");
  });

  it("posts the error, and no progress, for a request that is not allowed", () => {
    const sent = runWorker({ ...evolve, generations: 99 });
    expect(sent).toEqual([{ ok: false, error: expect.stringContaining("generations must be") }]);
  });

  it("posts the error after the progress, if a run fails part-way", () => {
    // The watcher in the worker is what posts; make the second post fail, as a copy that cannot be made would.
    let posts = 0;
    const sent: LabResponse[] = [];
    vi.spyOn(self, "postMessage").mockImplementation(((message: LabResponse) => {
      posts += 1;
      if (posts === 2) throw new Error("could not copy");
      sent.push(message);
    }) as typeof self.postMessage);
    (self.onmessage as (message: { data: unknown }) => void)({ data: evolve });
    expect(sent.map((message) => ("progress" in message ? "progress" : message.ok ? "result" : "error"))).toEqual(["progress", "error"]);
    expect(sent[1]).toEqual({ ok: false, error: "could not copy" });
  });
});
