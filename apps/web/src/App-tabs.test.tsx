// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.js";
import { runEvolveLab, runMatchupLab } from "./lab.js";
import { randomSeed } from "./randomSeed.js";

// The app picks a random seed on load and for each new hand; tests pin it so hands are known.
vi.mock("./randomSeed.js", () => ({ randomSeed: vi.fn() }));

let container: HTMLDivElement;
let root: Root;

function button(name: string, scope: ParentNode = container): HTMLButtonElement {
  const found = [...scope.querySelectorAll("button")].find((item) => item.textContent === name);
  if (!found) throw new Error(`Missing button: ${name}`);
  return found;
}
const panel = (id: string) => container.querySelector<HTMLElement>(`#panel-${id}`)!;
const openTab = (label: string) => act(() => button(label, container.querySelector('[role="tablist"]')!).click());

class MockWorker {
  static latest: MockWorker;
  onmessage: ((message: MessageEvent) => void) | null = null;
  terminated = false;
  postMessage = vi.fn();
  constructor() { MockWorker.latest = this; }
  terminate() { this.terminated = true; }
}

beforeEach(() => {
  vi.mocked(randomSeed).mockReset().mockReturnValueOnce(42).mockReturnValue(43);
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
  vi.useRealTimers();
});

describe("mode tabs", () => {
  it("starts on Play and shows exactly one panel at a time", () => {
    const tabs = [...container.querySelectorAll('[role="tab"]')];
    expect(tabs.map((tab) => tab.textContent)).toEqual(["Spiel", "Bots", "Lernen", "Zucht", "Replay", "Technik"]);
    expect(tabs[0]!.getAttribute("aria-selected")).toBe("true");
    expect(panel("play").hidden).toBe(false);
    openTab("Lernen");
    expect(panel("play").hidden).toBe(true);
    expect(panel("learn").hidden).toBe(false);
    expect(tabs[2]!.getAttribute("aria-selected")).toBe("true");
  });

  it("collapses and reopens the side panel", () => {
    const toggle = container.querySelector<HTMLButtonElement>(".panel-toggle")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    act(() => toggle.click());
    expect(container.querySelector<HTMLElement>("#side-body")!.hidden).toBe(true);
    expect(toggle.getAttribute("aria-label")).toBe("Menü öffnen");
    act(() => toggle.click());
    expect(container.querySelector<HTMLElement>("#side-body")!.hidden).toBe(false);
  });

  it("keeps developer tools on the Dev tab", () => {
    for (const label of ["Hand history", "Replay event JSON"]) {
      expect(container.querySelector(`[aria-label="${label}"]`)!.closest("#panel-dev")).not.toBeNull();
    }
    expect(container.querySelector("#seed-input")!.closest("#panel-dev")).not.toBeNull();
  });

  it("names seats after the chosen opponent, or plain seats with bots off", () => {
    const opponent = panel("play").querySelectorAll("select")[1]!;
    act(() => {
      opponent.value = "aggressive";
      opponent.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const seats = () => [...container.querySelectorAll(".seat strong")].map((seat) => seat.textContent);
    expect(seats()).toEqual(["S0 YOU (D)", "S1 ANGRIFFIG"]);
    act(() => container.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
    expect(seats()).toEqual(["S0 SEAT 0 (D)", "S1 SEAT 1"]);
    expect(container.textContent).toContain("Du spielst alle Plätze selbst");
  });
});

describe("hidden cards", () => {
  const hidden = (seat: number) => container.querySelectorAll(`.seat-${seat} .card.back`).length;

  it("hides opponents' cards until a contested showdown, with a Dev switch to show all", () => {
    expect(hidden(0)).toBe(0);
    expect(hidden(1)).toBe(2);
    const showAll = [...panel("dev").querySelectorAll<HTMLInputElement>('input[type="checkbox"]')]
      .find((input) => input.parentElement?.textContent?.includes("Alle Karten zeigen"))!;
    act(() => showAll.click());
    expect(hidden(1)).toBe(0);
    act(() => showAll.click());
    // The check/call bot calls down, so the hand reaches a contested showdown and cards are revealed.
    for (let step = 0; step < 4 && container.querySelector(".street")?.textContent !== "showdown"; step += 1) {
      const next = [...container.querySelectorAll<HTMLButtonElement>(".big-actions button")]
        .find((item) => item.textContent === "check" || item.textContent === "call 1");
      act(() => next!.click());
    }
    expect(container.querySelector(".street")!.textContent).toBe("showdown");
    expect(hidden(1)).toBe(0);
  });

  it("keeps the winner's cards hidden when everyone else folded", () => {
    act(() => button("fold").click());
    expect(container.textContent).toContain("Hand complete");
    expect(hidden(0)).toBe(0);
    expect(hidden(1)).toBe(2);
  });

  it("starts from a random seed instead of always dealing the same hand", () => {
    expect(randomSeed).toHaveBeenCalledTimes(1);
    expect(container.querySelector(".hud")!.textContent).toContain("HAND 000042");
  });

  it("deals a different, reproducible hand with New hand", () => {
    act(() => button("New hand").click());
    expect(container.querySelector(".hud")!.textContent).toContain("HAND 000043");
    expect(container.querySelector('[aria-label="Hand history"]')?.textContent).toContain('"seed":43');
  });

  it("hides the preflop label and shows later streets", () => {
    expect(container.querySelector(".street")).toBeNull();
    expect(container.querySelector(".hud-street")).toBeNull();
    act(() => button("call 1").click());
    expect(container.querySelector(".street")!.textContent).toBe("flop");
    expect(container.querySelector(".hud-street")!.textContent).toBe("flop");
  });
});

describe("replay tab", () => {
  it("steps through past events without changing the live hand", () => {
    act(() => button("call 1").click());
    const liveStreet = container.querySelector(".street")!.textContent;
    expect(liveStreet).toBe("flop");
    openTab("Replay");
    expect(container.querySelector(".hud")!.textContent).toContain("REPLAY");
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="Zum Anfang"]')!.click());
    expect(container.querySelector(".street")).toBeNull();
    expect(panel("replay").textContent).toContain("Hand hat begonnen");
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="Einen Schritt vor"]')!.click());
    expect(panel("replay").textContent).toContain("button: call 1");
    openTab("Spiel");
    expect(container.querySelector(".street")!.textContent).toBe(liveStreet);
    expect(container.querySelector(".hud")!.textContent).toContain("LIVE");
  });

  it("auto-plays at the chosen speed and stops at the end", () => {
    vi.useFakeTimers();
    act(() => button("call 1").click());
    openTab("Replay");
    act(() => button("16x").click());
    act(() => button("Abspielen").click());
    expect(container.querySelector(".street")).toBeNull();
    expect(button("Pause")).toBeTruthy();
    // 16x = one event every 62.5 ms; step so React can schedule each next tick.
    for (let tick = 0; tick < 10; tick += 1) act(() => { vi.advanceTimersByTime(100); });
    expect(button("Abspielen")).toBeTruthy();
    expect(container.querySelector(".street")!.textContent).toBe("flop");
    expect(container.querySelector('[aria-label="Zum Ende"]')!.hasAttribute("disabled")).toBe(true);
  });
});

describe("lab tabs", () => {
  it("sends a seeded bot comparison to a worker and shows the result", () => {
    vi.stubGlobal("Worker", MockWorker);
    openTab("Bots");
    act(() => button("Vergleich starten").click());
    const request = MockWorker.latest.postMessage.mock.calls[0]![0];
    expect(request).toEqual({
      kind: "matchup", botA: { id: "probability" }, botB: { id: "check-call" }, deals: 1_000, seed: 42
    });
    expect(button("Abbrechen", panel("bots"))).toBeTruthy();
    const result = runMatchupLab({ ...request, deals: 20 });
    act(() => MockWorker.latest.onmessage?.({ data: { ok: true, result } } as MessageEvent));
    expect(MockWorker.latest.terminated).toBe(true);
    expect(panel("bots").querySelector('[aria-label="Bot comparison result"]')?.textContent).toContain("Rechner");
  });

  it("shows worker errors as alerts", () => {
    vi.stubGlobal("Worker", MockWorker);
    openTab("Lernen");
    act(() => button("Trainieren").click());
    act(() => MockWorker.latest.onmessage?.({ data: { ok: false, error: "iterations must be a whole number" } } as MessageEvent));
    expect(panel("learn").querySelector('[role="alert"]')?.textContent).toContain("iterations must be");
  });

  it("marks kept and eliminated bots, then lets you play the champion", () => {
    vi.stubGlobal("Worker", MockWorker);
    openTab("Zucht");
    act(() => button("Zucht starten").click());
    const request = MockWorker.latest.postMessage.mock.calls[0]![0];
    expect(request).toMatchObject({ kind: "evolve", generations: 4, eliteCount: 2, seed: 42 });
    const result = runEvolveLab({ ...request, generations: 1, dealsPerMatchup: 10 });
    act(() => MockWorker.latest.onmessage?.({ data: { ok: true, result } } as MessageEvent));
    expect(panel("evolve").querySelectorAll("tr.kept")).toHaveLength(2);
    expect(panel("evolve").querySelectorAll("tr.eliminated")).toHaveLength(1);
    act(() => button("Gegen den Champion spielen").click());
    expect(panel("play").hidden).toBe(false);
    expect(container.querySelector(".seat-1 strong")!.textContent).toBe(`S1 GEZÜCHTET ${result.champion.id.toUpperCase()}`);
  });
});
