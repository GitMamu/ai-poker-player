// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HeuristicGenome } from "@ai-poker/agents";
import { event, serializeEvents } from "@ai-poker/poker-engine";
import { App } from "./App.js";
import { DEFAULT_SETTINGS, settingsToGenome } from "./builder.js";
import { dailyChallenge } from "./daily.js";
import type { GenerationPoint } from "./evolveTrend.js";
import { encodeHand } from "./shareHand.js";
import { archiveHand } from "./handArchive.js";
import { callsEveryBet, checkOrCall, foldWhenPossible, foldsToRealBets, playHand, raisesEveryTime } from "./testHands.js";
import { detectLang, makeI18n } from "./i18n.js";
import { runArenaLab, runChartLab, runCritiqueLab, runEvolveLab, runExploitLab, runGauntletLab, runMatchupLab } from "./lab.js";
import { randomSeed } from "./randomSeed.js";

// The app picks a random seed on load and for each new hand; tests pin it so hands are known.
vi.mock("./randomSeed.js", () => ({ randomSeed: vi.fn() }));

let container: HTMLDivElement;
let root: Root;
let store: Map<string, string>;

function button(name: string, scope: ParentNode = container): HTMLButtonElement {
  const found = [...scope.querySelectorAll("button")].find((item) => item.textContent === name);
  if (!found) throw new Error(`Missing button: ${name}`);
  return found;
}
const panel = (id: string) => container.querySelector<HTMLElement>(`#panel-${id}`)!;
const openTab = (label: string) => act(() => button(label, container.querySelector('[role="tablist"]')!).click());

class MockWorker {
  static latest: MockWorker;
  static all: MockWorker[] = [];
  onmessage: ((message: MessageEvent) => void) | null = null;
  terminated = false;
  postMessage = vi.fn();
  constructor() { MockWorker.latest = this; MockWorker.all.push(this); }
  terminate() { this.terminated = true; }
}

beforeEach(() => {
  // A fresh in-memory store per test, so a chosen language never leaks into the next test.
  store = new Map<string, string>();
  const data = store;
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key)
  });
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

describe("table header", () => {
  it("shows only the live/replay badge and the street, with no tagline or hand and blinds line", () => {
    expect(container.querySelector(".tagline")).toBeNull();
    expect(container.querySelector(".hud")!.textContent).toBe("LIVE");
    expect(container.textContent).not.toMatch(/Insert coin|BLINDS|HAND \d/);
    act(() => button("call 1").click());
    expect(container.querySelector(".hud")!.textContent).toBe("LIVEflop");
  });
});

describe("mode tabs", () => {
  it("starts on Play and shows exactly one panel at a time", () => {
    const tabs = [...container.querySelectorAll('[role="tab"]')];
    expect(tabs.map((tab) => tab.textContent)).toEqual(["Game", "Bots", "Learn", "Evolve", "Replay", "Stats", "Tech"]);
    expect(tabs[0]!.getAttribute("aria-selected")).toBe("true");
    expect(panel("play").hidden).toBe(false);
    openTab("Learn");
    expect(panel("play").hidden).toBe(true);
    expect(panel("learn").hidden).toBe(false);
    expect(tabs[2]!.getAttribute("aria-selected")).toBe("true");
  });

  it("collapses and reopens the side panel", () => {
    const toggle = container.querySelector<HTMLButtonElement>(".panel-toggle")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    act(() => toggle.click());
    expect(container.querySelector<HTMLElement>("#side-body")!.hidden).toBe(true);
    expect(toggle.getAttribute("aria-label")).toBe("Open menu");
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
    expect(seats()).toEqual(["S0 YOU (D)", "S1 AGGRESSIVE"]);
    act(() => container.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
    expect(seats()).toEqual(["S0 SEAT 0 (D)", "S1 SEAT 1"]);
    expect(container.textContent).toContain("You play every seat yourself");
  });
});

describe("hidden cards", () => {
  const hidden = (seat: number) => container.querySelectorAll(`.seat-${seat} .card.back`).length;

  it("hides opponents' cards until a contested showdown, with a Dev switch to show all", () => {
    expect(hidden(0)).toBe(0);
    expect(hidden(1)).toBe(2);
    const showAll = [...panel("dev").querySelectorAll<HTMLInputElement>('input[type="checkbox"]')]
      .find((input) => input.parentElement?.textContent?.includes("Show all cards"))!;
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
    expect(container.querySelector<HTMLInputElement>("#seed-input")!.value).toBe("42");
  });

  it("deals a different, reproducible hand with New hand", () => {
    act(() => button("New hand").click());
    expect(container.querySelector<HTMLInputElement>("#seed-input")!.value).toBe("43");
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
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="To the start"]')!.click());
    expect(container.querySelector(".street")).toBeNull();
    expect(panel("replay").textContent).toContain("The hand started");
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="One step forward"]')!.click());
    expect(panel("replay").textContent).toContain("button: call 1");
    openTab("Game");
    expect(container.querySelector(".street")!.textContent).toBe(liveStreet);
    expect(container.querySelector(".hud")!.textContent).toContain("LIVE");
  });

  it("auto-plays at the chosen speed and stops at the end", () => {
    vi.useFakeTimers();
    act(() => button("call 1").click());
    openTab("Replay");
    act(() => button("16x").click());
    act(() => button("Play").click());
    expect(container.querySelector(".street")).toBeNull();
    expect(button("Pause")).toBeTruthy();
    // 16x = one event every 62.5 ms; step so React can schedule each next tick.
    for (let tick = 0; tick < 10; tick += 1) act(() => { vi.advanceTimersByTime(100); });
    expect(button("Play")).toBeTruthy();
    expect(container.querySelector(".street")!.textContent).toBe("flop");
    expect(container.querySelector('[aria-label="To the end"]')!.hasAttribute("disabled")).toBe(true);
  });
});

describe("hand review", () => {
  const stepTo = (label: string) => act(() => container.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!.click());

  it("explains the move at each step from the recorded hand", () => {
    act(() => button("call 1").click());
    openTab("Replay");
    stepTo("To the start");
    expect(panel("replay").textContent).toContain("This step is not a player decision");
    stepTo("One step forward");
    const text = panel("replay").textContent!;
    expect(text).toContain("button (player) chose call 1 on the preflop.");
    expect(text).toContain("Pot before the move: 3 chips.");
    expect(text).toContain("A call cost 1 chip and had to win 25% of the time to break even.");
    // The odds worker has not answered yet.
    expect(text).toContain("Counting…");
  });

  it("lists every decision and jumps to the one you pick", () => {
    act(() => button("call 1").click());
    openTab("Replay");
    stepTo("To the start");
    const entries = [...panel("replay").querySelectorAll<HTMLButtonElement>(".decision-list button")];
    expect(entries.map((entry) => entry.textContent)).toEqual(
      expect.arrayContaining(["1. button · call 1 · preflop"])
    );
    act(() => entries[0]!.click());
    expect(panel("replay").textContent).toContain("Step 2 of");
    expect(panel("replay").querySelector('.decision-list [aria-current="step"]')!.textContent).toBe("1. button · call 1 · preflop");
  });

  it("asks the odds worker about the acting player's own cards only, then shows the win chance", () => {
    MockWorker.all = [];
    vi.stubGlobal("Worker", MockWorker);
    act(() => button("call 1").click());
    openTab("Replay");
    stepTo("To the start");
    stepTo("One step forward");
    // The table's seat odds use their own worker; pick the one that got the decision's helper job.
    const worker = MockWorker.all.find((candidate) => candidate.postMessage.mock.calls.some(([call]) => call.kind === "helper"))!;
    const request = worker.postMessage.mock.calls.filter(([call]) => call.kind === "helper").at(-1)![0];
    expect(request).toMatchObject({ kind: "helper", input: { opponents: 1, seed: 42 } });
    expect(request.input.hole).toHaveLength(2);
    expect(request.input.board).toHaveLength(0);
    const result = { current: "high-card", byRiver: {}, win: 0.6, tie: 0.04, iterations: 3000 };
    act(() => worker.onmessage?.({ data: { id: request.id, kind: "helper", result } } as MessageEvent));
    expect(panel("replay").textContent).toContain("won about 64% of simulated deals against 1 random hand.");
    expect(panel("replay").textContent).not.toContain("Counting…");
  });

  it("says why the bot moved, from the reason saved with its move, and not for your own moves", () => {
    act(() => button("call 1").click());
    openTab("Replay");
    stepTo("To the start");
    stepTo("One step forward");
    expect(panel("replay").querySelector(".review-why")).toBeNull();
    const entries = [...panel("replay").querySelectorAll<HTMLButtonElement>(".decision-list button")];
    expect(entries.length).toBeGreaterThan(1);
    act(() => entries[1]!.click());
    const why = panel("replay").querySelector(".review-why")!;
    expect(why.textContent).toContain("Why the bot chose it");
    // The default opponent is the Caller, which does not look at its cards.
    expect(why.textContent).toContain("This bot always checks, or calls when it cannot check.");
    expect(why.textContent).not.toContain("No reason was saved");
  });

  it("is available in the other languages", () => {
    act(() => button("call 1").click());
    act(() => container.querySelector<HTMLButtonElement>('.lang-switch [aria-label="Deutsch"]')!.click());
    openTab("Replay");
    stepTo("Zum Anfang");
    stepTo("Einen Schritt vor");
    expect(panel("replay").textContent).toContain("button (Spieler) wählte call 1 auf dem preflop.");
  });
});

describe("lab tabs", () => {
  it("sends a seeded bot comparison to a worker and shows the result", () => {
    vi.stubGlobal("Worker", MockWorker);
    openTab("Bots");
    act(() => button("Start comparison").click());
    const request = MockWorker.latest.postMessage.mock.calls[0]![0];
    expect(request).toEqual({
      kind: "matchup", botA: { id: "probability" }, botB: { id: "check-call" }, deals: 1_000, seed: 42
    });
    expect(button("Cancel", panel("bots"))).toBeTruthy();
    const result = runMatchupLab({ ...request, deals: 20 });
    act(() => MockWorker.latest.onmessage?.({ data: { ok: true, result } } as MessageEvent));
    expect(MockWorker.latest.terminated).toBe(true);
    expect(panel("bots").querySelector('[aria-label="Bot comparison result"]')?.textContent).toContain("Calculator");
  });

  it("shows worker errors as alerts", () => {
    vi.stubGlobal("Worker", MockWorker);
    openTab("Learn");
    act(() => button("Train").click());
    act(() => MockWorker.latest.onmessage?.({ data: { ok: false, error: "iterations must be a whole number" } } as MessageEvent));
    expect(panel("learn").querySelector('[role="alert"]')?.textContent).toContain("iterations must be");
  });

  it("marks kept and eliminated bots, then lets you play the champion", () => {
    vi.stubGlobal("Worker", MockWorker);
    openTab("Evolve");
    act(() => button("Start breeding").click());
    const request = MockWorker.latest.postMessage.mock.calls[0]![0];
    expect(request).toMatchObject({ kind: "evolve", generations: 4, eliteCount: 2, seed: 42 });
    const result = runEvolveLab({ ...request, generations: 1, dealsPerMatchup: 10 });
    act(() => MockWorker.latest.onmessage?.({ data: { ok: true, result } } as MessageEvent));
    expect(panel("evolve").querySelectorAll("tr.kept")).toHaveLength(2);
    expect(panel("evolve").querySelectorAll("tr.eliminated")).toHaveLength(1);
    act(() => button("Play against the champion").click());
    expect(panel("play").hidden).toBe(false);
    expect(container.querySelector(".seat-1 strong")!.textContent).toBe(`S1 EVOLVED ${result.champion.id.toUpperCase()}`);
  });
});

