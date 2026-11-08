// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deserializeEvents, event, serializeEvents } from "@ai-poker/poker-engine";
import { App } from "./App.js";
import { randomSeed } from "./randomSeed.js";
import { replayEvents } from "./replay.js";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

// The app picks a random seed on load and for each new hand; tests pin it so hands are known.
vi.mock("./randomSeed.js", () => ({ randomSeed: vi.fn() }));

let container: HTMLDivElement;
let root: Root;

function button(name: string): HTMLButtonElement {
  const found = [...container.querySelectorAll("button")].find((item) => item.textContent === name);
  if (!found) throw new Error(`Missing button: ${name}`);
  return found;
}

function editReplay(value: string) {
  const textarea = container.querySelector("textarea")!;
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
  act(() => {
    setter.call(textarea, value);
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  });
  return textarea;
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
});

describe("replay import", () => {
  it("shows hand complete instead of a current player for an imported settled hand", () => {
    const stream = serializeEvents([
      event("hand-started", { seed: 42, seatCount: 2 }),
      event("action", { playerId: "button", action: { type: "fold" } })
    ]);
    editReplay(stream);
    act(() => button("Import events").click());
    expect(container.querySelector('[aria-label="Settlement"]')).not.toBeNull();
    expect(container.textContent).toContain("Hand complete");
    expect(container.textContent).not.toContain("Current player:");
    expect(container.querySelector(".controls .action-row")?.querySelectorAll("button")).toHaveLength(0);
  });

  it("preserves invalid input and announces an error until the input is edited", () => {
    const invalid = '{"eventSchemaVersion":1,';
    const textarea = editReplay(invalid);
    act(() => button("Import events").click());

    expect(textarea.value).toBe(invalid);
    expect(textarea.getAttribute("aria-invalid")).toBe("true");
    const alert = container.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain("Invalid replay:");
    expect(textarea.getAttribute("aria-describedby")).toBe(alert?.id);
    expect(container.querySelectorAll(".seat")).toHaveLength(2);

    editReplay("{}");
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(textarea.getAttribute("aria-invalid")).toBe("false");

    editReplay(serializeEvents([event("hand-started", { seed: 5, seatCount: 2 })]));
    act(() => button("Import events").click());
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.querySelector('#seed-input')?.getAttribute("value")).toBe("5");
  });

  it("updates the seed and seat controls so reset reproduces the imported hand", () => {
    const stream = serializeEvents([event("hand-started", { seed: 123, seatCount: 4 })]);
    editReplay(stream);
    act(() => button("Import events").click());

    expect(container.querySelector('#seed-input')?.getAttribute("value")).toBe("123");
    expect(container.querySelector("select")?.value).toBe("4");
    expect(container.querySelectorAll(".seat")).toHaveLength(4);
    expect(container.textContent).toContain("Replay mode is paused");

    act(() => button("Reset hand").click());
    expect(container.querySelectorAll(".seat")).toHaveLength(4);
    expect(container.querySelector('[aria-label="Hand history"]')?.textContent)
      .toContain('"seed":123,"seatCount":4');
  });

  it("keeps an imported hand paused when the bot setting changes", () => {
    const stream = serializeEvents([event("hand-started", { seed: 123, seatCount: 4 })]);
    editReplay(stream);
    act(() => button("Import events").click());
    const history = container.querySelector('[aria-label="Hand history"]')!;
    const initialHistory = history.textContent;
    const botToggle = container.querySelector<HTMLInputElement>('input[type="checkbox"]')!;

    act(() => botToggle.click());
    expect(botToggle.checked).toBe(false);
    expect(button("Resume live play")).toBeTruthy();
    expect(history.textContent).toBe(initialHistory);

    act(() => botToggle.click());
    expect(botToggle.checked).toBe(true);
    expect(button("Resume live play")).toBeTruthy();
    expect(history.textContent).toBe(initialHistory);
    expect(container.textContent).toContain("Current player: seat-3");

    act(() => button("Resume live play").click());
    expect(container.querySelector(".hint")?.textContent).not.toContain("Replay mode is paused");
    expect(history.textContent).not.toBe(initialHistory);
    expect(container.textContent).toContain("Current player: button");
  });

  it.each([
    [1, [3, 0, 2]],
    [2, [2, 0, 3]]
  ] as const)("resumes a version %i replay with its own odd-chip rule and schema", (version, payouts) => {
    const actions = [
      ["button", { type: "call", amount: 2 }],
      ["seat-1", { type: "fold" }],
      ["seat-2", { type: "check" }],
      ["seat-2", { type: "check" }],
      ["button", { type: "check" }],
      ["seat-2", { type: "check" }],
      ["button", { type: "check" }],
      ["seat-2", { type: "check" }]
    ] as const;
    const entries = [
      event("hand-started", { seed: 22, seatCount: 3 }, version),
      ...actions.map(([playerId, action]) => event("action", { playerId, action }, version))
    ];
    editReplay(serializeEvents(entries));
    act(() => button("Import events").click());
    act(() => button("Resume live play").click());
    act(() => button("check").click());
    act(() => button("Export events").click());
    const stream = deserializeEvents(container.querySelector("textarea")!.value);
    expect(stream.eventSchemaVersion).toBe(version);
    expect(stream.events.every((entry) => entry.eventSchemaVersion === version)).toBe(true);
    expect(stream.events.at(-1)?.payload).toMatchObject({ winners: [0, 2], payouts });
    expect(replayEvents(stream.events).settlement?.payouts).toEqual(payouts);
  });
});

