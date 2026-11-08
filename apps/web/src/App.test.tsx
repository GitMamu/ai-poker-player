// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { event, serializeEvents } from "@ai-poker/poker-engine";
import { App } from "./App.js";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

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
    expect(container.querySelector('input[type="number"]')?.getAttribute("value")).toBe("5");
  });

  it("updates the seed and seat controls so reset reproduces the imported hand", () => {
    const stream = serializeEvents([event("hand-started", { seed: 123, seatCount: 4 })]);
    editReplay(stream);
    act(() => button("Import events").click());

    expect(container.querySelector('input[type="number"]')?.getAttribute("value")).toBe("123");
    expect(container.querySelector("select")?.value).toBe("4");
    expect(container.querySelectorAll(".seat")).toHaveLength(4);
    expect(container.textContent).toContain("Replay mode is paused");

    act(() => button("Reset hand").click());
    expect(container.querySelectorAll(".seat")).toHaveLength(4);
    expect(container.querySelector('[aria-label="Hand history"]')?.textContent)
      .toContain('"seed":123,"seatCount":4');
  });
});
