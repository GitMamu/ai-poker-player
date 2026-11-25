// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useOddsState } from "./useOdds.js";
import type { HelperInput } from "./odds.js";

const input: HelperInput = {
  hole: [{ rank: 14, suit: "spades" }, { rank: 13, suit: "spades" }], board: [], opponents: 1, seed: 1
};

class FakeWorker {
  static all: FakeWorker[] = [];
  onmessage: ((message: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  posted: { id: number }[] = [];
  terminated = false;
  constructor() { FakeWorker.all.push(this); }
  postMessage(message: { id: number }) { this.posted.push(message); }
  terminate() { this.terminated = true; }
}

let container: HTMLDivElement;
let root: Root;
let seen: { result: unknown; failed: boolean };
function Probe({ run }: Readonly<{ run: boolean }>) {
  seen = useOddsState(run ? { kind: "helper" as const, input } : null);
  return null;
}
const render = (run: boolean) => act(() => root.render(<Probe run={run} />));

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  FakeWorker.all = [];
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe("useOddsState", () => {
  it("stays idle, and creates no worker, without a job", () => {
    vi.stubGlobal("Worker", FakeWorker);
    render(false);
    expect(seen).toEqual({ result: null, failed: false });
    expect(FakeWorker.all).toHaveLength(0);
  });

  it("returns the worker's answer for the current job", () => {
    vi.stubGlobal("Worker", FakeWorker);
    render(true);
    expect(seen).toEqual({ result: null, failed: false });
    const worker = FakeWorker.all[0]!;
    act(() => worker.onmessage?.({ data: { id: worker.posted[0]!.id, kind: "helper", result: { win: 0.5 } } } as MessageEvent));
    expect(seen).toEqual({ result: { win: 0.5 }, failed: false });
  });

  it("reports failure when there are no workers at all", () => {
    render(true);
    expect(seen).toEqual({ result: null, failed: true });
  });

  it("reports failure when the worker cannot be created", () => {
    vi.stubGlobal("Worker", class { constructor() { throw new Error("blocked"); } });
    render(true);
    expect(seen).toEqual({ result: null, failed: true });
  });

  it("reports failure when the worker answers with an error", () => {
    vi.stubGlobal("Worker", FakeWorker);
    render(true);
    const worker = FakeWorker.all[0]!;
    act(() => worker.onmessage?.({ data: { id: worker.posted[0]!.id, kind: "error", message: "boom" } } as MessageEvent));
    expect(seen).toEqual({ result: null, failed: true });
  });

  it("reports failure and drops the worker when it dies, so the next job starts a fresh one", () => {
    vi.stubGlobal("Worker", FakeWorker);
    render(true);
    const worker = FakeWorker.all[0]!;
    act(() => worker.onerror?.());
    expect(seen).toEqual({ result: null, failed: true });
    expect(worker.terminated).toBe(true);
    render(false);
    render(true);
    expect(FakeWorker.all).toHaveLength(2);
  });

  it("ignores an answer to an earlier job", () => {
    vi.stubGlobal("Worker", FakeWorker);
    render(true);
    const worker = FakeWorker.all[0]!;
    act(() => worker.onmessage?.({ data: { id: 999, kind: "helper", result: { win: 1 } } } as MessageEvent));
    expect(seen.result).toBeNull();
  });
});
