import { describe, expect, it } from "vitest";
import { createMultiwayGame } from "@ai-poker/poker-engine";
import {
  DAILY_KEY, DAILY_LIMIT, DAILY_SEATS, DAILY_VERSION, addDailyResult, clearDaily, dailyChallenge, dailyStreak, dailyTotals,
  dateKey, loadDaily, mergeDailyResults, parseDateKey, saveDaily, type DailyResult
} from "./daily.js";
import { DIFFICULTY_LEVELS } from "./difficulty.js";

const result = (day: string, netChips = 1, playedAt = 1): DailyResult => ({ dateKey: day, seed: 7, opponentId: "random", netChips, playedAt });
function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key)
  };
}

describe("daily date", () => {
  it("uses the UTC date, so it is the same moment-for-moment everywhere", () => {
    expect(dateKey(new Date("2026-11-25T23:59:59Z"))).toBe("2026-11-25");
    expect(dateKey(new Date("2026-11-26T00:00:00Z"))).toBe("2026-11-26");
    // 01:30 in Zurich on the 26th is still the 25th in UTC.
    expect(dateKey(new Date("2026-11-26T01:30:00+01:00"))).toBe("2026-11-26");
    expect(dateKey(new Date("2026-11-26T00:30:00+01:00"))).toBe("2026-11-25");
  });

  it("accepts only real dates", () => {
    expect(parseDateKey("2026-11-25")).toBe(Date.UTC(2026, 10, 25));
    for (const bad of ["2026-13-01", "2026-02-30", "2026-1-5", "abc", "", "2026-11-25T00:00", "2025-02-29"]) {
      expect(parseDateKey(bad), bad).toBeNull();
    }
    expect(parseDateKey("2028-02-29")).not.toBeNull();
  });
});

describe("daily challenge", () => {
  it("is the same for everyone on a given day: same seed, same opponent, same cards", () => {
    expect(dailyChallenge("2026-11-25")).toEqual(dailyChallenge("2026-11-25"));
    const a = createMultiwayGame(dailyChallenge("2026-11-25").seed, DAILY_SEATS);
    const b = createMultiwayGame(dailyChallenge("2026-11-25").seed, DAILY_SEATS);
    expect(a.players.map((player) => player.holeCards)).toEqual(b.players.map((player) => player.holeCards));
  });

  it("deals a different hand every day, from a valid seed", () => {
    const seeds = Array.from({ length: 60 }, (_, index) => dailyChallenge(new Date(Date.UTC(2026, 10, 1 + index)).toISOString().slice(0, 10)).seed);
    expect(new Set(seeds).size).toBe(60);
    for (const seed of seeds) {
      expect(Number.isInteger(seed)).toBe(true);
      expect(seed).toBeGreaterThanOrEqual(0);
      expect(seed).toBeLessThanOrEqual(0xffff_ffff);
    }
  });

  it("goes through all six difficulty levels in turn, and starts over after six days", () => {
    const days = Array.from({ length: 12 }, (_, index) => dailyChallenge(new Date(Date.UTC(2026, 10, 25 + index)).toISOString().slice(0, 10)));
    expect(new Set(days.slice(0, 6).map((day) => day.level)).size).toBe(6);
    for (let index = 0; index < 6; index += 1) expect(days[index + 6]!.level).toBe(days[index]!.level);
    for (const day of days) {
      expect(DIFFICULTY_LEVELS.find((level) => level.id === day.level)!.botId).toBe(day.opponentId);
    }
  });

  it("rejects a date that is not a date", () => {
    expect(() => dailyChallenge("tomorrow")).toThrow("needs a date");
  });
});