describe("live breeding", () => {
  const evolve = () => panel("evolve");
  const live = () => evolve().querySelector<HTMLElement>("section.evolve-live");
  const rows = () => [...evolve().querySelectorAll("section.evolve-live tbody tr:not(.best)")].map((row) => [...row.querySelectorAll("td")].map((cell) => cell.textContent));
  const bestBots = () => [...evolve().querySelectorAll("section.evolve-live tr.best")].map((row) => row.textContent);
  const point = (generation: number, leaderId: string, genome: HeuristicGenome, won: number, lost: number, tied: number, chips: number, range: number): GenerationPoint => ({
    generation, leaderId, genome, deals: won + lost + tied, dealsWon: won, dealsLost: lost, dealsTied: tied, chipsPerDeal: chips, chipsPerDealRange: range
  });
  // Real generations for the cards under the table; the measured points are written out by hand, so every number is known.
  const real = runEvolveLab({ kind: "evolve", generations: 3, eliteCount: 2, childrenPerParent: 2, dealsPerMatchup: 10, mutationRate: 0.05, seed: 42 });
  const points = [
    point(0, "alpha", { callThreshold: 0.35, raiseThreshold: 0.62, bluffFrequency: 0.12 }, 374, 191, 435, 1.51, 1.3),
    point(1, "beta", { callThreshold: 0.45, raiseThreshold: 0.76, bluffFrequency: 0.15 }, 419, 262, 319, 1.12, 1.25),
    point(2, "gamma", { callThreshold: 0.4, raiseThreshold: 0.76, bluffFrequency: 0.1 }, 387, 240, 373, 0.96, 1.2)
  ];
  const report = (worker: MockWorker, index: number, total = 4) => act(() => worker.onmessage?.({
    data: { ok: true, progress: { kind: "evolve", total, step: real.evolution.steps[index]!, point: points[index]! } }
  } as MessageEvent));
  const startRun = () => {
    act(() => button("Start breeding").click());
    return MockWorker.latest;
  };
  beforeEach(() => {
    vi.stubGlobal("Worker", MockWorker);
    openTab("Evolve");
  });

  it("shows nothing about the run until the first generation is finished", () => {
    startRun();
    expect(evolve().textContent).toContain("Tournaments running in the background");
    expect(live()).toBeNull();
  });

  it("adds each generation to the table as it finishes, with the generation cards under it", () => {
    const worker = startRun();
    report(worker, 0);
    expect(rows()).toHaveLength(1);
    expect(evolve().querySelectorAll('section[aria-label^="Generation "]')).toHaveLength(1);
    expect(live()!.textContent).toContain("1 of 4 generations finished");
    report(worker, 1);
    report(worker, 2);
    expect(rows()).toHaveLength(3);
    expect(evolve().querySelectorAll('section[aria-label^="Generation "]')).toHaveLength(3);
    expect(live()!.textContent).toContain("3 of 4 generations finished");
    // Still running: the worker is still going, no champion yet, and the run can still be cancelled.
    expect(worker.terminated).toBe(false);
    expect(evolve().querySelector('section[aria-label="Champion"]')).toBeNull();
    expect(button("Cancel", evolve())).toBeTruthy();
    expect(button("Start breeding").disabled).toBe(true);
  });

  it("shows win rate, chips with their luck range, and the strategy of each generation's best bot", () => {
    const worker = startRun();
    report(worker, 0);
    report(worker, 1);
    report(worker, 2);
    expect(rows()).toEqual([
      ["0", "66%", "1.51±1.30", "0.35", "0.62", "12%"],
      // 419 of 681 decided deals; calls from 0.35 to 0.45, raises from 0.62 to 0.76, bluffs 12% to 15%.
      ["1", "62%", "1.12±1.25", "0.45(+0.10)", "0.76(+0.14)", "15%(+3)"],
      // Calls drop back to 0.40 (-0.05), raises stay at 0.76 (no change shown), bluffs drop from 15% to 10%.
      ["2", "62%", "0.96±1.20", "0.40(-0.05)", "0.76", "10%(-5)"]
    ]);
    // Under each generation's numbers, the bot they belong to.
    expect(bestBots()).toEqual([
      "Best bot: alpha · 374 deals won, 191 lost, 435 level",
      "Best bot: beta · 419 deals won, 262 lost, 319 level",
      "Best bot: gamma · 387 deals won, 240 lost, 373 level"
    ]);
  });

  it("says in plain text what each win rate is made of, not only on hover", () => {
    const worker = startRun();
    report(worker, 0);
    expect(live()!.querySelector("tr.best")!.textContent).toContain("374 deals won, 191 lost, 435 level");
    expect(live()!.querySelector("[title]")).toBeNull();
    expect(live()!.textContent).toContain("all three counts are under each row");
  });

  it("explains why the last row's best bot can differ from the champion", () => {
    const worker = startRun();
    report(worker, 0);
    expect(live()!.textContent).toContain("The champion is picked from the last generation on separate fresh deals, so it can be a different bot from the last row.");
  });

  it("names the bar once, so a screen reader does not hear the progress twice", () => {
    const worker = startRun();
    report(worker, 0);
    const bar = live()!.querySelector('[role="progressbar"]')!;
    expect(bar.getAttribute("aria-label")).toBe("How the breeding is going");
    const progress = "1 of 4 generations finished";
    const announced = [...live()!.querySelectorAll("[aria-live], [aria-label]")].filter((element) => element.textContent === progress || element.getAttribute("aria-label") === progress);
    expect(announced).toHaveLength(1);
  });

  it("shows a bar for how far the run is", () => {
    const worker = startRun();
    report(worker, 0, 4);
    report(worker, 1, 4);
    const bar = live()!.querySelector<HTMLElement>('[role="progressbar"]')!;
    expect(bar.getAttribute("aria-valuenow")).toBe("2");
    expect(bar.getAttribute("aria-valuemax")).toBe("4");
    expect(bar.querySelector<HTMLElement>("span")!.style.width).toBe("50%");
  });

  it("does not count level deals when it works out the win rate, and shows a dash if every deal was level", () => {
    const worker = startRun();
    act(() => worker.onmessage?.({ data: { ok: true, progress: {
      kind: "evolve", total: 4, step: real.evolution.steps[0]!, point: point(0, "level", points[0]!.genome, 0, 0, 1000, 0, 0.5)
    } } } as MessageEvent));
    expect(rows()[0]![1]).toBe("–");
  });

  it("keeps the table when the run is done, without the bar, and adds the champion", () => {
    const worker = startRun();
    report(worker, 0);
    report(worker, 1);
    report(worker, 2);
    act(() => worker.onmessage?.({ data: { ok: true, result: { ...real, trend: points } } } as MessageEvent));
    expect(rows()).toHaveLength(3);
    expect(live()!.querySelector('[role="progressbar"]')).toBeNull();
    expect(live()!.textContent).not.toContain("generations finished");
    expect(evolve().querySelector('section[aria-label="Champion"]')).not.toBeNull();
    // One card per generation, not the live ones and the final ones both.
    expect(evolve().querySelectorAll('section[aria-label^="Generation "]')).toHaveLength(3);
    expect(evolve().querySelectorAll("section.evolve-live")).toHaveLength(1);
  });

  it("shows the measured table for a real finished run, with one row for each generation", () => {
    const worker = startRun();
    act(() => worker.onmessage?.({ data: { ok: true, result: real } } as MessageEvent));
    expect(rows()).toHaveLength(3);
    // Numbered from 0 like the generation cards below the table.
    expect(rows().map((row) => row[0])).toEqual(["0", "1", "2"]);
    expect([...evolve().querySelectorAll('section[aria-label^="Generation "]')].map((card) => card.getAttribute("aria-label"))).toEqual(["Generation 0", "Generation 1", "Generation 2"]);
    expect(bestBots()).toEqual(real.trend.map((entry) => `Best bot: ${entry.leaderId} · ${entry.dealsWon} deals won, ${entry.dealsLost} lost, ${entry.dealsTied} level`));
    for (const row of rows()) {
      expect(row[1]).toMatch(/^\d+%$/);
      expect(row[2]).toMatch(/^-?\d+\.\d{2}±\d+\.\d{2}$/);
    }
  });

  it("forgets the table when you cancel, and ignores anything a cancelled run still sends", () => {
    const first = startRun();
    report(first, 0);
    expect(live()).not.toBeNull();
    act(() => button("Cancel", evolve()).click());
    expect(live()).toBeNull();
    report(first, 1);
    expect(live()).toBeNull();
    // A new run starts clean, and the old run's late message does not leak into it.
    const second = startRun();
    expect(second).not.toBe(first);
    report(first, 2);
    expect(live()).toBeNull();
    report(second, 0);
    expect(rows()).toHaveLength(1);
    expect(bestBots()).toEqual(["Best bot: alpha · 374 deals won, 191 lost, 435 level"]);
  });

  it("shows an error instead of the table if the run fails part-way", () => {
    const worker = startRun();
    report(worker, 0);
    act(() => worker.onmessage?.({ data: { ok: false, error: "The run broke" } } as MessageEvent));
    expect(live()).toBeNull();
    expect(evolve().querySelector('[role="alert"]')!.textContent).toBe("The run broke");
  });

  it("is in German too, with the Swiss number format the app uses (a dot for decimals)", () => {
    act(() => container.querySelector<HTMLButtonElement>('.lang-switch [aria-label="Deutsch"]')!.click());
    act(() => button("Zucht starten").click());
    const worker = MockWorker.latest;
    report(worker, 0);
    report(worker, 1);
    const section = live()!;
    expect(section.getAttribute("aria-label")).toBe("So läuft die Zucht");
    expect(section.textContent).toContain("2 von 4 Generationen fertig");
    expect(section.textContent).toContain("Zufall, Mitgeher, Vorsichtig, Angriffig, Rechner");
    expect(rows()[1]).toEqual(["1", "62%", "1.12±1.25", "0.45(+0.10)", "0.76(+0.14)", "15%(+3)"]);
    expect(bestBots()).toEqual([
      "Bester Bot: alpha · 374 Austeilungen gewonnen, 191 verloren, 435 unentschieden",
      "Bester Bot: beta · 419 Austeilungen gewonnen, 262 verloren, 319 unentschieden"
    ]);
    expect(section.textContent).toContain("darum kann er ein anderer Bot sein als in der letzten Zeile.");
  });
});

describe("difficulty levels", () => {
  const levels = (groupLabel = "Difficulty") =>
    [...panel("play").querySelectorAll<HTMLButtonElement>(`[role="group"][aria-label="${groupLabel}"] button`)];
  const pressed = () => levels().filter((level) => level.getAttribute("aria-pressed") === "true").map((level) => level.textContent);
  const opponentSelect = () => {
    const field = [...panel("play").querySelectorAll("label.field")].find((label) => label.querySelector("span")?.textContent === "Opponent");
    return field!.querySelector<HTMLSelectElement>("select")!;
  };

  it("lists eight levels from Beginner to Grandmaster and starts on Medium, the Caller", () => {
    expect(levels().map((level) => level.textContent)).toEqual(["Beginner", "Easy", "Medium", "Hard", "Expert", "Champion", "Master", "Grandmaster"]);
    expect(pressed()).toEqual(["Medium"]);
    expect(opponentSelect().value).toBe("check-call");
  });

  it("sets the opponent from the level you pick", () => {
    act(() => button("Hard", panel("play")).click());
    expect(pressed()).toEqual(["Hard"]);
    expect(opponentSelect().value).toBe("aggressive");
    expect(container.querySelector(".seat-1 strong")!.textContent).toBe("S1 AGGRESSIVE");
    act(() => button("Champion", panel("play")).click());
    expect(pressed()).toEqual(["Champion"]);
    expect(container.querySelector(".seat-1 strong")!.textContent).toBe("S1 CHAMPION");
    expect(panel("play").textContent).toContain("The strongest bot that only rates its own two cards");
    act(() => button("Master", panel("play")).click());
    expect(pressed()).toEqual(["Master"]);
    expect(opponentSelect().value).toBe("search");
    expect(container.querySelector(".seat-1 strong")!.textContent).toBe("S1 THINKER");
    expect(panel("play").textContent).toContain("Before every move it simulates");
  });

  it("loads the neural net when you pick Grandmaster, and only then", async () => {
    expect([...opponentSelect().options].map((option) => option.value)).not.toContain("network");
    act(() => button("Grandmaster", panel("play")).click());
    expect(panel("play").textContent).toContain("Loading the neural net");
    expect(levels().every((level) => level.disabled)).toBe(true);
    await vi.waitFor(() => expect(pressed()).toEqual(["Grandmaster"]), { timeout: 10_000 });
    expect(opponentSelect().value).toBe("network");
    expect(container.querySelector(".seat-1 strong")!.textContent).toBe("S1 NEURAL NET");
    expect(panel("play").textContent).toContain("It beats the Thinker heads-up");
    expect(panel("play").textContent).not.toContain("Loading the neural net");
    // The Bots tab's tools offer it too (their worker downloads it itself), once in each list.
    openTab("Bots");
    for (const select of panel("bots").querySelectorAll("select")) {
      const values = [...select.querySelectorAll("option")].map((option) => option.value);
      if (values.includes("check-call")) expect(values.filter((value) => value === "network")).toHaveLength(1);
    }
  });

  it("offers the neural net in the Bots tab before it is loaded on the page", () => {
    openTab("Bots");
    const bots = [...panel("bots").querySelectorAll("select")][0]!;
    expect([...bots.querySelectorAll("option")].map((option) => option.value)).toContain("network");
    expect(opponentSelect().options.length).toBeGreaterThan(0);
    expect([...opponentSelect().options].map((option) => option.value)).not.toContain("network");
  });

  it("follows the Opponent list: picking a bot there moves the level, a bred bot clears it", () => {
    act(() => {
      const select = opponentSelect();
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, "probability");
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(pressed()).toEqual(["Expert"]);
    vi.stubGlobal("Worker", MockWorker);
    openTab("Evolve");
    act(() => button("Start breeding").click());
    const request = MockWorker.latest.postMessage.mock.calls[0]![0];
    const result = runEvolveLab({ ...request, generations: 1, dealsPerMatchup: 10 });
    act(() => MockWorker.latest.onmessage?.({ data: { ok: true, result } } as MessageEvent));
    act(() => button("Play against the champion").click());
    expect(pressed()).toEqual([]);
    expect(panel("play").textContent).toContain("Custom opponent");
  });

  it("is switched off in pass-and-play, where there is no computer opponent", () => {
    act(() => panel("play").querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
    expect(levels().every((level) => level.disabled)).toBe(true);
    expect(pressed()).toEqual([]);
  });

  it("is available in the other languages", () => {
    act(() => container.querySelector<HTMLButtonElement>('.lang-switch [aria-label="Deutsch"]')!.click());
    expect(panel("play").querySelector('[aria-label="Schwierigkeit"]')).not.toBeNull();
    expect(levels("Schwierigkeit").map((level) => level.textContent)).toEqual(["Anfänger", "Leicht", "Mittel", "Schwer", "Experte", "Champion", "Meister", "Großmeister"]);
    act(() => container.querySelector<HTMLButtonElement>('.lang-switch [aria-label="Italiano"]')!.click());
    expect(levels("Difficoltà").map((level) => level.textContent)).toEqual(["Principiante", "Facile", "Medio", "Difficile", "Esperto", "Campione", "Maestro", "Gran maestro"]);
  });
});

describe("stats and saved hands", () => {
  const statsText = () => panel("stats").textContent!;
  const remount = () => {
    act(() => root.unmount());
    root = createRoot(container);
    act(() => root.render(<App />));
  };

  it("saves a finished hand against the computer and counts it in Stats", () => {
    expect(statsText()).toContain("No finished hands yet");
    act(() => button("fold").click());
    expect(JSON.parse(store.get("ai-poker-hands")!)).toMatchObject({ version: 1, hands: [{ opponentId: "check-call" }] });
    openTab("Stats");
    expect(statsText()).toContain("Hands played1");
    expect(statsText()).toContain("Hands won0 (0%)");
    expect(statsText()).toContain("Chips in total-1");
    expect(panel("stats").querySelector("tbody td")!.textContent).toBe("100%");
    act(() => button("New hand").click());
    act(() => button("fold").click());
    expect(statsText()).toContain("Hands played2");
    expect(statsText()).toContain("Caller");
  });

  it("does not save hands you play against yourself, or the same hand twice", () => {
    act(() => panel("play").querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
    act(() => button("fold").click());
    expect(store.has("ai-poker-hands")).toBe(false);
    act(() => panel("play").querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
    act(() => button("Reset hand").click());
    act(() => button("fold").click());
    act(() => button("Reset hand").click());
    act(() => button("fold").click());
    expect(JSON.parse(store.get("ai-poker-hands")!).hands).toHaveLength(1);
  });

  const savedHands = () => JSON.parse(store.get("ai-poker-hands") ?? '{"hands":[]}').hands as { opponentId: string }[];
  const computerBox = () => panel("play").querySelector<HTMLInputElement>('input[type="checkbox"]')!;

  it("does not save a pass-and-play hand, even if you turn the computer back on afterwards", () => {
    act(() => computerBox().click());
    act(() => button("fold").click());
    act(() => computerBox().click());
    expect(store.has("ai-poker-hands")).toBe(false);
    openTab("Stats");
    expect(statsText()).toContain("No finished hands yet");
  });

  it("does not save a hand whose opponent changed in the middle, and saves the next one under the new opponent", () => {
    act(() => button("Hard", panel("play")).click());
    act(() => button("fold").click());
    expect(store.has("ai-poker-hands")).toBe(false);
    act(() => button("New hand").click());
    act(() => button("fold").click());
    expect(savedHands().map((hand) => hand.opponentId)).toEqual(["aggressive"]);
  });

  it("does not save a hand loaded from text, even when you play it to the end", () => {
    openTab("Tech");
    const box = panel("dev").querySelector<HTMLTextAreaElement>("textarea")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box, serializeEvents([event("hand-started", { seed: 5, seatCount: 2 })]));
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => button("Load", panel("dev")).click());
    openTab("Game");
    act(() => button("fold").click());
    expect(container.textContent).toContain("Hand complete");
    expect(store.has("ai-poker-hands")).toBe(false);
  });

  it("does not bring a deleted hand back when you change the opponent afterwards", () => {
    act(() => button("fold").click());
    openTab("Stats");
    act(() => button("Clear saved hands", panel("stats")).click());
    act(() => button("Yes, delete", panel("stats")).click());
    openTab("Game");
    act(() => button("Hard", panel("play")).click());
    act(() => computerBox().click());
    act(() => computerBox().click());
    expect(store.has("ai-poker-hands")).toBe(false);
  });

  it("keeps hands another open tab saved, instead of overwriting them", () => {
    const other = archiveHand(playHand(7, 2, checkOrCall), "random", 1);
    store.set("ai-poker-hands", JSON.stringify({ version: 1, hands: [other] }));
    act(() => button("fold").click());
    const hands = savedHands() as { id: string; opponentId: string }[];
    expect(hands).toHaveLength(2);
    expect(hands.map((hand) => hand.opponentId).sort()).toEqual(["check-call", "random"]);
  });

  it("keeps your hands for the next visit", () => {
    act(() => button("fold").click());
    remount();
    openTab("Stats");
    expect(statsText()).toContain("Hands played1");
  });

  it("opens a saved hand in Replay without touching the hand you are playing", () => {
    act(() => button("fold").click());
    act(() => button("New hand").click());
    act(() => button("call 1").click());
    expect(container.querySelector(".street")!.textContent).toBe("flop");
    openTab("Stats");
    act(() => button("Watch", panel("stats")).click());
    expect(panel("replay").hidden).toBe(false);
    expect(panel("replay").textContent).toContain("Watching a saved hand against Caller.");
    expect(panel("replay").textContent).toContain("1. button · fold · preflop");
    expect(container.querySelector(".hud")!.textContent).toContain("REPLAY");
    act(() => button("Back to the live hand").click());
    expect(panel("play").hidden).toBe(false);
    expect(container.querySelector(".street")!.textContent).toBe("flop");
    expect(panel("replay").textContent).not.toContain("Watching a saved hand");
  });

  it("asks before deleting everything, and deletes only when you confirm", () => {
    act(() => button("fold").click());
    openTab("Stats");
    act(() => button("Clear saved hands", panel("stats")).click());
    expect(panel("stats").querySelector('[role="alert"]')!.textContent).toContain("Delete the saved hand from this browser?");
    act(() => button("Cancel", panel("stats")).click());
    expect(store.has("ai-poker-hands")).toBe(true);
    act(() => button("Clear saved hands", panel("stats")).click());
    act(() => button("Yes, delete", panel("stats")).click());
    expect(store.has("ai-poker-hands")).toBe(false);
    expect(statsText()).toContain("No finished hands yet");
  });

  it("still counts hands, and says so, when the browser blocks saving", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => null,
      setItem: () => { throw new Error("blocked"); },
      removeItem: () => { throw new Error("blocked"); }
    });
    act(() => button("fold").click());
    openTab("Stats");
    expect(statsText()).toContain("Hands played1");
    expect(panel("stats").querySelector('[role="alert"]')!.textContent).toContain("did not allow saving");
  });

  it("is available in the other languages", () => {
    act(() => button("fold").click());
    act(() => container.querySelector<HTMLButtonElement>('.lang-switch [aria-label="Deutsch"]')!.click());
    openTab("Zahlen");
    expect(statsText()).toContain("Deine Zahlen");
    expect(statsText()).toContain("Gespielte Hände1");
    expect(statsText()).toContain("Gegen jeden Gegner");
  });
});

