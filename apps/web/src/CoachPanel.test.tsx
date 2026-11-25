// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { coachHand } from "./coach.js";
import { CoachPanel } from "./CoachPanel.js";
import { I18nProvider, makeI18n, type Lang } from "./i18n.js";
import { reviewHand } from "./review.js";
import { foldWhenPossible, playHand } from "./testHands.js";

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
const show = (props: Parameters<typeof CoachPanel>[0], lang: Lang = "en") =>
  act(() => root.render(<I18nProvider value={makeI18n(lang)}><CoachPanel {...props} /></I18nProvider>));
const foldDecisions = () => reviewHand(playHand(5, 2, foldWhenPossible));

describe("coach panel", () => {
  it("says the coach does not review a hand that is not eligible", () => {
    show({ coached: null, available: false });
    expect(container.textContent).toContain("reviews hands you play against the computer from the first move");
  });

  it("says it is counting while the numbers are not ready", () => {
    show({ coached: null, available: true });
    expect(container.textContent).toContain("The coach is counting");
    expect(container.textContent).not.toContain("reviews hands you play");
  });

  it("does not praise a hand in which you had no decision to make", () => {
    show({ coached: [], available: true });
    expect(container.textContent).toContain("You had no decisions to make this hand.");
    expect(container.textContent).not.toContain("No mistakes");
    expect(container.textContent).not.toContain("Well played");
  });

  it("shows each verdict with its own marker, and prices the mistakes", () => {
    show({ coached: coachHand(foldDecisions(), [0.9]), available: true });
    expect(container.querySelector("li.coach-mistake")!.textContent)
      .toBe("preflop · fold: Mistake. You folded with about 90% to win, but the call only needed 25%. That costs about 2.6 chips on average.");
    expect(container.textContent).toContain("1 mistake in 1 decision, about 2.6 chips lost on average.");
    show({ coached: coachHand(foldDecisions(), [0.05]), available: true });
    expect(container.querySelector("li.coach-good")!.textContent).toContain("Good fold. You win about 5% and the call needed 25%.");
    expect(container.textContent).toContain("No mistakes in 1 decision. Well played.");
    show({ coached: coachHand(foldDecisions(), [0.3]), available: true });
    expect(container.querySelector("li.coach-close")!.textContent).toContain("Close. You win about 30% and a call needed 25%");
  });

  it("speaks the other languages", () => {
    show({ coached: coachHand(foldDecisions(), [0.9]), available: true }, "de");
    expect(container.textContent).toContain("1 Fehler bei 1 Entscheidung");
    expect(container.textContent).toContain("Du hast mit etwa 90% zum Gewinnen gefoldet");
    show({ coached: [], available: true }, "it");
    expect(container.textContent).toContain("Non hai avuto decisioni");
  });
});