describe("daily results", () => {
  it("keeps only the first try of a day, in date order", () => {
    const first = result("2026-11-25", 4);
    expect(addDailyResult([first], result("2026-11-25", -9))).toEqual([first]);
    const added = addDailyResult([result("2026-11-26")], result("2026-11-24"));
    expect(added.map((entry) => entry.dateKey)).toEqual(["2026-11-24", "2026-11-26"]);
  });

  it("keeps the newest year of days", () => {
    let results: DailyResult[] = [];
    for (let index = 0; index < DAILY_LIMIT + 3; index += 1) {
      results = addDailyResult(results, result(new Date(Date.UTC(2025, 0, 1 + index)).toISOString().slice(0, 10)));
    }
    expect(results).toHaveLength(DAILY_LIMIT);
    expect(results[0]!.dateKey).toBe(new Date(Date.UTC(2025, 0, 4)).toISOString().slice(0, 10));
  });

  it("merges two copies once per day, keeping the earliest try", () => {
    const merged = mergeDailyResults(
      [result("2026-11-25", 2, 200), result("2026-11-26", 1, 5)],
      [result("2026-11-25", 9, 100), result("2026-11-24", 3, 1)]
    );
    expect(merged.map((entry) => [entry.dateKey, entry.netChips])).toEqual([["2026-11-24", 3], ["2026-11-25", 9], ["2026-11-26", 1]]);
  });

  it("counts days in a row, and keeps the streak alive until the day ends", () => {
    const days = (...keys: string[]) => keys.map((key) => result(key));
    expect(dailyStreak([], "2026-11-25")).toBe(0);
    expect(dailyStreak(days("2026-11-25"), "2026-11-25")).toBe(1);
    expect(dailyStreak(days("2026-11-24", "2026-11-25"), "2026-11-25")).toBe(2);
    // Not played today yet, but yesterday counts.
    expect(dailyStreak(days("2026-11-23", "2026-11-24"), "2026-11-25")).toBe(2);
    // Missing yesterday as well: the streak is over.
    expect(dailyStreak(days("2026-11-23"), "2026-11-25")).toBe(0);
    // A gap breaks it.
    expect(dailyStreak(days("2026-11-20", "2026-11-21", "2026-11-24", "2026-11-25"), "2026-11-25")).toBe(2);
    // Across a month and a year.
    expect(dailyStreak(days("2026-12-30", "2026-12-31", "2027-01-01"), "2027-01-01")).toBe(3);
    expect(dailyStreak(days("2026-11-25"), "not a date")).toBe(0);
  });

  it("adds up played days, wins, chips and the best day", () => {
    expect(dailyTotals([])).toEqual({ played: 0, wins: 0, netChips: 0, best: null });
    const totals = dailyTotals([result("2026-11-23", -2), result("2026-11-24", 5), result("2026-11-25", 0)]);
    expect(totals).toMatchObject({ played: 3, wins: 1, netChips: 3 });
    expect(totals.best!.dateKey).toBe("2026-11-24");
  });
});

describe("daily storage", () => {
  it("saves and loads the same results, in a versioned format", () => {
    const store = memoryStore();
    const results = [result("2026-11-24"), result("2026-11-25", -3)];
    expect(saveDaily(results, store)).toBe(true);
    expect(JSON.parse(store.data.get(DAILY_KEY)!).version).toBe(DAILY_VERSION);
    expect(loadDaily(store)).toEqual(results);
  });

  it("ignores data it cannot trust and drops only the damaged days", () => {
    expect(loadDaily(memoryStore())).toEqual([]);
    expect(loadDaily(memoryStore({ [DAILY_KEY]: "{no" }))).toEqual([]);
    expect(loadDaily(memoryStore({ [DAILY_KEY]: JSON.stringify({ version: 9, results: [result("2026-11-25")] }) }))).toEqual([]);
    const mixed = [result("2026-11-24"), { ...result("2026-11-25"), netChips: "lots" }, { ...result("2026-13-40") }, null, result("2026-11-26")];
    expect(loadDaily(memoryStore({ [DAILY_KEY]: JSON.stringify({ version: DAILY_VERSION, results: mixed }) })).map((entry) => entry.dateKey))
      .toEqual(["2026-11-24", "2026-11-26"]);
  });

  it("clears what it saved, and survives a browser that blocks storage", () => {
    const store = memoryStore();
    saveDaily([result("2026-11-25")], store);
    expect(clearDaily(store)).toBe(true);
    expect(loadDaily(store)).toEqual([]);
    const blocked = {
      getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); }
    };
    expect(loadDaily(blocked)).toEqual([]);
    expect(saveDaily([result("2026-11-25")], blocked)).toBe(false);
    expect(clearDaily(blocked)).toBe(false);
    expect(loadDaily(null)).toEqual([]);
    expect(saveDaily([], null)).toBe(false);
    expect(clearDaily(null)).toBe(false);
  });
});