describe("coach mode", () => {
  const coachBox = () => [...panel("play").querySelectorAll<HTMLInputElement>('input[type="checkbox"]')]
    .find((box) => box.closest("label")?.textContent?.includes("Coach mode"))!;
  const remount = () => {
    act(() => root.unmount());
    root = createRoot(container);
    act(() => root.render(<App />));
  };
  const preload = (hands: unknown[]) => {
    store.set("ai-poker-hands", JSON.stringify({ version: 1, hands }));
    remount();
  };
  // Without a worker the numbers are counted on the page, one hand per timer tick.
  const settle = async () => {
    for (let round = 0; round < 8; round += 1) await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  };
  const foldedHand = (equities?: number[]) => ({ ...archiveHand(playHand(5, 2, foldWhenPossible), "check-call", 5), ...(equities ? { equities } : {}) });

  it("is off until you turn it on, and remembers your choice", () => {
    expect(coachBox().checked).toBe(false);
    act(() => button("fold").click());
    expect(container.querySelector(".coach-panel")).toBeNull();
    act(() => coachBox().click());
    expect(panel("play").textContent).toContain("the coach tells you which decisions were fine");
    expect(store.get("ai-poker-coach")).toBe("1");
    remount();
    expect(coachBox().checked).toBe(true);
  });

  it("reviews a finished hand against the computer, decision by decision", async () => {
    act(() => coachBox().click());
    act(() => button("fold").click());
    await settle();
    const coach = container.querySelector(".coach-panel")!;
    expect(coach.textContent).toMatch(/(No mistakes in 1 decision|1 mistake in 1 decision)/);
    expect(coach.textContent).toMatch(/preflop · fold: (Good fold|Close\.|Mistake\. You folded)/);
    expect(coach.textContent).toContain("The odds count random hidden hands");
    expect(coach.querySelectorAll("li")).toHaveLength(1);
  });

  it("says so when the hand is one the coach does not review", () => {
    act(() => coachBox().click());
    act(() => panel("play").querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
    act(() => button("fold").click());
    expect(container.querySelector(".coach-panel")!.textContent).toContain("reviews hands you play against the computer from the first move");
  });

  it("stores your chance to win at each decision with the saved hand", async () => {
    act(() => button("fold").click());
    await settle();
    const [saved] = JSON.parse(store.get("ai-poker-hands")!).hands as { equities: number[] }[];
    expect(saved!.equities).toHaveLength(1);
    expect(saved!.equities[0]).toBeGreaterThanOrEqual(0);
    expect(saved!.equities[0]).toBeLessThanOrEqual(1);
  });

  it("shows what the coach found in Stats, and lists the biggest mistakes with a way to watch them", () => {
    // Folding 95% to win when a 1-chip call into 3 needed 25%: worth 0.95 x 4 - 1 = 2.8 chips.
    preload([foldedHand([0.95])]);
    openTab("Stats");
    const text = panel("stats").textContent!;
    expect(text).toContain("What the coach found");
    expect(text).toContain("1 mistake in 1 decision, about 2.8 chips lost in total.");
    expect(text).toContain("Raises that were bluffsno data yet");
    expect(text).toContain("preflop · fold: you had about 95%, the call needed 25% (about 2.8 chips lost)");
    const watch = [...panel("stats").querySelectorAll<HTMLButtonElement>(".decision-list button")].at(-1)!;
    act(() => watch.click());
    expect(panel("replay").hidden).toBe(false);
    expect(panel("replay").textContent).toContain("Step 2 of 2");
    expect(panel("replay").textContent).toContain("button (player) chose fold on the preflop.");
  });

  it("works the numbers out in the background and fills them in when they arrive", () => {
    MockWorker.all = [];
    vi.stubGlobal("Worker", MockWorker);
    preload([foldedHand()]);
    openTab("Stats");
    expect(panel("stats").textContent).toContain("The coach is still counting 1 hand.");
    const worker = MockWorker.all.find((candidate) => candidate.postMessage.mock.calls.some(([call]) => call.kind === "batch"))!;
    const request = worker.postMessage.mock.calls.filter(([call]) => call.kind === "batch").at(-1)![0];
    expect(request.input).toHaveLength(1);
    expect(request.input[0].hole).toHaveLength(2);
    expect(request.input[0]).toMatchObject({ opponents: 1, seed: 5 });
    act(() => worker.onmessage?.({ data: { id: request.id, kind: "batch", result: [0.123456] } } as MessageEvent));
    expect(panel("stats").textContent).not.toContain("still counting");
    expect(JSON.parse(store.get("ai-poker-hands")!).hands[0].equities).toEqual([0.1235]);
  });

  it("counts on the page when the worker cannot start, so the coach never waits forever", async () => {
    vi.stubGlobal("Worker", class { constructor() { throw new Error("blocked"); } });
    act(() => coachBox().click());
    act(() => button("fold").click());
    await settle();
    expect(container.querySelector(".coach-panel")!.textContent).toMatch(/(No mistakes in 1 decision|1 mistake in 1 decision)/);
    expect(JSON.parse(store.get("ai-poker-hands")!).hands[0].equities).toHaveLength(1);
  });

  it("counts on the page when the worker reports an error", async () => {
    MockWorker.all = [];
    vi.stubGlobal("Worker", MockWorker);
    act(() => button("fold").click());
    const worker = MockWorker.all.find((candidate) => candidate.postMessage.mock.calls.some(([call]) => call.kind === "batch"))!;
    const request = worker.postMessage.mock.calls.filter(([call]) => call.kind === "batch").at(-1)![0];
    act(() => worker.onmessage?.({ data: { id: request.id, kind: "error", message: "boom" } } as MessageEvent));
    await settle();
    expect(JSON.parse(store.get("ai-poker-hands")!).hands[0].equities).toHaveLength(1);
  });

  it("is available in the other languages", () => {
    act(() => container.querySelector<HTMLButtonElement>('.lang-switch [aria-label="Deutsch"]')!.click());
    expect(panel("play").textContent).toContain("Coach-Modus: meine Hände auswerten");
    preload([foldedHand([0.95])]);
    act(() => container.querySelector<HTMLButtonElement>('.lang-switch [aria-label="Deutsch"]')!.click());
    openTab("Zahlen");
    expect(panel("stats").textContent).toContain("Das hat der Coach gefunden");
    expect(panel("stats").textContent).toContain("1 Fehler bei 1 Entscheidung");
  });
});

describe("Exploit me report and the Adaptive bot", () => {
  const remount = () => {
    act(() => root.unmount());
    root = createRoot(container);
    act(() => root.render(<App />));
  };
  /** Saved hands for the player in seat 0, one per seed, played with the same scripted habit. */
  const hands = (count: number, chooser: Parameters<typeof playHand>[2], first = 100) =>
    Array.from({ length: count }, (_, index) => archiveHand(playHand(first + index, 2, chooser), "check-call", first + index));
  const preload = (saved: unknown[]) => {
    store.set("ai-poker-hands", JSON.stringify({ version: 1, hands: saved }));
    remount();
  };
  const statsText = () => panel("stats").textContent!;
  const opponentSelect = (labelText = "Opponent") => {
    const field = [...panel("play").querySelectorAll("label.field")].find((label) => label.querySelector("span")?.textContent === labelText);
    return field!.querySelector<HTMLSelectElement>("select")!;
  };

  it("waits for ten hands before it says anything about you", () => {
    preload(hands(3, foldsToRealBets));
    openTab("Stats");
    expect(statsText()).toContain("Exploit me");
    expect(statsText()).toContain("Not enough hands yet: 3 of 10.");
    expect(statsText()).not.toContain("The Adaptive bot now bluffs");
  });

  it("sees a player who folds to bets, and has the bot bluff more", () => {
    preload(hands(12, foldsToRealBets));
    openTab("Stats");
    expect(statsText()).toContain("You fold to 100% of the bets you face (12 bets). A smart opponent bluffs you more often.");
    expect(statsText()).toContain("The Adaptive bot now bluffs 27% of the time (normal: 12%).");
    expect(statsText()).toContain("Based on your 12 saved hands against the other bots (hands against the Adaptive bot and the Reader are left out). A small sample can mislead.");
  });

  it("sees a player who never folds, and has the bot stop bluffing", () => {
    preload(hands(12, callsEveryBet));
    openTab("Stats");
    expect(statsText()).toMatch(/You fold to only 0% of the bets you face \(\d+ bets\)\./);
    expect(statsText()).toContain("The Adaptive bot now bluffs 0% of the time (normal: 12%).");
  });

  it("sees a player who raises a lot before the flop", () => {
    preload(hands(12, raisesEveryTime));
    openTab("Stats");
    expect(statsText()).toContain("You raise before the flop in 100% of your hands.");
    expect(statsText()).toContain("bluffs 0% of the time");
  });

  it("finds nothing to exploit in balanced play, and leaves the bot as it is", () => {
    preload([...hands(8, foldsToRealBets, 200), ...hands(4, callsEveryBet, 300)]);
    openTab("Stats");
    expect(statsText()).toContain("No clear habit to exploit yet.");
    expect(statsText()).toContain("The Adaptive bot keeps its normal bluff rate of 12%.");
  });

  it("offers the Adaptive bot as an opponent, with how much it has learned", () => {
    preload(hands(3, foldsToRealBets));
    expect([...opponentSelect().options].map((option) => option.textContent)).toContain("Adaptive");
    openTab("Stats");
    act(() => button("Play against the Adaptive bot", panel("stats")).click());
    expect(panel("play").hidden).toBe(false);
    expect(opponentSelect().value).toBe("adaptive");
    expect(container.querySelector(".seat-1 strong")!.textContent).toBe("S1 ADAPTIVE");
    expect(panel("play").textContent).toContain("Still learning you: 3 of 10 hands.");
    expect(panel("play").textContent).toContain("Learns how you play.");
  });

  it("shows how it has adapted once it knows you", () => {
    preload(hands(12, foldsToRealBets));
    openTab("Stats");
    act(() => button("Play against the Adaptive bot", panel("stats")).click());
    expect(panel("play").textContent).toContain("Adapted to you: it bluffs 27% of the time (normal: 12%).");
  });

  it("sends the genome it learned to the worker when you compare it with another bot", () => {
    vi.stubGlobal("Worker", MockWorker);
    preload(hands(12, foldsToRealBets));
    openTab("Bots");
    expect(panel("bots").textContent).toContain("Learns how you play.");
    const botA = [...panel("bots").querySelectorAll("label.field")].find((label) => label.querySelector("span")?.textContent === "Bot A")!
      .querySelector<HTMLSelectElement>("select")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(botA, "adaptive");
      botA.dispatchEvent(new Event("change", { bubbles: true }));
    });
    act(() => button("Start comparison").click());
    const request = MockWorker.latest.postMessage.mock.calls.find(([call]) => call.kind === "matchup")![0];
    expect(request.botA.id).toBe("adaptive");
    expect(request.botA.genome.bluffFrequency).toBeCloseTo(0.27, 12);
    expect(request.botB).toEqual({ id: "check-call" });
  });

  it("leaves hands against the Adaptive bot out of what it learns, so it cannot learn from its own bluffs", () => {
    const againstAdaptive = Array.from({ length: 12 }, (_, index) => archiveHand(playHand(500 + index, 2, foldsToRealBets), "adaptive", 500 + index));
    preload(againstAdaptive);
    openTab("Stats");
    expect(statsText()).toContain("Not enough hands yet: 0 of 10.");
    expect(statsText()).not.toContain("The Adaptive bot now bluffs");
    act(() => button("Play against the Adaptive bot", panel("stats")).click());
    expect(panel("play").textContent).toContain("Still learning you: 0 of 10 hands.");
  });

  describe("the Reader", () => {
    const chooseOpponent = (id: string) => act(() => {
      const select = opponentSelect();
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, id);
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });

    it("is offered as an opponent, plays like the Thinker while it learns, and is not a custom opponent", () => {
      preload(hands(3, foldsToRealBets));
      expect([...opponentSelect().options].map((option) => option.textContent)).toContain("Reader");
      chooseOpponent("reader");
      expect(container.querySelector(".seat-1 strong")!.textContent).toBe("S1 READER");
      expect(panel("play").textContent).toContain("Still learning you: 3 of 10 hands.");
      expect(panel("play").textContent).toContain("Thinks like the Thinker and reads how you play.");
      expect(panel("play").textContent).not.toContain("Custom opponent");
    });

    it("says what it read: it bluffs a player who folds, and stops bluffing one who calls everything", () => {
      preload(hands(12, foldsToRealBets));
      chooseOpponent("reader");
      expect(panel("play").textContent).toContain("It has read you: you fold to many bets, so it bluffs 10% of the time.");
      remount();
      preload(hands(12, callsEveryBet));
      chooseOpponent("reader");
      expect(panel("play").textContent).toContain("It has read you: you rarely fold or you raise a lot. Bluffing you would not pay, so it plays like the Thinker, which never bluffs.");
    });

    it("sends the settings it chose to the worker when you compare it with another bot", () => {
      vi.stubGlobal("Worker", MockWorker);
      preload(hands(12, foldsToRealBets));
      openTab("Bots");
      const botA = [...panel("bots").querySelectorAll("label.field")].find((label) => label.querySelector("span")?.textContent === "Bot A")!
        .querySelector<HTMLSelectElement>("select")!;
      act(() => {
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(botA, "reader");
        botA.dispatchEvent(new Event("change", { bubbles: true }));
      });
      act(() => button("Start comparison").click());
      const request = MockWorker.latest.postMessage.mock.calls.find(([call]) => call.kind === "matchup")![0];
      expect(request.botA).toEqual({ id: "reader", search: { iterations: 200, raiseEdge: 1.1, callMargin: 0.05, bluffFrequency: 0.1 } });
    });

    it("leaves hands against itself out of what it learns", () => {
      preload(Array.from({ length: 12 }, (_, index) => archiveHand(playHand(700 + index, 2, foldsToRealBets), "reader", 700 + index)));
      chooseOpponent("reader");
      expect(panel("play").textContent).toContain("Still learning you: 0 of 10 hands.");
    });
  });

  it("does not call the Adaptive bot a custom opponent", () => {
    preload(hands(3, foldsToRealBets));
    openTab("Stats");
    act(() => button("Play against the Adaptive bot", panel("stats")).click());
    expect(panel("play").textContent).toContain("Still learning you");
    expect(panel("play").textContent).not.toContain("Custom opponent");
  });

  it("shows which bluff rate the Adaptive bot used in a comparison", () => {
    vi.stubGlobal("Worker", MockWorker);
    preload(hands(12, foldsToRealBets));
    openTab("Bots");
    const botA = [...panel("bots").querySelectorAll("label.field")].find((label) => label.querySelector("span")?.textContent === "Bot A")!
      .querySelector<HTMLSelectElement>("select")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(botA, "adaptive");
      botA.dispatchEvent(new Event("change", { bubbles: true }));
    });
    act(() => button("Start comparison").click());
    const request = MockWorker.latest.postMessage.mock.calls.find(([call]) => call.kind === "matchup")![0];
    const result = runMatchupLab({ ...request, deals: 20 });
    act(() => MockWorker.latest.onmessage?.({ data: { ok: true, result } } as MessageEvent));
    expect(panel("bots").querySelector('[aria-label="Bot comparison result"]')!.textContent)
      .toContain("The Adaptive bot bluffed 27% of the time in this comparison.");
  });

  it("is available in the other languages", () => {
    preload(hands(12, foldsToRealBets));
    act(() => container.querySelector<HTMLButtonElement>('.lang-switch [aria-label="Deutsch"]')!.click());
    expect([...opponentSelect("Gegner").options].map((option) => option.textContent)).toContain("Anpassend");
    openTab("Zahlen");
    expect(statsText()).toContain("Nutz mich aus");
    expect(statsText()).toContain("Du gibst bei 100% der Einsätze auf");
    expect(statsText()).toContain("Der anpassende Bot blufft jetzt in 27% der Fälle (normal: 12%).");
  });
});

