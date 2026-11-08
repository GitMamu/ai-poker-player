import { afterEach, describe, expect, it, vi } from "vitest";
import { randomSeed } from "./randomSeed.js";

afterEach(() => vi.unstubAllGlobals());

describe("randomSeed", () => {
  it("returns a whole number the engine and lab accept (0 to 4,294,967,295)", () => {
    for (let index = 0; index < 100; index += 1) {
      const seed = randomSeed();
      expect(Number.isSafeInteger(seed)).toBe(true);
      expect(seed).toBeGreaterThanOrEqual(0);
      expect(seed).toBeLessThanOrEqual(0xffff_ffff);
    }
  });

  it("uses the platform's random source, so repeated deals differ", () => {
    const getRandomValues = vi.fn((array: Uint32Array) => { array[0] = 0xffff_ffff; return array; });
    vi.stubGlobal("crypto", { getRandomValues });
    expect(randomSeed()).toBe(0xffff_ffff);
    expect(getRandomValues).toHaveBeenCalledTimes(1);
    const seeds = new Set<number>();
    vi.unstubAllGlobals();
    for (let index = 0; index < 20; index += 1) seeds.add(randomSeed());
    expect(seeds.size).toBeGreaterThan(1);
  });
});
