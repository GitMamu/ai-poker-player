// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Intro, shouldShowIntro } from "./Intro.js";

let container: HTMLDivElement;
let root: Root;
const intro = () => container.querySelector(".intro");
const coin = () => container.querySelector<HTMLButtonElement>("button.coin")!;

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
});

describe("arcade intro", () => {
  it("shows once per session unless ?intro is in the address", () => {
    expect(shouldShowIntro()).toBe(true);
    sessionStorage.setItem("ai-poker-intro-seen", "1");
    expect(shouldShowIntro()).toBe(false);
    window.history.replaceState(null, "", "/?intro");
    expect(shouldShowIntro()).toBe(true);
  });

  it("is skipped for a link to a hand, but ?intro still forces it", () => {
    expect(shouldShowIntro()).toBe(true);
    window.history.replaceState(null, "", "/#hand=2.g.2.c1");
    expect(shouldShowIntro()).toBe(false);
    window.history.replaceState(null, "", "/?intro#hand=2.g.2.c1");
    expect(shouldShowIntro()).toBe(true);
    window.history.replaceState(null, "", "/#top");
    expect(shouldShowIntro()).toBe(true);
  });

  it("runs coin → credit → opening → done, then remembers it was seen", () => {
    const onDone = vi.fn();
    act(() => root.render(<Intro onDone={onDone} />));
    expect(intro()!.className).toContain("phase-idle");
    expect(document.activeElement).toBe(coin());
    expect(document.documentElement.style.overflow).toBe("hidden");

    act(() => coin().click());
    expect(intro()!.className).toContain("phase-inserting");
    expect(coin().disabled).toBe(true);
    act(() => coin().click()); // a second click does nothing
    act(() => vi.advanceTimersByTime(1000));
    expect(intro()!.className).toContain("phase-credit");
    expect(container.textContent).toContain("CREDIT 01");
    act(() => vi.advanceTimersByTime(1600));
    expect(intro()!.className).toContain("phase-opening");
    expect(onDone).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1000));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem("ai-poker-intro-seen")).toBe("1");
  });

  it("can be skipped with the button or Escape at any time", () => {
    const onDone = vi.fn();
    act(() => root.render(<Intro onDone={onDone} />));
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(onDone).toHaveBeenCalledTimes(1);
    act(() => container.querySelector<HTMLButtonElement>(".intro-skip")!.click());
    expect(onDone).toHaveBeenCalledTimes(2);
  });

  it("restores page scrolling when it closes", () => {
    act(() => root.render(<Intro onDone={() => undefined} />));
    act(() => root.render(<></>));
    expect(document.documentElement.style.overflow).toBe("");
  });
});