describe("daily challenge", () => {
  const DAY = "2026-11-25";
  const BOT_NAMES: Record<string, string> = {
    random: "Random", conservative: "Careful", "check-call": "Caller", aggressive: "Aggressive", probability: "Calculator", champion: "Champion"
  };
  const LEVEL_NAMES: Record<string, string> = { beginner: "Beginner", easy: "Easy", medium: "Medium", hard: "Hard", expert: "Expert", champion: "Champion" };
  const today = dailyChallenge(DAY);
  const remount = () => {
    act(() => root.unmount());
    root = createRoot(container);
    act(() => root.render(<App />));
  };
  /** Sets the clock (only the date is faked) and reloads the page, as if it were opened at that moment. */
  const clockAt = (iso: string) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(iso));
    remount();
  };
  const daily = () => container.querySelector<HTMLElement>(".daily")!;
  const stored = () => JSON.parse(store.get("ai-poker-daily") ?? '{"results":[]}').results as { dateKey: string; seed: number; opponentId: string; netChips: number }[];
  const opponentValue = () => [...panel("play").querySelectorAll("label.field")]
    .find((label) => label.querySelector("span")?.textContent === "Opponent")!.querySelector<HTMLSelectElement>("select")!.value;
  beforeEach(() => clockAt(`${DAY}T12:00:00Z`));

  it("shows today's fixed hand, who it is against, and when the next one comes", () => {
    expect(daily().textContent).toContain(`Today (${DAY}): one fixed hand against ${BOT_NAMES[today.opponentId]} (${LEVEL_NAMES[today.level]}).`);
    expect(daily().textContent).toContain("Everyone gets the same cards, so scores compare.");
    expect(daily().textContent).toContain("A new hand every day at 00:00 UTC (");
    expect(daily().textContent).toContain("Your first try of the day counts");
    expect(button("Play today's hand", daily())).toBeTruthy();
  });

  it("deals the hand of the day against the opponent of the day", () => {
    act(() => button("Play today's hand", daily()).click());
    expect(daily().textContent).toContain("Today's hand is in progress.");
    expect(opponentValue()).toBe(today.opponentId);
    openTab("Tech");
    expect(container.querySelector<HTMLInputElement>("#seed-input")!.value).toBe(String(today.seed));
    expect(container.querySelector('[aria-label="Hand history"]')!.textContent).toContain(`"seed":${today.seed}`);
  });

  it("deals the same hand every time you start it, so everyone faces the same cards", () => {
    const cards = () => [...container.querySelectorAll(".seat-0 .card")].map((card) => card.textContent);
    act(() => button("Play today's hand", daily()).click());
    const first = cards();
    expect(first.length).toBe(2);
    act(() => button("New hand").click());
    act(() => button("Play today's hand", daily()).click());
    expect(cards()).toEqual(first);
  });

  it("records your score when you finish, and offers it to share", () => {
    act(() => button("Play today's hand", daily()).click());
    act(() => button("fold").click());
    expect(stored()).toEqual([{ dateKey: DAY, seed: today.seed, opponentId: today.opponentId, netChips: -1, playedAt: expect.any(Number) }]);
    expect(JSON.parse(store.get("ai-poker-daily")!).version).toBe(1);
    expect(daily().textContent).toContain("Your score today: -1 chips");
    expect(daily().querySelector(".share-text")!.textContent)
      .toBe(`AI Poker Daily ${DAY} · vs ${BOT_NAMES[today.opponentId]} · -1 chips · https://ai-poker-player.vercel.app`);
    expect(daily().textContent).toContain("Streak: 1 day in a row");
    expect(daily().textContent).toContain("1 day played · 0 won · -1 chips in total");
    expect(button("Copy result", daily())).toBeTruthy();
    expect(button("Play again (practice, does not count)", daily())).toBeTruthy();
  });

  it("also saves the daily hand with your other hands", () => {
    act(() => button("Play today's hand", daily()).click());
    act(() => button("fold").click());
    const hands = JSON.parse(store.get("ai-poker-hands")!).hands as { opponentId: string }[];
    expect(hands.map((hand) => hand.opponentId)).toEqual([today.opponentId]);
  });

  it("counts only your first try of the day: later tries are practice", () => {
    store.set("ai-poker-daily", JSON.stringify({ version: 1, results: [{ dateKey: DAY, seed: today.seed, opponentId: today.opponentId, netChips: 99, playedAt: 1 }] }));
    remount();
    expect(daily().textContent).toContain("Your score today: +99 chips");
    act(() => button("Play again (practice, does not count)", daily()).click());
    act(() => button("fold").click());
    expect(stored()).toHaveLength(1);
    expect(stored()[0]!.netChips).toBe(99);
    expect(daily().textContent).toContain("Your score today: +99 chips");
  });

  it("does not count a hand where you changed the opponent or turned the computer off", () => {
    act(() => button("Play today's hand", daily()).click());
    const other = today.level === "hard" ? "Easy" : "Hard";
    act(() => button(other, panel("play")).click());
    act(() => button("fold").click());
    expect(store.has("ai-poker-daily")).toBe(false);
    expect(daily().querySelector('[role="alert"]')!.textContent).toContain("This try does not count");

    act(() => button("Play today's hand", daily()).click());
    expect(daily().querySelector('[role="alert"]')).toBeNull();
    act(() => panel("play").querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
    act(() => button("fold").click());
    expect(store.has("ai-poker-daily")).toBe(false);
    expect(daily().querySelector('[role="alert"]')!.textContent).toContain("This try does not count");
  });

  it("does not count a restart of the hand as a daily try", () => {
    act(() => button("Play today's hand", daily()).click());
    act(() => button("Reset hand").click());
    act(() => button("fold").click());
    expect(store.has("ai-poker-daily")).toBe(false);
    expect(button("Play today's hand", daily())).toBeTruthy();
  });

  it("does not count a hand played with the opponent's cards revealed", () => {
    const showAll = () => [...panel("dev").querySelectorAll<HTMLInputElement>('input[type="checkbox"]')]
      .find((box) => box.closest("label")?.textContent?.includes("Show all cards"))!;
    // Turning on Show all cards during the hand voids it.
    act(() => button("Play today's hand", daily()).click());
    act(() => showAll().click());
    act(() => button("fold").click());
    expect(store.has("ai-poker-daily")).toBe(false);
    expect(daily().querySelector('[role="alert"]')!.textContent).toContain("cards were revealed");
    // It is already on when the next hand starts: voided from the first move.
    act(() => button("Play today's hand", daily()).click());
    act(() => button("fold").click());
    expect(store.has("ai-poker-daily")).toBe(false);
    act(() => showAll().click());
    // Opening the Replay tab during the hand shows every card, so it voids too.
    act(() => button("Play today's hand", daily()).click());
    openTab("Replay");
    openTab("Game");
    act(() => button("fold").click());
    expect(store.has("ai-poker-daily")).toBe(false);
    expect(daily().querySelector('[role="alert"]')).not.toBeNull();
    // A clean try after all of that still counts.
    act(() => button("Play today's hand", daily()).click());
    act(() => button("fold").click());
    expect(stored()).toHaveLength(1);
  });

  it("gives you back your own opponent, seats and computer setting after the daily hand", () => {
    const players = () => [...panel("play").querySelectorAll("label.field")]
      .find((label) => label.querySelector("span")?.textContent === "Players")!.querySelector<HTMLSelectElement>("select")!;
    const computerBox = () => panel("play").querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    const setPlayers = (count: string) => act(() => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(players(), count);
      players().dispatchEvent(new Event("change", { bubbles: true }));
    });
    const mine = today.level === "easy" ? "Hard" : "Easy";
    const mineId = today.level === "easy" ? "aggressive" : "conservative";
    act(() => button(mine, panel("play")).click());
    setPlayers("4");
    act(() => button("Play today's hand", daily()).click());
    expect(players().value).toBe("2");
    expect(opponentValue()).toBe(today.opponentId);
    act(() => button("fold").click());
    // Restarting the same hand keeps what the daily set; a new deal goes back to yours.
    act(() => button("Reset hand").click());
    expect(players().value).toBe("2");
    act(() => button("New hand").click());
    expect(players().value).toBe("4");
    expect(opponentValue()).toBe(mineId);
    expect(computerBox().checked).toBe(true);
    // Pass-and-play before the daily comes back as pass-and-play.
    act(() => computerBox().click());
    act(() => button("Play again (practice, does not count)", daily()).click());
    expect(computerBox().checked).toBe(true);
    act(() => button("fold").click());
    act(() => button("New hand").click());
    expect(computerBox().checked).toBe(false);
    expect(players().value).toBe("4");
  });

  it("keeps a change you made yourself after the daily hand", () => {
    const players = () => [...panel("play").querySelectorAll("label.field")]
      .find((label) => label.querySelector("span")?.textContent === "Players")!.querySelector<HTMLSelectElement>("select")!;
    act(() => button("Hard", panel("play")).click());
    act(() => button("Play today's hand", daily()).click());
    act(() => button("fold").click());
    act(() => button("Beginner", panel("play")).click());
    act(() => button("New hand").click());
    expect(opponentValue()).toBe("random");
    expect(players().value).toBe("2");
  });

  it("deals the new day's hand if you click on a card from before midnight", () => {
    vi.setSystemTime(new Date("2026-11-26T00:00:05Z"));
    // No focus event yet: the card still shows yesterday.
    expect(daily().textContent).toContain(`Today (${DAY})`);
    act(() => button("Play today's hand", daily()).click());
    const tomorrow = dailyChallenge("2026-11-26");
    expect(daily().textContent).toContain("Today (2026-11-26)");
    expect(opponentValue()).toBe(tomorrow.opponentId);
    openTab("Tech");
    expect(container.querySelector<HTMLInputElement>("#seed-input")!.value).toBe(String(tomorrow.seed));
    openTab("Game");
    act(() => button("fold").click());
    expect(stored()).toEqual([expect.objectContaining({ dateKey: "2026-11-26", seed: tomorrow.seed })]);
  });

  it("follows what another open tab saves or deletes", () => {
    act(() => button("Play today's hand", daily()).click());
    act(() => button("fold").click());
    expect(daily().textContent).toContain("Your score today");
    // Another tab clears the daily history: this one follows, and does not write the old results back.
    store.delete("ai-poker-daily");
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key: "ai-poker-daily" })); });
    expect(daily().textContent).not.toContain("Your score today");
    expect(button("Play today's hand", daily())).toBeTruthy();
    // Another tab clears the saved hands: Stats follows.
    expect(JSON.parse(store.get("ai-poker-hands")!).hands).toHaveLength(1);
    store.delete("ai-poker-hands");
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key: "ai-poker-hands" })); });
    openTab("Stats");
    expect(panel("stats").textContent).toContain("No finished hands yet");
    // Another tab saves a day: this one shows it.
    store.set("ai-poker-daily", JSON.stringify({ version: 1, results: [{ dateKey: DAY, seed: today.seed, opponentId: today.opponentId, netChips: 7, playedAt: 1 }] }));
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key: "ai-poker-daily" })); });
    openTab("Game");
    expect(daily().textContent).toContain("Your score today: +7 chips");
    // Changes to other keys are ignored.
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key: "something-else" })); });
    expect(daily().textContent).toContain("Your score today: +7 chips");
  });

  it("keeps your results for the next visit", () => {
    act(() => button("Play today's hand", daily()).click());
    act(() => button("fold").click());
    remount();
    expect(daily().textContent).toContain("Your score today: -1 chips");
  });

  it("starts a new challenge at 00:00 UTC, also in a page left open, and keeps yesterday in the history and the streak", () => {
    act(() => button("Play today's hand", daily()).click());
    act(() => button("fold").click());
    vi.setSystemTime(new Date("2026-11-26T00:00:05Z"));
    act(() => { window.dispatchEvent(new Event("focus")); });
    const tomorrow = dailyChallenge("2026-11-26");
    expect(daily().textContent).toContain(`Today (2026-11-26): one fixed hand against ${BOT_NAMES[tomorrow.opponentId]}`);
    expect(daily().textContent).not.toContain("Your score today");
    expect(button("Play today's hand", daily())).toBeTruthy();
    expect(daily().textContent).toContain("Streak: 1 day in a row");
    expect(daily().querySelector(".decision-list")!.textContent).toContain(`${DAY} · vs ${BOT_NAMES[today.opponentId]} · -1`);
    expect(tomorrow.seed).not.toBe(today.seed);
  });

  it("asks before deleting the daily history", () => {
    act(() => button("Play today's hand", daily()).click());
    act(() => button("fold").click());
    act(() => button("Clear daily history", daily()).click());
    expect(daily().querySelector('[role="alert"]')!.textContent).toContain("Delete all 1 daily result from this browser?");
    act(() => button("Cancel", daily()).click());
    expect(store.has("ai-poker-daily")).toBe(true);
    act(() => button("Clear daily history", daily()).click());
    act(() => button("Yes, delete", daily()).click());
    expect(store.has("ai-poker-daily")).toBe(false);
    expect(button("Play today's hand", daily())).toBeTruthy();
  });

  it("is available in the other languages", () => {
    act(() => container.querySelector<HTMLButtonElement>('.lang-switch [aria-label="Deutsch"]')!.click());
    expect(daily().textContent).toContain("Tagesaufgabe");
    expect(daily().textContent).toContain(`Heute (${DAY}): eine feste Hand gegen`);
    act(() => button("Heutige Hand spielen", daily()).click());
    act(() => button("fold").click());
    expect(daily().textContent).toContain("Dein Ergebnis heute: -1 Chips");
    expect(daily().querySelector(".share-text")!.textContent).toContain("AI Poker Tagesaufgabe");
  });
});

