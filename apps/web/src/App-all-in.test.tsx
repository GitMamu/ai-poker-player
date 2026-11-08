// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

vi.mock("@ai-poker/poker-engine", async (importOriginal) => {
  const engine = await importOriginal<typeof import("@ai-poker/poker-engine")>();
  return {
    ...engine,
    createMultiwayGame: (seed: number, seatCount: number) => engine.createMultiwayGame(seed, seatCount, 3)
  };
});

// The app picks a random seed on load; the test pins it so the hand is known.
vi.mock("./randomSeed.js", () => ({ randomSeed: () => 42 }));

import { deserializeEvents, event, serializeEvents } from "@ai-poker/poker-engine";
import { App } from "./App.js";
import { replayEvents } from "./replay.js";

it("automatically deals and replays an all-in hand", () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    act(() => root.render(<App />));
    const raise = [...container.querySelectorAll("button")].find((button) => button.textContent === "raise 2");
    expect(raise).toBeDefined();
    act(() => raise!.click());
    expect(container.querySelector(".street")?.textContent).toBe("showdown");
    expect(container.querySelector('[aria-label="Settlement"]')).not.toBeNull();
    const exportButton = [...container.querySelectorAll("button")].find((button) => button.textContent === "Export events");
    expect(exportButton).toBeDefined();
    act(() => exportButton!.click());
    const events = deserializeEvents(container.querySelector("textarea")!.value).events;
    const replay = replayEvents(events);
    expect(replay.game.board).toHaveLength(5);
    expect(replay.game.players.reduce((sum, player) => sum + player.stack, 0)).toBe(6);
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});

it("resumes a paused all-in replay that needs no player action", () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    act(() => root.render(<App />));
    const stream = serializeEvents([
      event("hand-started", { seed: 42, seatCount: 2 }),
      event("action", { playerId: "button", action: { type: "raise", amount: 2 } }),
      event("action", { playerId: "seat-1", action: { type: "call", amount: 1 } })
    ]);
    const textarea = container.querySelector("textarea")!;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
    act(() => {
      setter.call(textarea, stream);
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const importButton = [...container.querySelectorAll("button")].find((button) => button.textContent === "Import events");
    act(() => importButton!.click());
    expect(container.querySelector(".street")?.textContent).toBe("flop");
    const resume = [...container.querySelectorAll("button")].find((button) => button.textContent === "Resume live play");
    expect(resume).toBeDefined();
    act(() => resume!.click());
    expect(container.querySelector(".street")?.textContent).toBe("showdown");
    expect(container.querySelector('[aria-label="Settlement"]')).not.toBeNull();
    const exportButton = [...container.querySelectorAll("button")].find((button) => button.textContent === "Export events");
    act(() => exportButton!.click());
    expect(replayEvents(deserializeEvents(textarea.value).events).game.board).toHaveLength(5);
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});