describe("live hand progression", () => {
  it("shows the current player during play and hand complete after a fold", () => {
    expect(container.textContent).toContain("Current player: button");
    act(() => button("fold").click());
    expect(container.querySelector('[aria-label="Settlement"]')).not.toBeNull();
    expect(container.textContent).toContain("Hand complete");
    expect(container.textContent).not.toContain("Current player:");
    expect(container.querySelector(".controls .action-row")?.querySelectorAll("button")).toHaveLength(0);
    act(() => button("Reset hand").click());
    expect(container.textContent).toContain("Current player: button");
    expect(container.textContent).not.toContain("Hand complete");
  });

  it("keeps the existing hand when the replay seed is not a safe integer", () => {
    const seedInput = container.querySelector<HTMLInputElement>('#seed-input')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    const setSeed = (value: string) => act(() => {
      setter.call(seedInput, value);
      seedInput.dispatchEvent(new Event("input", { bubbles: true }));
    });

    setSeed("1.5");
    expect(seedInput.getAttribute("aria-invalid")).toBe("true");
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("whole number");
    expect(container.querySelector('[aria-label="Hand history"]')?.textContent).toContain('"seed":42');
    act(() => button("Export events").click());
    expect(replayEvents(deserializeEvents(container.querySelector("textarea")!.value).events).game.street)
      .toBe("preflop");

    setSeed("9007199254740992");
    expect(seedInput.getAttribute("aria-invalid")).toBe("true");
    expect(container.querySelector('[aria-label="Hand history"]')?.textContent).toContain('"seed":42');
    setSeed("43");
    expect(seedInput.getAttribute("aria-invalid")).toBe("false");
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.querySelector('[aria-label="Hand history"]')?.textContent).toContain('"seed":43');
  });

  it("allows manual control of every seat when the bot is disabled", () => {
    const botToggle = [...container.querySelectorAll('input[type="checkbox"]')][0] as HTMLInputElement;
    act(() => botToggle.click());
    expect(botToggle.checked).toBe(false);
    act(() => button("call 1").click());
    expect(button("check").disabled).toBe(false);
    expect(container.textContent).toContain("Current player: seat-1");
    act(() => button("check").click());
    expect(container.querySelector(".street")?.textContent).toBe("flop");
    expect(button("check").disabled).toBe(false);
    expect(container.textContent).toContain("Current player: seat-1");
    act(() => button("check").click());
    expect(container.textContent).toContain("Current player: button");
    act(() => button("Export events").click());
    const events = deserializeEvents(container.querySelector("textarea")!.value).events;
    expect(replayEvents(events).game.currentPlayer).toBe(0);
  });

  it("deals the next street before the bot acts after the human closes a betting round", () => {
    act(() => button("call 1").click());
    expect(container.querySelector(".street")?.textContent).toBe("flop");

    act(() => button("check").click());
    expect(container.querySelector(".street")?.textContent).toBe("turn");

    act(() => button("Export events").click());
    const text = container.querySelector("textarea")!.value;
    const events = deserializeEvents(text).events;
    const replay = replayEvents(events);
    expect(replay.game.street).toBe("turn");
    const turnEvent = events.findIndex((entry) => entry.type === "street-dealt" &&
      (entry.payload as { street: string }).street === "turn");
    expect(turnEvent).toBeGreaterThan(0);
    expect(events[turnEvent + 1]?.type).toBe("action");
    expect(events[turnEvent + 1]?.payload).toMatchObject({
      playerId: "seat-1",
      action: { type: "check" }
    });

    act(() => button("check").click());
    expect(container.querySelector(".street")?.textContent).toBe("river");
    act(() => button("check").click());
    expect(container.querySelector(".street")?.textContent).toBe("showdown");
    act(() => button("Export events").click());
    const finished = deserializeEvents(container.querySelector("textarea")!.value).events;
    expect(finished.at(-1)?.type).toBe("settled");
    expect(replayEvents(finished).settlement).not.toBeNull();
  });
});