describe("share a hand", () => {
  const remount = () => {
    act(() => root.unmount());
    root = createRoot(container);
    act(() => root.render(<App />));
  };
  const goTo = (hash: string) => window.history.replaceState(null, "", `/${hash}`);
  const sharedBody = () => encodeHand(playHand(5, 2, checkOrCall));
  const linkBox = () => panel("replay").querySelector<HTMLInputElement>('input[readonly]')!;
  beforeEach(() => goTo(""));
  afterEach(() => goTo(""));

  it("shows a link to the hand you are replaying, with what the link holds and a way to copy it", async () => {
    act(() => button("fold").click());
    openTab("Replay");
    expect(panel("replay").textContent).toContain("Share this hand");
    expect(linkBox().value).toMatch(/^http:\/\/localhost(:\d+)?\/#hand=2\.[0-9a-z]+\.2\.f$/);
    expect(panel("replay").textContent).toContain("Nothing is sent to a server");

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await act(async () => { button("Copy link", panel("replay")).click(); });
    expect(writeText).toHaveBeenCalledWith(linkBox().value);
    expect(button("Copied", panel("replay"))).toBeTruthy();
  });

  it("links to a saved hand opened from Stats", () => {
    const events = playHand(5, 2, foldWhenPossible);
    store.set("ai-poker-hands", JSON.stringify({ version: 1, hands: [archiveHand(events, "check-call", 5)] }));
    remount();
    openTab("Stats");
    act(() => button("Watch", panel("stats")).click());
    expect(linkBox().value.endsWith(`#hand=${encodeHand(events)}`)).toBe(true);
  });

  it("opens a hand from a link, as a replay with anonymous seats, without touching your own game", () => {
    goTo(`#hand=${sharedBody()}`);
    remount();
    expect(panel("replay").hidden).toBe(false);
    expect(panel("replay").textContent).toContain("You are watching a shared hand.");
    expect(container.querySelector(".hud")!.textContent).toContain("REPLAY");
    expect(container.querySelector(".seat-0 strong")!.textContent).toContain("SEAT 0");
    expect(container.querySelector(".seat-1 strong")!.textContent).toContain("SEAT 1");
    expect(panel("replay").querySelectorAll(".decision-list li").length).toBeGreaterThan(3);
    // Both players' cards are shown in a replay.
    expect(container.querySelectorAll(".seat .card").length).toBe(4);
    // The hand opens at its end: 1 start, 8 moves, 4 street announcements and the result make 14 steps.
    expect(panel("replay").textContent).toContain("Step 14 of 14");
    expect(panel("replay").textContent).toContain("The pot was paid out");
  });

  it("goes back to your own game, which was waiting as you left it, and clears the link from the address", () => {
    goTo(`#hand=${sharedBody()}`);
    remount();
    act(() => button("Back to my game", panel("replay")).click());
    expect(panel("play").hidden).toBe(false);
    expect(window.location.hash).toBe("");
    expect(container.querySelector(".street")).toBeNull();
    expect(button("call 1")).toBeTruthy();
    expect(container.querySelector(".hud")!.textContent).toContain("LIVE");
    openTab("Replay");
    expect(panel("replay").textContent).not.toContain("You are watching a shared hand.");
    expect(panel("replay").textContent).toContain("The hand started");
  });

  it("says why a link was not used, and leaves your game alone", () => {
    goTo("#hand=2.zzz.9.k");
    remount();
    expect(panel("play").hidden).toBe(false);
    expect(panel("play").querySelector('[role="alert"]')!.textContent).toBe("This link does not hold a valid hand: the number of players is not valid.");
    expect(button("call 1")).toBeTruthy();
    act(() => button("Dismiss", panel("play")).click());
    expect(panel("play").querySelector('[role="alert"]')).toBeNull();
    expect(window.location.hash).toBe("");
  });

  it("refuses a link whose moves the rules do not allow", () => {
    goTo("#hand=2.g.2.k");
    remount();
    expect(panel("play").querySelector('[role="alert"]')!.textContent).toContain("not allowed by the rules");
    expect(panel("replay").textContent).not.toContain("You are watching a shared hand.");
  });

  it("opens a link that is pasted into the address bar while the page is open", () => {
    expect(panel("play").hidden).toBe(false);
    goTo(`#hand=${sharedBody()}`);
    act(() => { window.dispatchEvent(new HashChangeEvent("hashchange")); });
    expect(panel("replay").hidden).toBe(false);
    expect(panel("replay").textContent).toContain("You are watching a shared hand.");
    act(() => button("Back to my game", panel("replay")).click());
    // A bad link pasted while another tab is open shows its notice where it can be seen.
    openTab("Stats");
    goTo("#hand=2.zzz.9.k");
    act(() => { window.dispatchEvent(new HashChangeEvent("hashchange")); });
    expect(panel("play").hidden).toBe(false);
    expect(panel("stats").hidden).toBe(true);
    expect(panel("play").querySelector('[role="alert"]')!.textContent).toContain("number of players");
    // The same while watching a hand: the hand is closed and the notice shown.
    goTo(`#hand=${sharedBody()}`);
    act(() => { window.dispatchEvent(new HashChangeEvent("hashchange")); });
    expect(panel("replay").hidden).toBe(false);
    goTo("#hand=2.g.2.k");
    act(() => { window.dispatchEvent(new HashChangeEvent("hashchange")); });
    expect(panel("play").hidden).toBe(false);
    expect(panel("play").querySelector('[role="alert"]')!.textContent).toContain("not allowed by the rules");
    expect(panel("replay").textContent).not.toContain("You are watching a shared hand.");
    // Other addresses are ignored.
    goTo("#top");
    act(() => { window.dispatchEvent(new HashChangeEvent("hashchange")); });
    expect(panel("play").hidden).toBe(false);
  });

  it("explains a refused link in the chosen language, not half in English", () => {
    act(() => container.querySelector<HTMLButtonElement>('.lang-switch [aria-label="Deutsch"]')!.click());
    goTo("#hand=2.zzz.9.k");
    act(() => { window.dispatchEvent(new HashChangeEvent("hashchange")); });
    expect(panel("play").querySelector('[role="alert"]')!.textContent).toBe("Dieser Link enthält keine gültige Hand: die Spielerzahl ist nicht gültig.");
    act(() => container.querySelector<HTMLButtonElement>('.lang-switch [aria-label="Italiano"]')!.click());
    expect(panel("play").querySelector('[role="alert"]')!.textContent).toBe("Questo link non contiene una mano valida: il numero di giocatori non è valido.");
  });

  it("says so, and selects the link, when the browser does not allow copying", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) }, configurable: true });
    act(() => button("fold").click());
    openTab("Replay");
    await act(async () => { button("Copy link", panel("replay")).click(); });
    expect(panel("replay").querySelector('[role="status"]')!.textContent).toContain("did not allow copying here");
    expect(button("Copy link", panel("replay"))).toBeTruthy();
    expect(document.activeElement).toBe(linkBox());
  });

  it("tells the sharer that the link also fixes the cards still to come", () => {
    act(() => button("fold").click());
    openTab("Replay");
    expect(panel("replay").textContent).toContain("also holds the seed, which fixes the cards still to come");
  });

  it("is available in the other languages", () => {
    act(() => container.querySelector<HTMLButtonElement>('.lang-switch [aria-label="Deutsch"]')!.click());
    act(() => button("fold").click());
    openTab("Replay");
    expect(panel("replay").textContent).toContain("Diese Hand teilen");
    expect(panel("replay").textContent).toContain("Link kopieren");
    goTo(`#hand=${sharedBody()}`);
    act(() => { window.dispatchEvent(new HashChangeEvent("hashchange")); });
    expect(panel("replay").textContent).toContain("Du siehst eine geteilte Hand.");
    expect(panel("replay").textContent).toContain("Zurück zu meinem Spiel");
  });
});

