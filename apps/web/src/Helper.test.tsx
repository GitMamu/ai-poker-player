// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.js";
import { batchEquities, helperOdds, seatWinChances } from "./odds.js";
import type { OddsRequest } from "./odds.worker.js";
import { randomSeed } from "./randomSeed.js";

vi.mock("./randomSeed.js", () => ({ randomSeed: vi.fn() }));

/** Answers odds jobs right away with the real math, and records what each job was allowed to see. */
class OddsWorker {
  static requests: OddsRequest[] = [];
  onmessage: ((message: MessageEvent) => void) | null = null;
  postMessage(request: OddsRequest) {
    OddsWorker.requests.push(request);
    const data = request.kind === "seats"
      ? { id: request.id, kind: "seats", result: seatWinChances({ ...request.input, iterations: 200 }) }
      : request.kind === "batch"
        ? { id: request.id, kind: "batch", result: batchEquities(request.input.map((input) => ({ ...input, iterations: 200 }))) }
        : { id: request.id, kind: "helper", result: helperOdds({ ...request.input, iterations: 200 }) };
    queueMicrotask(() => act(() => this.onmessage?.({ data } as MessageEvent)));
  }
  terminate() {}
}

let container: HTMLDivElement;
let root: Root;
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  OddsWorker.requests = [];
  vi.stubGlobal("Worker", OddsWorker);
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) });
  vi.mocked(randomSeed).mockReset().mockReturnValue(42);
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<App />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe("Joker helper", () => {
  it("stays closed and idle until the Joker card is clicked", () => {
    expect(container.querySelector(".helper")).toBeNull();
    expect(OddsWorker.requests).toHaveLength(0);
  });

  it("opens with your hand, a win chance, and river odds, using only your own cards", async () => {
    const joker = container.querySelector<HTMLButtonElement>("button.joker")!;
    expect(joker.getAttribute("aria-label")).toBe("Open the poker helper");
    act(() => joker.click());
    await flush();
    const helper = container.querySelector(".helper")!;
    expect(helper.textContent).toContain("Right now you have");
    expect(helper.querySelector(".helper-big")!.textContent).toMatch(/^\d+%$/);
    expect(helper.querySelectorAll(".helper-chances li").length).toBeGreaterThan(0);

    const job = OddsWorker.requests.find((request) => request.kind === "helper")!;
    expect(job.kind).toBe("helper");
    // The helper job carries your two cards and the opponent count, never other seats' cards.
    expect(Object.keys(job.input).sort()).toEqual(["board", "hole", "opponents", "seed"]);
    expect(job.input).toMatchObject({ opponents: 1, seed: 42 });

    act(() => container.querySelector<HTMLButtonElement>("button.joker")!.click());
    expect(container.querySelector(".helper")).toBeNull();
  });
});

describe("seat win chances", () => {
  it("appear on the table only after Show all cards is turned on", async () => {
    await flush();
    expect(container.querySelector(".seat-win")).toBeNull();
    expect(OddsWorker.requests.some((request) => request.kind === "seats")).toBe(false);

    const showAll = [...container.querySelectorAll("label")].find((label) => label.textContent?.includes("Show all cards"))!;
    act(() => showAll.querySelector("input")!.click());
    await flush();
    const badges = [...container.querySelectorAll(".seat-win")].map((badge) => Number.parseInt(badge.textContent!, 10));
    expect(badges).toHaveLength(2);
    expect(badges[0]! + badges[1]!).toBeGreaterThanOrEqual(99);
    expect(badges[0]! + badges[1]!).toBeLessThanOrEqual(101);
  });
});