describe("browser benchmark", () => {
  it("cancels a running worker on reset and ignores its stale results", () => {
    class MockWorker {
      static latest: MockWorker;
      onmessage: ((message: MessageEvent) => void) | null = null;
      onerror: ((error: ErrorEvent) => void) | null = null;
      onmessageerror: (() => void) | null = null;
      terminated = false;
      postMessage = vi.fn();
      constructor() { MockWorker.latest = this; }
      terminate() { this.terminated = true; }
    }
    vi.stubGlobal("Worker", MockWorker);
    try {
      act(() => button("Run 10,000-mirrored-hand worker benchmark").click());
      const worker = MockWorker.latest;
      expect(worker.postMessage).toHaveBeenCalledWith({ deals: 5_000, seed: 42 });
      act(() => button("Reset hand").click());
      expect(worker.terminated).toBe(true);
      act(() => worker.onmessage?.({ data: { mirroredHands: 10_000 } } as MessageEvent));
      expect(container.querySelector('[aria-label="Browser benchmark"]')).toBeNull();
      act(() => button("Run 10,000-mirrored-hand worker benchmark").click());
      const failedWorker = MockWorker.latest;
      act(() => failedWorker.onerror?.(new ErrorEvent("error", { message: "Calculation failed" })));
      expect(failedWorker.terminated).toBe(true);
      expect(container.querySelector('[role="alert"]')?.textContent).toContain("Calculation failed");
      act(() => button("Reset hand").click());
      expect(container.querySelector('[role="alert"]')).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("reports worker startup failures", () => {
    vi.stubGlobal("Worker", class {
      constructor() { throw new Error("Worker unavailable"); }
    });
    try {
      act(() => button("Run 10,000-mirrored-hand worker benchmark").click());
      expect(container.querySelector('[role="alert"]')?.textContent)
        .toContain("Benchmark failed to start: Worker unavailable");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("replaces workers, displays successful results, and cancels on replay import", () => {
    class MockWorker {
      static latest: MockWorker;
      onmessage: ((message: MessageEvent) => void) | null = null;
      terminated = false;
      postMessage = vi.fn();
      constructor() { MockWorker.latest = this; }
      terminate() { this.terminated = true; }
    }
    vi.stubGlobal("Worker", MockWorker);
    try {
      act(() => button("Run 10,000-mirrored-hand worker benchmark").click());
      const first = MockWorker.latest;
      act(() => button("Run 10,000-mirrored-hand worker benchmark").click());
      const second = MockWorker.latest;
      expect(first.terminated).toBe(true);
      act(() => second.onmessage?.({ data: {
        seed: 42, deals: 5000, mirroredHands: 10000, elapsedMs: 2000,
        mirroredHandsPerSecond: 5000, targetMirroredHandsPerSecond: 2000, meetsTarget: true
      } } as MessageEvent));
      expect(second.terminated).toBe(true);
      expect(container.querySelector('[aria-label="Browser benchmark"]')?.textContent)
        .toContain("Seed: 42");

      act(() => button("Run 10,000-mirrored-hand worker benchmark").click());
      const third = MockWorker.latest;
      editReplay(serializeEvents([event("hand-started", { seed: 123, seatCount: 2 })]));
      act(() => button("Import events").click());
      expect(third.terminated).toBe(true);
      expect(container.querySelector('[aria-label="Browser benchmark"]')).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("reports worker messaging failures and terminates the worker", () => {
    class MockWorker {
      static latest: MockWorker;
      terminated = false;
      constructor() { MockWorker.latest = this; }
      postMessage() { throw new Error("Cannot send request"); }
      terminate() { this.terminated = true; }
    }
    vi.stubGlobal("Worker", MockWorker);
    try {
      act(() => button("Run 10,000-mirrored-hand worker benchmark").click());
      expect(MockWorker.latest.terminated).toBe(true);
      expect(container.querySelector('[role="alert"]')?.textContent).toContain("Cannot send request");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