describe("bot builder", () => {
  const remount = () => {
    act(() => root.unmount());
    root = createRoot(container);
    act(() => root.render(<App />));
  };
  const en = makeI18n("en");
  const builder = () => panel("bots").querySelector<HTMLElement>('section[aria-label="Build your own bot"]')!;
  const setInput = (element: HTMLInputElement | HTMLSelectElement, value: string, event = "input") => act(() => {
    const prototype = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(element, value);
    element.dispatchEvent(new Event(event, { bubbles: true }));
  });
  const slider = (label: string) => builder().querySelector<HTMLInputElement>(`input[type="range"][aria-label="${label}"]`)!;
  const nameBox = () => builder().querySelector<HTMLInputElement>('input[type="text"]')!;
  const saved = () => (JSON.parse(store.get("ai-poker-bots") ?? '{"bots":[]}').bots as { id: string; name: string; settings: Record<string, number> }[]);
  const opponentNames = () => [...panel("play").querySelectorAll("label.field")]
    .find((label) => label.querySelector("span")?.textContent === "Opponent")!.querySelectorAll("option");
  const build = (name = "Sly Fox") => {
    openTab("Bots");
    setInput(nameBox(), name);
    act(() => button("Save this bot", builder()).click());
  };

  it("has three sliders that describe themselves in words, and a preview of what they set", () => {
    openTab("Bots");
    expect(builder().textContent).toContain("Tightness: balanced (55)");
    expect(builder().textContent).toContain("Aggression: balanced (47)");
    expect(builder().textContent).toContain("Bluff rate: rarely (24)");
    expect(builder().textContent).toContain(en.builder.preview(en.describeGenome(settingsToGenome(DEFAULT_SETTINGS))));
    setInput(slider("Tightness"), "90");
    setInput(slider("Aggression"), "5");
    setInput(slider("Bluff rate"), "100");
    expect(builder().textContent).toContain("Tightness: very tight (90)");
    expect(builder().textContent).toContain("Aggression: very passive (5)");
    expect(builder().textContent).toContain("Bluff rate: very often (100)");
    expect(builder().textContent).toContain(en.builder.preview(en.describeGenome(settingsToGenome({ tightness: 90, aggression: 5, bluff: 100 }))));
  });

  it("saves a bot under the name you gave it, tidied, and offers it everywhere bots are chosen", () => {
    openTab("Bots");
    setInput(slider("Tightness"), "70");
    build("  Sly   Fox ");
    expect(saved()).toEqual([{ id: "custom-1", name: "Sly Fox", settings: { tightness: 70, aggression: 47, bluff: 24 } }]);
    expect(JSON.parse(store.get("ai-poker-bots")!).version).toBe(1);
    expect(builder().textContent).toContain("Sly Fox");
    expect([...opponentNames()].map((option) => option.textContent)).toContain("Sly Fox");
    const botA = [...panel("bots").querySelectorAll("label.field")].find((label) => label.querySelector("span")?.textContent === "Bot A")!;
    expect([...botA.querySelectorAll("option")].map((option) => option.textContent)).toContain("Sly Fox");
  });

  it("gives an empty name the default name", () => {
    build("   ");
    expect(saved()[0]!.name).toBe("My bot");
  });

  it("lets you play against it, named and described as yours", () => {
    build();
    act(() => button("Play against it", builder()).click());
    expect(panel("play").hidden).toBe(false);
    expect(container.querySelector(".seat-1 strong")!.textContent).toBe("S1 SLY FOX");
    expect(panel("play").textContent).toContain(`Your bot: ${en.describeGenome(settingsToGenome(DEFAULT_SETTINGS))}.`);
    const select = [...panel("play").querySelectorAll("label.field")].find((label) => label.querySelector("span")?.textContent === "Opponent")!.querySelector("select")!;
    expect(select.value).toBe("custom-1");
  });

  it("counts hands against it under its name in Stats, and keeps that name after you delete the bot", () => {
    build();
    act(() => button("Play against it", builder()).click());
    // Changing the opponent in the middle of a hand keeps that hand out of your saved hands; deal a new one.
    act(() => button("New hand").click());
    act(() => button("fold").click());
    openTab("Stats");
    expect(panel("stats").textContent).toContain("Sly Fox");
    openTab("Bots");
    act(() => button("Delete", builder()).click());
    act(() => button("Really delete?", builder()).click());
    openTab("Stats");
    // The hand remembers the name, so it is still "Sly Fox" and not a nameless "Custom bot".
    expect(panel("stats").textContent).toContain("Sly Fox");
    expect(panel("stats").textContent).not.toContain("Custom bot");
  });

  it("never gives a deleted bot's id to a new bot, so old hands keep their own bot's name", () => {
    build("Sly Fox");
    act(() => button("Play against it", builder()).click());
    act(() => button("New hand").click());
    act(() => button("fold").click());
    openTab("Bots");
    act(() => button("Delete", builder()).click());
    act(() => button("Really delete?", builder()).click());
    setInput(nameBox(), "Newcomer");
    act(() => button("Save this bot", builder()).click());
    expect(saved().map((bot) => [bot.id, bot.name])).toEqual([["custom-2", "Newcomer"]]);
    openTab("Stats");
    expect(panel("stats").textContent).toContain("Sly Fox");
    expect(panel("stats").textContent).not.toContain("Newcomer");
    const row = [...panel("stats").querySelectorAll("tbody tr")].find((entry) => entry.textContent!.includes("Sly Fox"))!;
    expect(row.textContent).toContain("Sly Fox10-1");
  });

  it("tests the bot you are building against every built-in bot, and the result goes away when you change a slider", () => {
    vi.stubGlobal("Worker", MockWorker);
    openTab("Bots");
    setInput(slider("Aggression"), "80");
    act(() => button("Test it against the built-in bots", builder()).click());
    const request = MockWorker.latest.postMessage.mock.calls.find(([call]) => call.kind === "gauntlet")![0];
    expect(request).toEqual({ kind: "gauntlet", bot: { id: "custom-draft", genome: settingsToGenome({ ...DEFAULT_SETTINGS, aggression: 80 }) }, deals: 300, seed: 4242 });
    expect(builder().textContent).toContain("Testing in the background");
    const result = runGauntletLab({ ...request, deals: 20 });
    act(() => MockWorker.latest.onmessage?.({ data: { ok: true, result } } as MessageEvent));
    const betterThan = result.rows.filter((row) => row.evaluation.confidence95AgentANetChipsPerDeal[0] > 0).length;
    expect(builder().textContent).toContain(`Your bot beats ${betterThan} of 7 built-in bots.`);
    const rows = [...builder().querySelectorAll("tbody tr")];
    expect(rows.map((row) => row.querySelector("td")!.textContent)).toEqual([
      "Caller (Medium)", "Random (Beginner)", "Careful (Easy)", "Aggressive (Hard)", "Calculator (Expert)", "Champion (Champion)", "Thinker (Master)"
    ]);
    expect(builder().textContent).toContain("Each built-in bot plays 20 deals against it, every deal twice with the seats swapped. Seed 4242");
    for (const row of rows) {
      expect(row.querySelectorAll("td")[1]!.textContent).toMatch(/^-?\d+\.\d{2} \(-?\d+\.\d{2} … -?\d+\.\d{2}\)$/);
      expect(["Better", "Worse", "No clear winner"]).toContain(row.querySelectorAll("td")[2]!.textContent);
    }
    setInput(slider("Bluff rate"), "10");
    expect(builder().querySelector("tbody")).toBeNull();
  });

  it("sends the genome you built to the worker when you compare it with another bot", () => {
    vi.stubGlobal("Worker", MockWorker);
    build();
    const botA = [...panel("bots").querySelectorAll("label.field")].find((label) => label.querySelector("span")?.textContent === "Bot A")!.querySelector("select")!;
    setInput(botA, "custom-1", "change");
    act(() => button("Start comparison").click());
    const request = MockWorker.latest.postMessage.mock.calls.find(([call]) => call.kind === "matchup")![0];
    expect(request.botA).toEqual({ id: "custom-1", genome: settingsToGenome(DEFAULT_SETTINGS) });
  });

  it("edits a saved bot in place, keeping its id", () => {
    build("First");
    act(() => button("Edit", builder()).click());
    expect(builder().textContent).toContain("Editing First.");
    expect(nameBox().value).toBe("First");
    setInput(nameBox(), "Second");
    setInput(slider("Bluff rate"), "90");
    act(() => button("Save changes", builder()).click());
    expect(saved()).toEqual([{ id: "custom-1", name: "Second", settings: { ...DEFAULT_SETTINGS, bluff: 90 } }]);
    expect(builder().textContent).toContain("Saved as Second. Changes you make now update this bot.");
    // It stays open for editing: saving again changes it, it does not make a copy.
    expect(builder().textContent).toContain("Editing Second.");
    act(() => button("Save changes", builder()).click());
    expect(saved()).toHaveLength(1);
    act(() => button("Stop editing", builder()).click());
    expect(builder().textContent).not.toContain("Editing");
    expect(button("Save this bot", builder())).toBeTruthy();
  });

  it("does not make a copy when you press Save twice by accident", () => {
    openTab("Bots");
    setInput(nameBox(), "Twice");
    act(() => button("Save this bot", builder()).click());
    expect(builder().textContent).toContain("Saved as Twice.");
    act(() => button("Save changes", builder()).click());
    act(() => button("Save changes", builder()).click());
    expect(saved().map((bot) => bot.name)).toEqual(["Twice"]);
  });

  it("keeps what you typed as a new bot if the bot you were editing was deleted in another tab", () => {
    build("Gone soon");
    act(() => button("Edit", builder()).click());
    setInput(nameBox(), "My edit");
    setInput(slider("Bluff rate"), "77");
    store.delete("ai-poker-bots");
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key: "ai-poker-bots" })); });
    expect(builder().textContent).not.toContain("Editing");
    act(() => button("Save this bot", builder()).click());
    // Nothing is lost: the edit becomes a new bot, and the old id is not reused.
    expect(saved()).toEqual([{ id: "custom-2", name: "My edit", settings: { ...DEFAULT_SETTINGS, bluff: 77 } }]);
  });

  it("keeps an id out of reach if a saved hand names it, even when the list of bots was lost", () => {
    // A hand saved against custom-5 (named Old Friend); the saved bots are gone, and so is their counter.
    const events = playHand(5, 2, foldWhenPossible);
    store.set("ai-poker-hands", JSON.stringify({ version: 1, hands: [archiveHand(events, "custom-5", 5, "Old Friend")] }));
    store.delete("ai-poker-bots");
    remount();
    openTab("Bots");
    act(() => button("Save this bot", builder()).click());
    expect(saved().map((bot) => bot.id)).toEqual(["custom-6"]);
    openTab("Stats");
    expect(panel("stats").textContent).toContain("Old Friend");
  });

  it("stops you saving a new bot when another tab has filled the list", () => {
    const bots = Array.from({ length: 10 }, (_, index) => ({ id: `custom-${index + 1}`, name: `Bot ${index + 1}`, settings: DEFAULT_SETTINGS }));
    store.set("ai-poker-bots", JSON.stringify({ version: 1, next: 11, bots }));
    remount();
    openTab("Bots");
    act(() => button("Edit", builder()).click());
    // Another tab deletes the bot and fills the list again before you save.
    const others = bots.slice(1).concat([{ id: "custom-11", name: "Bot 11", settings: DEFAULT_SETTINGS }]);
    store.set("ai-poker-bots", JSON.stringify({ version: 1, next: 12, bots: others }));
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key: "ai-poker-bots" })); });
    expect(button("Save this bot", builder()).disabled).toBe(true);
  });

  it("does not bring a deleted bot back when the browser could not store the deletion", () => {
    const bots = [{ id: "custom-1", name: "Deleted", settings: DEFAULT_SETTINGS }, { id: "custom-2", name: "Kept", settings: DEFAULT_SETTINGS }];
    store.set("ai-poker-bots", JSON.stringify({ version: 1, next: 3, bots }));
    remount();
    // Reading still works, but writing fails (the browser's storage is full).
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: () => { throw new Error("quota"); },
      removeItem: () => undefined
    });
    openTab("Bots");
    act(() => button("Delete", builder()).click());
    act(() => button("Really delete?", builder()).click());
    setInput(nameBox(), "Fresh");
    act(() => button("Save this bot", builder()).click());
    const names = [...builder().querySelectorAll("li strong")].map((entry) => entry.textContent);
    expect(names).toEqual(["Kept", "Fresh"]);
  });

  it("compares with a bot that exists when the bot you picked was deleted", () => {
    vi.stubGlobal("Worker", MockWorker);
    build("Doomed");
    const field = (label: string) => [...panel("bots").querySelectorAll("label.field")].find((entry) => entry.querySelector("span")?.textContent === label)!.querySelector("select")!;
    setInput(field("Bot A"), "custom-1", "change");
    expect(field("Bot A").value).toBe("custom-1");
    act(() => button("Delete", builder()).click());
    act(() => button("Really delete?", builder()).click());
    // The page shows the bot it will really use, and the request names it.
    expect(field("Bot A").value).toBe("probability");
    act(() => button("Start comparison").click());
    const request = MockWorker.latest.postMessage.mock.calls.find(([call]) => call.kind === "matchup")![0];
    expect(request.botA).toEqual({ id: "probability" });
    expect(request.botB).toEqual({ id: "check-call" });
  });

  it("plays a hand the way the bot was when it was dealt, even if you edit the bot in the middle of it", () => {
    // Tight and passive: with nothing to call it checks. Edited to loose, aggressive and bluffing: it would raise.
    openTab("Bots");
    setInput(slider("Tightness"), "100");
    setInput(slider("Aggression"), "0");
    setInput(slider("Bluff rate"), "0");
    build("Shifty");
    act(() => button("Play against it", builder()).click());
    // Seed 100: after you call, the loose bot raises and the tight one checks.
    openTab("Tech");
    setInput(container.querySelector<HTMLInputElement>("#seed-input")!, "100");
    openTab("Bots");
    act(() => button("Edit", builder()).click());
    setInput(slider("Tightness"), "0");
    setInput(slider("Aggression"), "100");
    setInput(slider("Bluff rate"), "100");
    act(() => button("Save changes", builder()).click());
    expect(saved()[0]!.settings).toEqual({ tightness: 0, aggression: 100, bluff: 100 });
    openTab("Game");
    act(() => button("call 1").click());
    const history = container.querySelector('[aria-label="Hand history"]')!.textContent!;
    expect(history).toContain('"actor":"bot","action":{"type":"check"}');
    expect(history).not.toContain('"actor":"bot","action":{"type":"raise"');
    // The next hand is dealt with the edited bot.
    act(() => button("New hand").click());
    expect(button("call 1")).toBeTruthy();
  });

  it("asks before deleting, and goes back to the Caller if you delete the bot you are playing against", () => {
    build();
    act(() => button("Play against it", builder()).click());
    openTab("Bots");
    act(() => button("Delete", builder()).click());
    expect(builder().textContent).toContain("Really delete?");
    act(() => button("Cancel", builder()).click());
    expect(saved()).toHaveLength(1);
    act(() => button("Delete", builder()).click());
    act(() => button("Really delete?", builder()).click());
    expect(saved()).toEqual([]);
    expect(builder().textContent).toContain("You have not saved a bot yet.");
    const select = [...panel("play").querySelectorAll("label.field")].find((label) => label.querySelector("span")?.textContent === "Opponent")!.querySelector("select")!;
    expect(select.value).toBe("check-call");
    // The next bot you save takes the freed id. It must not quietly become your opponent.
    act(() => button("Save this bot", builder()).click());
    expect(saved().map((bot) => bot.id)).toEqual(["custom-2"]);
    expect(select.value).toBe("check-call");
    act(() => button("New hand").click());
    expect(container.querySelector(".seat-1 strong")!.textContent).toBe("S1 CALLER");
  });

  it("holds ten bots and says so", () => {
    const bots = Array.from({ length: 10 }, (_, index) => ({ id: `custom-${index + 1}`, name: `Bot ${index + 1}`, settings: DEFAULT_SETTINGS }));
    store.set("ai-poker-bots", JSON.stringify({ version: 1, bots }));
    remount();
    openTab("Bots");
    expect(button("Save this bot", builder()).disabled).toBe(true);
    expect(builder().textContent).toContain("You can keep 10 bots. Delete one to save another.");
    act(() => button("Delete", builder()).click());
    act(() => button("Really delete?", builder()).click());
    expect(button("Save this bot", builder()).disabled).toBe(false);
    act(() => button("Save this bot", builder()).click());
    // The id of the deleted bot is not given out again.
    expect(saved().map((bot) => bot.id)).not.toContain("custom-1");
    expect(saved().map((bot) => bot.id)).toContain("custom-11");
    expect(saved()).toHaveLength(10);
  });

  it("keeps your bots for the next visit, and ignores stored data it cannot use", () => {
    build();
    remount();
    openTab("Bots");
    expect(builder().textContent).toContain("Sly Fox");
    store.set("ai-poker-bots", "{broken");
    remount();
    openTab("Bots");
    expect(builder().textContent).toContain("You have not saved a bot yet.");
  });

  it("follows bots saved or deleted in another open tab", () => {
    openTab("Bots");
    store.set("ai-poker-bots", JSON.stringify({ version: 1, bots: [{ id: "custom-1", name: "From a tab", settings: DEFAULT_SETTINGS }] }));
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key: "ai-poker-bots" })); });
    expect(builder().textContent).toContain("From a tab");
    expect([...opponentNames()].map((option) => option.textContent)).toContain("From a tab");
    store.delete("ai-poker-bots");
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key: "ai-poker-bots" })); });
    expect(builder().textContent).toContain("You have not saved a bot yet.");
  });

  it("shows a name as plain text, even if it looks like markup", () => {
    build("<b>bold</b> <img src=x>");
    expect(builder().querySelector("img")).toBeNull();
    // The name is exactly 24 characters, so it is kept whole, as text.
    expect(builder().querySelector("li strong")!.textContent).toBe("<b>bold</b> <img src=x>");
  });

  it("is available in the other languages", () => {
    act(() => container.querySelector<HTMLButtonElement>('.lang-switch [aria-label="Deutsch"]')!.click());
    openTab("Bots");
    const german = panel("bots").querySelector<HTMLElement>('section[aria-label="Bau deinen eigenen Bot"]')!;
    expect(german.textContent).toContain("Strenge: ausgewogen (55)");
    expect(german.textContent).toContain("Angriffslust: ausgewogen (47)");
    expect(german.textContent).toContain("Bluff-Rate: selten (24)");
    expect(german.textContent).toContain("Du hast noch keinen Bot gespeichert.");
    expect(german.textContent).toContain("Gegen die eingebauten Bots testen");
  });
});

