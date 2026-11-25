// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { archiveHand, withEquities, type ArchivedHand } from "./handArchive.js";
import { useCoachQueue } from "./useCoachQueue.js";
import { checkOrCall, playHand } from "./testHands.js";

// Count on the page (the test environment has no workers), but make the newest hand fail.
const failing = vi.hoisted(() => ({ seed: 0 }));
vi.mock("./odds.js", async (importOriginal) => {
  const original = await importOriginal<typeof import("./odds.js")>();
  return {
    ...original,
    batchEquities: (inputs: Parameters<typeof original.batchEquities>[0]) => {
      if (inputs[0]?.seed === failing.seed) throw new Error("cannot count this hand");
      return original.batchEquities(inputs);
    }
  };
});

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

const saved = (seed: number): ArchivedHand => archiveHand(playHand(seed, 2, checkOrCall), "check-call", seed);
const settle = async () => {
  for (let round = 0; round < 10; round += 1) await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
};

describe("coach queue", () => {
  it("works through the hands newest first, and one hand that cannot be counted does not block the rest", async () => {
    const hands = [saved(1), saved(2), saved(3)];
    failing.seed = 3;
    const done: string[] = [];
    function Probe() {
      // Like the app: the numbers are written back into the archive, which picks the next hand.
      const [archive, setArchive] = useState<readonly ArchivedHand[]>(hands);
      useCoachQueue(archive, (id, equities) => {
        done.push(id);
        expect(equities.every((value) => value >= 0 && value <= 1)).toBe(true);
        setArchive((current) => withEquities(current, id, equities));
      });
      return null;
    }
    act(() => root.render(<Probe />));
    await settle();
    // The newest hand failed and was skipped; the other two were counted, newest of them first.
    expect(done).toEqual([hands[1]!.id, hands[0]!.id]);
  });
});
