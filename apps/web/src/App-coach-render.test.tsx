// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.js";
import { randomSeed } from "./randomSeed.js";

vi.mock("./randomSeed.js", () => ({ randomSeed: vi.fn() }));

// Records what the coach panel is rendered with, every time, so a flash of the wrong message
// (which lasts one frame and is gone before a test can read the page) still shows up here.
const renders = vi.hoisted(() => [] as { available: boolean; ready: boolean }[]);
vi.mock("./CoachPanel.js", () => ({
  CoachPanel: (props: { coached: unknown; available: boolean }) => {
    renders.push({ available: props.available, ready: props.coached !== null });
    return null;
  }
}));

let container: HTMLDivElement;
let root: Root;
const click = (name: string) => {
  const found = [...container.querySelectorAll("button")].find((item) => item.textContent === name);
  if (!found) throw new Error(`Missing button: ${name}`);
  act(() => found.click());
};

beforeEach(() => {
  const data = new Map<string, string>([["ai-poker-coach", "1"]]);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key)
  });
  vi.mocked(randomSeed).mockReset().mockReturnValueOnce(42).mockReturnValue(43);
  renders.length = 0;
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

describe("coach panel while a hand ends", () => {
  it("is never rendered as 'not available' for a hand the coach reviews", () => {
    click("fold");
    expect(renders.length).toBeGreaterThan(0);
    expect(renders.every((render) => render.available)).toBe(true);
  });

  it("is rendered as 'not available' for a hand played against yourself", () => {
    act(() => container.querySelector<HTMLInputElement>('#panel-play input[type="checkbox"]')!.click());
    click("fold");
    expect(renders.length).toBeGreaterThan(0);
    expect(renders.every((render) => !render.available)).toBe(true);
  });
});