describe("tutorial lessons", () => {
  const remount = () => {
    act(() => root.unmount());
    root = createRoot(container);
    act(() => root.render(<App />));
  };
  const box = () => container.querySelector<HTMLElement>("section.tutorial")!;
  const stored = () => JSON.parse(store.get("ai-poker-lessons") ?? '{"done":{}}').done as Record<string, number>;
  const field = (label: string) => [...panel("play").querySelectorAll("label.field")].find((entry) => entry.querySelector("span")?.textContent === label)!.querySelector("select")!;
  const seedBox = () => { openTab("Tech"); const value = container.querySelector<HTMLInputElement>("#seed-input")!.value; openTab("Game"); return value; };
  /** Answers the lesson box's request for your chance to win, as the odds worker would. */
  const answer = (equity: number, tie = 0) => {
    const worker = [...MockWorker.all].reverse().find((candidate) => candidate.postMessage.mock.calls.some(([call]) => call.kind === "helper"))!;
    const request = worker.postMessage.mock.calls.filter(([call]) => call.kind === "helper").at(-1)![0];
    act(() => worker.onmessage?.({ data: { id: request.id, kind: "helper", result: { current: "pair", byRiver: {}, win: equity, tie, iterations: 3000 } } } as MessageEvent));
    return request;
  };
  /** Calls or checks until the hand is over. */
  const finish = () => {
    for (let turn = 0; turn < 30; turn += 1) {
      const press = [...container.querySelectorAll<HTMLButtonElement>(".big-actions button")].find((entry) => /^(call|check)/.test(entry.textContent!) && !entry.disabled);
      if (!press) return;
      act(() => press.click());
    }
  };
  beforeEach(() => {
    MockWorker.all = [];
    vi.stubGlobal("Worker", MockWorker);
  });

  it("lists the four lessons, none done yet", () => {
    expect(box().textContent).toContain("Learn to play");
    expect(box().textContent).toContain("Four short guided hands, one idea each.");
    const rows = [...box().querySelectorAll(".lesson-list li")].map((row) => row.textContent);
    expect(rows).toEqual([
      "1. The four buttonsStart", "2. What beats whatStart", "3. Pot odds: when a call paysStart", "4. BluffingStart"
    ]);
  });

  it("deals the lesson's fixed hand against its own opponent, heads-up, and says what to look at", () => {
    act(() => button("Start", box()).click());
    expect(box().textContent).toContain("Lesson 1 of 4: The four buttons");
    expect(box().textContent).toContain("Play the hand to the end.");
    expect(seedBox()).toBe("7");
    expect(field("Opponent").value).toBe("check-call");
    expect(field("Players").value).toBe("2");
    expect(box().textContent).toContain("Pick any button.");
    expect(box().textContent).toMatch(/Your hand: (High card|Pair)\./);
    expect(box().textContent).toContain("There are no shared cards yet.");
  });

  it("explains the buttons you may press, and the pot odds of the decision in front of you", () => {
    act(() => button("Start", box()).click());
    expect(box().textContent).toContain("Fold: give up the hand and lose what you put in.");
    expect(box().textContent).toContain("Call: match the bet to stay in.");
    expect(box().textContent).toContain("Raise: bet more, so the others must pay more or give up.");
    expect(box().textContent).not.toContain("Check: pass without betting");
    expect(box().textContent).toContain("To call 1 into a pot of 3 you need to win 25% of the time.");
    expect(box().textContent).toContain("Counting …");
    answer(0.62);
    expect(box().textContent).toContain("Your chance to win is about 62% against one random hand.");
    expect(box().textContent).toContain("Your chance is higher: calling pays off in the long run.");
  });

  it("judges your move the moment you make it, from the numbers on the screen", () => {
    const rows = [...box().querySelectorAll(".lesson-list li")];
    act(() => button("Start", rows[2] as HTMLElement).click());
    expect(box().textContent).toContain("Call the blind to stay in, and see what the opponent does.");
    answer(0.5);
    act(() => button("call 1").click());
    expect(box().textContent).toContain("Your last move");
    expect(box().textContent).toContain("Good call. You win about 50% and the call needed 25%.");
    // The Aggressive bot raised: now you face a real bet.
    expect(box().textContent).toContain("To call 2 into a pot of 6 you need to win 25% of the time.");
    expect(box().textContent).not.toContain("Call the blind to stay in");
    answer(0.84);
    expect(box().textContent).toContain("Your chance to win is about 84% against one random hand.");
    expect(box().textContent).toContain("Your chance is higher: calling pays off in the long run.");
    // Folding that hand is the mistake the lesson is about.
    act(() => button("fold").click());
    expect(box().textContent).toContain("Mistake. You folded with about 84% to win, but the call only needed 25%.");
  });

  it("marks a lesson done when you play its hand to the end, and shows what to remember", () => {
    const rows = [...box().querySelectorAll(".lesson-list li")];
    act(() => button("Start", rows[1] as HTMLElement).click());
    finish();
    expect(box().textContent).toMatch(/You (won|lost) \d+ chips\./);
    expect(box().textContent).toContain("What to remember");
    expect(box().textContent).toContain("From weakest to strongest: high card, pair, two pair");
    expect(Object.keys(stored())).toEqual(["rankings"]);
    expect(JSON.parse(store.get("ai-poker-lessons")!).version).toBe(1);
    act(() => button("Leave the lesson", box()).click());
    expect(box().querySelectorAll(".lesson-list li")[1]!.textContent).toBe("2. What beats what ✓ DonePlay again");
  });

  it("lets a bluff win the pot: you raise with weak cards and the Careful bot folds", () => {
    const rows = [...box().querySelectorAll(".lesson-list li")];
    act(() => button("Start", rows[3] as HTMLElement).click());
    expect(box().textContent).toContain("Press Raise. With cards this weak it is a bluff.");
    act(() => [...container.querySelectorAll<HTMLButtonElement>(".big-actions button")].find((entry) => entry.textContent!.startsWith("raise"))!.click());
    expect(container.textContent).toContain("Hand complete");
    expect(box().textContent).toContain("You won 2 chips.");
    expect(box().textContent).toContain("A raise can win the pot without the better hand");
    expect(stored()).toHaveProperty("bluff");
  });

  it("ends the lesson if you import a hand, so a hand you did not play for it cannot count", () => {
    act(() => button("Start", [...box().querySelectorAll(".lesson-list li")][3] as HTMLElement).click());
    expect(box().textContent).toContain("Lesson 4 of 4");
    openTab("Tech");
    const textbox = panel("dev").querySelector<HTMLTextAreaElement>("textarea")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(textbox, serializeEvents([event("hand-started", { seed: 5, seatCount: 2 })]));
      textbox.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => button("Load", panel("dev")).click());
    openTab("Game");
    expect(box().textContent).not.toContain("Lesson 4 of 4");
    expect(box().querySelectorAll(".lesson-list li")).toHaveLength(4);
    act(() => button("fold").click());
    finish();
    expect(store.has("ai-poker-lessons")).toBe(false);
  });

  it("keeps a lesson a lesson when you reset the hand: still not saved, still borrowing your settings", () => {
    const setPlayers = (count: string) => act(() => {
      const select = field("Players");
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, count);
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    act(() => button("Hard", panel("play")).click());
    setPlayers("4");
    act(() => button("Start", [...box().querySelectorAll(".lesson-list li")][3] as HTMLElement).click());
    act(() => button("Reset hand").click());
    expect(box().textContent).toContain("Lesson 4 of 4");
    expect(seedBox()).toBe("72");
    expect(field("Opponent").value).toBe("conservative");
    expect(field("Players").value).toBe("2");
    act(() => [...container.querySelectorAll<HTMLButtonElement>(".big-actions button")].find((entry) => entry.textContent!.startsWith("raise"))!.click());
    expect(box().textContent).toContain("You won 2 chips.");
    expect(store.has("ai-poker-hands")).toBe(false);
    expect(stored()).toHaveProperty("bluff");
    act(() => button("Leave the lesson", box()).click());
    expect(field("Players").value).toBe("4");
    expect(field("Opponent").value).toBe("aggressive");
  });

  it("does not count a lesson you folded away, but still tells you what to remember", () => {
    act(() => button("Start", [...box().querySelectorAll(".lesson-list li")][1] as HTMLElement).click());
    act(() => button("fold").click());
    expect(box().textContent).toMatch(/You lost \d+ chips?\./);
    expect(box().textContent).toContain("What to remember");
    expect(store.has("ai-poker-lessons")).toBe(false);
    act(() => button("Leave the lesson", box()).click());
    expect(box().textContent).not.toContain("✓ Done");
  });

  it("says so when you move before your chance to win has been counted", () => {
    act(() => button("Start", [...box().querySelectorAll(".lesson-list li")][2] as HTMLElement).click());
    act(() => button("call 1").click());
    expect(box().textContent).toContain("Your last move");
    expect(box().textContent).toContain("This move was not judged: your chance to win was still being counted.");
  });

  it("does not trip over a chance that adds up to a hair over 100%", () => {
    act(() => button("Start", [...box().querySelectorAll(".lesson-list li")][2] as HTMLElement).click());
    // 0.6000000000000001 + 0.4000000000000001 is a little more than 1 in floating point.
    expect(0.6000000000000001 + 0.4000000000000001).toBeGreaterThan(1);
    answer(0.6000000000000001, 0.4000000000000001);
    expect(box().textContent).toContain("Your chance to win is about 100% against one random hand.");
    act(() => button("call 1").click());
    expect(box().textContent).toContain("Good call. You win about 100% and the call needed 25%.");
    expect(container.querySelector(".street, .seat-0")).not.toBeNull();
    expect(button("call 2")).toBeTruthy();
  });

  it("goes on to the next lesson, and has none after the last", () => {
    act(() => button("Start", box()).click());
    finish();
    act(() => button("Next lesson", box()).click());
    expect(box().textContent).toContain("Lesson 2 of 4: What beats what");
    expect(seedBox()).toBe("3");
    const rows = [...box().querySelectorAll(".lesson-list li")];
    expect(rows).toHaveLength(0);
    act(() => button("Leave the lesson", box()).click());
    act(() => button("Start", [...box().querySelectorAll(".lesson-list li")][3] as HTMLElement).click());
    act(() => [...container.querySelectorAll<HTMLButtonElement>(".big-actions button")].find((entry) => entry.textContent!.startsWith("raise"))!.click());
    expect([...box().querySelectorAll("button")].map((entry) => entry.textContent)).not.toContain("Next lesson");
  });

  it("congratulates you when all four are done", () => {
    store.set("ai-poker-lessons", JSON.stringify({ version: 1, done: { buttons: 1, rankings: 2, odds: 3, bluff: 4 } }));
    remount();
    expect(box().textContent).toContain("You finished all the lessons. Well done.");
    expect([...box().querySelectorAll(".lesson-list li")].every((row) => row.textContent!.includes("✓ Done"))).toBe(true);
  });

  it("does not save a lesson hand with your hands, or count it in the daily challenge, and the coach stays out of it", () => {
    act(() => panel("play").querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
    expect(panel("play").textContent).toContain("Coach mode");
    const coachBox = [...panel("play").querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].find((entry) => entry.closest("label")?.textContent?.includes("Coach mode"))!;
    act(() => coachBox.click());
    act(() => button("Start", box()).click());
    finish();
    expect(store.has("ai-poker-hands")).toBe(false);
    expect(store.has("ai-poker-daily")).toBe(false);
    expect(container.querySelector(".coach-panel")).toBeNull();
    openTab("Stats");
    expect(panel("stats").textContent).toContain("No finished hands yet");
  });

  it("does not count a lesson if you change the opponent partway", () => {
    act(() => button("Start", box()).click());
    act(() => button("Hard", panel("play")).click());
    finish();
    expect(store.has("ai-poker-lessons")).toBe(false);
  });

  it("gives you back your own opponent and seats when you leave", () => {
    const setPlayers = (count: string) => act(() => {
      const select = field("Players");
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, count);
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    act(() => button("Hard", panel("play")).click());
    setPlayers("4");
    act(() => button("Start", box()).click());
    expect(field("Players").value).toBe("2");
    expect(field("Opponent").value).toBe("check-call");
    act(() => button("Leave the lesson", box()).click());
    expect(field("Players").value).toBe("4");
    expect(field("Opponent").value).toBe("aggressive");
    expect(box().querySelectorAll(".lesson-list li")).toHaveLength(4);
  });

  it("can play a lesson again", () => {
    act(() => button("Start", box()).click());
    finish();
    act(() => button("Play again", box()).click());
    expect(box().textContent).toContain("Lesson 1 of 4");
    expect(box().textContent).not.toContain("What to remember");
    expect(seedBox()).toBe("7");
  });

  it("keeps your progress for the next visit, and follows another open tab", () => {
    act(() => button("Start", box()).click());
    finish();
    remount();
    expect(box().querySelectorAll(".lesson-list li")[0]!.textContent).toContain("✓ Done");
    store.set("ai-poker-lessons", JSON.stringify({ version: 1, done: { buttons: 1, bluff: 9 } }));
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key: "ai-poker-lessons" })); });
    expect(box().querySelectorAll(".lesson-list li")[3]!.textContent).toContain("✓ Done");
    store.delete("ai-poker-lessons");
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key: "ai-poker-lessons" })); });
    expect(box().textContent).not.toContain("✓ Done");
  });

  it("is available in the other languages", () => {
    act(() => container.querySelector<HTMLButtonElement>('.lang-switch [aria-label="Deutsch"]')!.click());
    expect(box().textContent).toContain("Spielen lernen");
    const rows = [...box().querySelectorAll(".lesson-list li")];
    expect(rows[2]!.textContent).toBe("3. Pot-Odds: wann sich ein Call lohntStart");
    act(() => button("Start", rows[3] as HTMLElement).click());
    expect(box().textContent).toContain("Lektion 4 von 4: Bluffen");
    expect(box().textContent).toContain("Drück Raise. Mit so schwachen Karten ist das ein Bluff.");
    act(() => [...container.querySelectorAll<HTMLButtonElement>(".big-actions button")].find((entry) => entry.textContent!.startsWith("raise"))!.click());
    expect(box().textContent).toContain("Du hast 2 Chips gewonnen.");
    expect(box().textContent).toContain("Das solltest du dir merken");
  });
});

describe("bot arena", () => {
  const BUILT_IN = ["Caller", "Random", "Careful", "Aggressive", "Calculator", "Champion", "Thinker"];
  const remount = () => {
    act(() => root.unmount());
    root = createRoot(container);
    act(() => root.render(<App />));
  };
  const arena = () => panel("bots").querySelector<HTMLElement>("section.arena")!;
  const tick = (label: string) => [...arena().querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].find((box) => box.closest("label")!.textContent === label)!;
  const ticked = () => [...arena().querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].filter((box) => box.checked).map((box) => box.closest("label")!.textContent);
  const numberBox = (label: string) => [...arena().querySelectorAll("label.field")].find((entry) => entry.querySelector("span")?.textContent === label)!.querySelector<HTMLInputElement>("input")!;
  const setInput = (element: HTMLInputElement, value: string) => act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const start = () => button("Start the arena", arena());
  const lastRequest = () => MockWorker.latest.postMessage.mock.calls.filter(([call]) => call.kind === "arena").at(-1)![0];
  const customBots = (count: number) => Array.from({ length: count }, (_, index) => ({ id: `custom-${index + 1}`, name: `Mine ${index + 1}`, settings: DEFAULT_SETTINGS }));
  beforeEach(() => {
    vi.stubGlobal("Worker", MockWorker);
    openTab("Bots");
  });

  it("starts with the seven built-in bots chosen, and says where CFR can be found", () => {
    expect(ticked()).toEqual(BUILT_IN);
    expect(tick("Adaptive").checked).toBe(false);
    expect(numberBox("Rounds").value).toBe("200");
    expect(numberBox("Seed").value).toBe("42");
    expect(arena().textContent).toContain("Pick bots and let every one play every other, on the same deals.");
    expect(arena().textContent).toContain("CFR is not in this arena: it plays Kuhn poker, a three-card game");
    expect(arena().textContent).toContain("The Learn tab shows CFR against other Kuhn players.");
    expect(start().disabled).toBe(false);
  });

  it("sends the chosen bots, the rounds and the seed to a worker, and ranks them when it answers", () => {
    act(() => start().click());
    const request = lastRequest();
    expect(request).toEqual({
      kind: "arena", deals: 200, seed: 42,
      bots: [{ id: "check-call" }, { id: "random" }, { id: "conservative" }, { id: "aggressive" }, { id: "probability" }, { id: "champion" }, { id: "search" }]
    });
    expect(arena().textContent).toContain("Running in the background");
    const result = runArenaLab({ ...request, deals: 20 });
    act(() => MockWorker.latest.onmessage?.({ data: { ok: true, result } } as MessageEvent));
    const rows = [...arena().querySelectorAll("tbody tr")];
    expect(rows).toHaveLength(7);
    expect(rows.map((row) => row.querySelectorAll("td")[0]!.textContent)).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
    const labels = { "check-call": "Caller", random: "Random", conservative: "Careful", aggressive: "Aggressive", probability: "Calculator", champion: "Champion", search: "Thinker" } as Record<string, string>;
    expect(rows.map((row) => row.querySelectorAll("td")[1]!.textContent)).toEqual(result.standings.map((standing) => labels[standing.botId]));
    expect(rows.at(-1)!.textContent).toContain("Random");
    expect(rows.at(-1)!.querySelectorAll("td")[3]!.textContent).toBe("0 / 6 / 0");
    for (const row of rows) expect(row.querySelectorAll("td")[2]!.textContent).toMatch(/^-?\d+\.\d{2}$/);
    const lines = [...arena().querySelectorAll("details li")].map((line) => line.textContent!);
    expect(lines).toHaveLength(21);
    expect(lines.every((line) => /^\S.* vs .*: -?\d+\.\d{2} \(-?\d+\.\d{2} … -?\d+\.\d{2}\), (.* is better\.|No clear winner\. Try more rounds\.)$/.test(line))).toBe(true);
    expect(arena().textContent).toContain("Every pair plays 20 deals, each twice with the seats swapped (40 hands). Seed 42");
  });

  it("needs at least two bots, and says so", () => {
    for (const label of BUILT_IN.slice(1)) act(() => tick(label).click());
    expect(ticked()).toEqual(["Caller"]);
    expect(arena().textContent).toContain("Pick at least two bots.");
    expect(start().disabled).toBe(true);
    act(() => tick("Random").click());
    expect(arena().textContent).not.toContain("Pick at least two bots.");
    expect(start().disabled).toBe(false);
  });

  it("stops at twelve bots", () => {
    store.set("ai-poker-bots", JSON.stringify({ version: 1, next: 11, bots: customBots(10) }));
    remount();
    openTab("Bots");
    for (const label of ["Adaptive", ...customBots(10).map((entry) => entry.name)]) act(() => tick(label).click());
    expect(ticked()).toHaveLength(18);
    expect(arena().textContent).toContain("Pick at most 12 bots.");
    expect(start().disabled).toBe(true);
    for (const label of ["Mine 10", "Mine 9", "Mine 8", "Mine 7", "Mine 6", "Mine 5"]) act(() => tick(label).click());
    expect(ticked()).toHaveLength(12);
    expect(arena().textContent).not.toContain("Pick at most");
  });

  it("refuses a very long run, and allows twelve bots at the usual number of rounds", () => {
    store.set("ai-poker-bots", JSON.stringify({ version: 1, next: 11, bots: customBots(10) }));
    remount();
    openTab("Bots");
    for (const label of ["Adaptive", "Mine 1", "Mine 2", "Mine 3", "Mine 4"]) act(() => tick(label).click());
    expect(ticked()).toHaveLength(12);
    // 66 pairs x 200 deals = 13,200 games: well within the limit of 30,000.
    expect(arena().textContent).not.toContain("That is a lot of games");
    expect(start().disabled).toBe(false);
    // 66 pairs x 500 deals = 33,000 games: over it.
    setInput(numberBox("Rounds"), "500");
    expect(arena().textContent).toContain("That is a lot of games: pick fewer bots or fewer rounds.");
    expect(start().disabled).toBe(true);
    setInput(numberBox("Rounds"), "400");
    expect(arena().textContent).not.toContain("That is a lot of games");
    expect(start().disabled).toBe(false);
  });

  it("lets bots you built play, with the genome that defines them, and skips one that was deleted", () => {
    store.set("ai-poker-bots", JSON.stringify({ version: 1, next: 3, bots: customBots(2) }));
    remount();
    openTab("Bots");
    act(() => tick("Mine 1").click());
    act(() => tick("Mine 2").click());
    act(() => start().click());
    expect(lastRequest().bots.slice(-2)).toEqual([
      { id: "custom-1", genome: settingsToGenome(DEFAULT_SETTINGS) }, { id: "custom-2", genome: settingsToGenome(DEFAULT_SETTINGS) }
    ]);
    act(() => button("Cancel", arena()).click());
    // Delete Mine 2 in the builder above: it no longer plays, though it is still ticked in the arena's own state.
    const builder = panel("bots").querySelector<HTMLElement>('section[aria-label="Build your own bot"]')!;
    const row = [...builder.querySelectorAll("li")].find((entry) => entry.textContent!.includes("Mine 2"))!;
    act(() => button("Delete", row).click());
    act(() => button("Really delete?", row).click());
    act(() => start().click());
    expect(lastRequest().bots.map((bot: { id: string }) => bot.id)).toEqual(["check-call", "random", "conservative", "aggressive", "probability", "champion", "search", "custom-1"]);
  });

  it("takes the old result away when you change who plays", () => {
    act(() => start().click());
    const result = runArenaLab({ ...lastRequest(), deals: 20 });
    act(() => MockWorker.latest.onmessage?.({ data: { ok: true, result } } as MessageEvent));
    expect(arena().querySelector("tbody")).not.toBeNull();
    act(() => tick("Random").click());
    expect(arena().querySelector("tbody")).toBeNull();
  });

  it("shows a worker error as an alert", () => {
    act(() => start().click());
    act(() => MockWorker.latest.onmessage?.({ data: { ok: false, error: "The arena would play 99 games" } } as MessageEvent));
    expect(arena().querySelector('[role="alert"]')!.textContent).toBe("The arena would play 99 games");
  });

  it("is available in the other languages", () => {
    act(() => container.querySelector<HTMLButtonElement>('.lang-switch [aria-label="Deutsch"]')!.click());
    const german = panel("bots").querySelector<HTMLElement>("section.arena")!;
    expect(german.textContent).toContain("Bot-Arena");
    expect(german.textContent).toContain("Wähle Bots und lass jeden gegen jeden spielen");
    expect(button("Arena starten", german)).toBeTruthy();
    expect(german.textContent).toContain("Der Tab «Lernen» zeigt CFR gegen andere Kuhn-Spieler.");
  });
});

describe("strategy chart", () => {
  const chart = () => panel("bots").querySelector<HTMLElement>('section[aria-label="Strategy chart"]')!;
  const chartRequest = () => MockWorker.latest.postMessage.mock.calls.filter(([call]) => call.kind === "chart").at(-1)![0];

  it("draws the Thinker's chart in a worker, with a cell for every starting hand and its numbers", () => {
    vi.stubGlobal("Worker", MockWorker);
    openTab("Bots");
    act(() => button("Draw the chart", chart()).click());
    const request = chartRequest();
    expect(request).toEqual({ kind: "chart", bot: { id: "search" }, spot: "open", samples: 10, seed: 7 });
    expect(chart().textContent).toContain("Running in the background");
    const result = runChartLab({ ...request, samples: 2 });
    act(() => MockWorker.latest.onmessage?.({ data: { ok: true, result } } as MessageEvent));
    expect(chart().querySelectorAll(".hand-chart td")).toHaveLength(169);
    expect(chart().querySelector('.hand-chart td[aria-label="AA: raise 100%"]')).not.toBeNull();
    expect(chart().textContent).toContain("Thinker: First to act (small blind)");
    expect(chart().textContent).toMatch(/Over all starting hands it raises \d+%, calls or checks \d+% and folds \d+%\./);
    expect(chart().textContent).toContain("Each hand was played 2 times with different random draws");
  });

  it("sends the bot and situation you pick, including the Reader with its settings", () => {
    vi.stubGlobal("Worker", MockWorker);
    openTab("Bots");
    const select = (label: string, value: string) => act(() => {
      const field = [...chart().querySelectorAll("label.field")].find((entry) => entry.querySelector("span")?.textContent === label)!;
      const element = field.querySelector<HTMLSelectElement>("select")!;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(element, value);
      element.dispatchEvent(new Event("change", { bubbles: true }));
    });
    select("Bot", "champion");
    select("Situation", "facing-raise");
    act(() => button("Draw the chart", chart()).click());
    expect(chartRequest()).toMatchObject({ bot: { id: "champion" }, spot: "facing-raise" });
    select("Bot", "reader");
    act(() => button("Draw the chart", chart()).click());
    expect(chartRequest().bot).toEqual({ id: "reader", search: { iterations: 200, raiseEdge: 1.1, callMargin: 0.05, bluffFrequency: 0 } });
  });
});

describe("exploitability meter", () => {
  const meter = () => panel("bots").querySelector<HTMLElement>('section[aria-label="Exploitability meter"]')!;

  it("measures the chosen bot in a worker and says how much it can be beaten by, and how that was measured", () => {
    vi.stubGlobal("Worker", MockWorker);
    openTab("Bots");
    expect(meter().textContent).toContain("Kuhn poker is small enough for an exact number");
    act(() => button("Measure", meter()).click());
    const request = MockWorker.latest.postMessage.mock.calls.filter(([call]) => call.kind === "exploit").at(-1)![0];
    expect(request).toEqual({ kind: "exploit", bot: { id: "champion" }, deals: 300, seed: 42 });
    const result = runExploitLab({ ...request, bot: { id: "random" }, deals: 20 });
    act(() => MockWorker.latest.onmessage?.({ data: { ok: true, result } } as MessageEvent));
    expect(meter().textContent).toMatch(/Random can be beaten by at least \d+\.\d{2} chips per deal\./);
    expect(meter().textContent).toMatch(/Best exploiter: .+, -?\d+\.\d{2} chips per deal on fresh deals/);
    expect(meter().querySelectorAll("details tbody tr")).toHaveLength(10);
    expect(meter().textContent).toContain("It is a lower bound and an estimate, not an exact best response.");
  });

  it("says plainly when no exploiter on the panel won, without calling the bot unbeatable", () => {
    vi.stubGlobal("Worker", MockWorker);
    openTab("Bots");
    act(() => button("Measure", meter()).click());
    const request = MockWorker.latest.postMessage.mock.calls.filter(([call]) => call.kind === "exploit").at(-1)![0];
    const result = { kind: "exploit", request, report: { search: [], confirmed: null, score: 0, deals: 300, seed: 42, confirmSeed: 7 } };
    act(() => MockWorker.latest.onmessage?.({ data: { ok: true, result } } as MessageEvent));
    expect(meter().textContent).toContain("No player on the panel beat Champion on these deals. That does not make it unbeatable");
  });
});

describe("self-critique", () => {
  const section = () => panel("bots").querySelector<HTMLElement>('section[aria-label="Self-critique"]')!;

  it("reviews a bot's own play in a worker, lists its costliest mistakes, and offers them as training data", () => {
    vi.stubGlobal("Worker", MockWorker);
    openTab("Bots");
    act(() => button("Review its play", section()).click());
    const request = MockWorker.latest.postMessage.mock.calls.filter(([call]) => call.kind === "critique").at(-1)![0];
    expect(request).toEqual({ kind: "critique", bot: { id: "champion" }, opponent: { id: "search" }, deals: 100, seed: 42 });
    const result = runCritiqueLab({ ...request, bot: { id: "random" }, deals: 20 });
    act(() => MockWorker.latest.onmessage?.({ data: { ok: true, result } } as MessageEvent));
    const text = section().textContent!;
    expect(text).toMatch(/Random made \d+ mistakes in \d+ decisions \(\d+(\.\d)?%\), costing about \d+(\.\d)? chips per 100 decisions\./);
    expect(text).toContain("Folded when checking was free:");
    expect(section().querySelectorAll("ol.bot-list li").length).toBe(Math.min(5, result.report.records.length));
    expect(button(`Download the ${result.report.records.length} mistakes as training data (JSON Lines)`, section())).toBeTruthy();
    expect(text).toContain("40 hands: every deal twice, with the seats swapped. Seed 42.");
  });

  it("says why finding no mistake does not mean the bot is perfect", () => {
    vi.stubGlobal("Worker", MockWorker);
    openTab("Bots");
    act(() => button("Review its play", section()).click());
    const request = MockWorker.latest.postMessage.mock.calls.filter(([call]) => call.kind === "critique").at(-1)![0];
    const result = runCritiqueLab({ ...request, bot: { id: "search" }, opponent: { id: "champion" }, deals: 10 });
    act(() => MockWorker.latest.onmessage?.({ data: { ok: true, result } } as MessageEvent));
    expect(section().textContent).toContain("The coach found no mistake. That does not make the bot perfect");
  });
});

describe("languages", () => {
  const langButton = (name: string) => container.querySelector<HTMLButtonElement>(`.lang-switch [aria-label="${name}"]`)!;

  it("switches every part of the page between English, German, French and Italian", () => {
    expect(document.documentElement.lang).toBe("en");
    act(() => langButton("Deutsch").click());
    expect([...container.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent))
      .toEqual(["Spiel", "Bots", "Lernen", "Zucht", "Replay", "Zahlen", "Technik"]);
    expect(container.querySelector(".board-empty")!.textContent).toBe("Noch keine gemeinsamen Karten");
    expect(button("Neue Hand", panel("play"))).toBeTruthy();
    expect(document.documentElement.lang).toBe("de");
    expect(langButton("Deutsch").getAttribute("aria-pressed")).toBe("true");

    act(() => langButton("Français").click());
    expect(container.querySelector(".hud")!.textContent).toBe("LIVE");
    expect(container.querySelector(".seat-0 strong")!.textContent).toBe("S0 TOI (D)");

    act(() => langButton("Italiano").click());
    expect(container.querySelector(".pot-label")!.textContent).toBe("Piatto");
    expect(panel("play").textContent).toContain("Come si gioca");
  });

  it("remembers the chosen language for the next visit", () => {
    act(() => langButton("Italiano").click());
    act(() => root.unmount());
    root = createRoot(container);
    act(() => root.render(<App />));
    expect(container.querySelector('[role="tab"]')!.textContent).toBe("Gioco");
  });

  it("picks the first supported browser language, English otherwise", () => {
    expect(detectLang(["fr-CH", "de"])).toBe("fr");
    expect(detectLang(["es-ES", "it-IT"])).toBe("it");
    expect(detectLang(["ja"])).toBe("en");
  });
});
