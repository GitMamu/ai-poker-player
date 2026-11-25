import { describe, expect, it } from "vitest";
import { evaluateMirroredMatchup } from "@ai-poker/agents";
import { BUILT_IN_BOTS } from "./bots.js";
import { DEFAULT_SETTINGS, settingsToGenome } from "./builder.js";
import {
  CUSTOM_KEY, CUSTOM_VERSION, DEFAULT_BOT_NAME, EMPTY_CUSTOM_BOTS, MAX_CUSTOM_BOTS, MAX_NAME_LENGTH, addCustomBot, cleanName, clearCustomBots, counterAbove,
  customBotInfo, deleteCustomBot, isCustomId, limitName, loadCustomBots, mergeCustomBots, saveCustomBots, updateCustomBot,
  type CustomBot, type CustomBotsState
} from "./customBots.js";

const bot = (id: string, name = "Bot", settings = DEFAULT_SETTINGS): CustomBot => ({ id, name, settings });
const state = (bots: CustomBot[], next = bots.length + 1): CustomBotsState => ({ bots, next });
const ids = (list: CustomBotsState) => list.bots.map((entry) => entry.id);
function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key)
  };
}

describe("custom bot names", () => {
  it("are tidied: one space between words, no control characters, at most 24 characters", () => {
    expect(cleanName("  Sly   Fox  ")).toBe("Sly Fox");
    expect(cleanName("Sly\u0000\u0007Fox")).toBe("Sly Fox");
    expect(cleanName("line\nbreak\tand\rtabs")).toBe("line break and tabs");
    expect(cleanName("a".repeat(40))).toBe("a".repeat(MAX_NAME_LENGTH));
    expect(cleanName("😀".repeat(40))).toBe("😀".repeat(MAX_NAME_LENGTH));
    expect(cleanName(`${"x".repeat(23)} yyyy`)).toBe("x".repeat(23));
  });

  it("fall back to the default name when nothing is left", () => {
    for (const empty of ["", "   ", "\n\t", "\u0000\u0001", "  "]) expect(cleanName(empty)).toBe(DEFAULT_BOT_NAME);
  });

  it("keep markup as plain text, which the page only ever shows as text", () => {
    expect(cleanName("<img src=x onerror=alert(1)>")).toBe("<img src=x onerror=alert(1)>".slice(0, MAX_NAME_LENGTH).trim());
  });

  it("are cut to 24 characters as you type, counting characters rather than code units, and keep your spaces", () => {
    expect(limitName("a".repeat(40))).toBe("a".repeat(MAX_NAME_LENGTH));
    // 24 emoji are 48 UTF-16 units, but they are 24 characters and all of them fit.
    expect(limitName("😀".repeat(30))).toBe("😀".repeat(MAX_NAME_LENGTH));
    expect(limitName("Sly ")).toBe("Sly ");
    expect(limitName("Sly\u0000Fox")).toBe("Sly Fox");
    expect(limitName("")).toBe("");
  });

  it("recognise the ids the builder makes", () => {
    for (const good of ["custom-1", "custom-10", "custom-999", "custom-123456"]) expect(isCustomId(good), good).toBe(true);
    for (const bad of ["custom-", "custom-0", "custom-0001", "custom-x", "random", "champion", "adaptive", "custom-1 ", "Custom-1", "custom--1", "custom-1234567"]) {
      expect(isCustomId(bad), bad).toBe(false);
    }
  });
});

describe("custom bot list", () => {
  it("gives every bot a new id, and never gives out the id of a deleted bot again", () => {
    let list = EMPTY_CUSTOM_BOTS;
    list = addCustomBot(list, "One", DEFAULT_SETTINGS);
    list = addCustomBot(list, "Two", DEFAULT_SETTINGS);
    list = addCustomBot(list, "Three", DEFAULT_SETTINGS);
    expect(ids(list)).toEqual(["custom-1", "custom-2", "custom-3"]);
    list = deleteCustomBot(list, "custom-2");
    list = addCustomBot(list, "Again", DEFAULT_SETTINGS);
    expect(ids(list)).toEqual(["custom-1", "custom-3", "custom-4"]);
    // Deleting the newest bot does not free its id either.
    list = deleteCustomBot(list, "custom-4");
    expect(ids(addCustomBot(list, "Later", DEFAULT_SETTINGS))).toEqual(["custom-1", "custom-3", "custom-5"]);
    list = deleteCustomBot(deleteCustomBot(list, "custom-1"), "custom-3");
    expect(ids(addCustomBot(list, "From empty", DEFAULT_SETTINGS))).toEqual(["custom-5"]);
  });

  it("can be told which ids saved hands mention, so an id in an old hand is never given out", () => {
    const base = state([bot("custom-2")], 3);
    expect(counterAbove(base, ["custom-9", "random", "custom-4", "champion", "custom-x"]).next).toBe(10);
    expect(counterAbove(base, ["custom-1", "random"])).toBe(base);
    expect(counterAbove(base, [])).toBe(base);
    expect(ids(addCustomBot(counterAbove(EMPTY_CUSTOM_BOTS, ["custom-5"]), "New", DEFAULT_SETTINGS))).toEqual(["custom-6"]);
  });

  it("goes past any id already in the list, even if the counter fell behind", () => {
    expect(ids(addCustomBot({ bots: [bot("custom-7")], next: 1 }, "x", DEFAULT_SETTINGS))).toEqual(["custom-7", "custom-8"]);
  });

  it("cleans the name and copies the settings it is given", () => {
    const settings = { ...DEFAULT_SETTINGS };
    const [added] = addCustomBot(EMPTY_CUSTOM_BOTS, "  Sly   Fox ", settings).bots;
    expect(added).toEqual({ id: "custom-1", name: "Sly Fox", settings: DEFAULT_SETTINGS });
    expect(added!.settings).not.toBe(settings);
    expect(addCustomBot(EMPTY_CUSTOM_BOTS, "", DEFAULT_SETTINGS).bots[0]!.name).toBe(DEFAULT_BOT_NAME);
  });

  it("holds ten bots and refuses an eleventh", () => {
    let list = EMPTY_CUSTOM_BOTS;
    for (let index = 0; index < MAX_CUSTOM_BOTS; index += 1) list = addCustomBot(list, `Bot ${index}`, DEFAULT_SETTINGS);
    expect(list.bots).toHaveLength(MAX_CUSTOM_BOTS);
    expect(() => addCustomBot(list, "One too many", DEFAULT_SETTINGS)).toThrow("room for ten");
  });

  it("refuses settings that are not valid", () => {
    expect(() => addCustomBot(EMPTY_CUSTOM_BOTS, "x", { tightness: 101, aggression: 0, bluff: 0 })).toThrow("whole numbers");
    expect(() => updateCustomBot(state([bot("custom-1")]), "custom-1", "x", { tightness: 0.5, aggression: 0, bluff: 0 })).toThrow("whole numbers");
  });

  it("changes a bot in place, keeping its id and the counter, and leaves the others", () => {
    const list = state([bot("custom-1", "A"), bot("custom-2", "B")], 9);
    const changed = updateCustomBot(list, "custom-2", "  Better  B ", { tightness: 1, aggression: 2, bluff: 3 });
    expect(changed.bots[0]).toEqual(list.bots[0]);
    expect(changed.bots[1]).toEqual({ id: "custom-2", name: "Better B", settings: { tightness: 1, aggression: 2, bluff: 3 } });
    expect(changed.next).toBe(9);
    expect(updateCustomBot(list, "custom-99", "x", DEFAULT_SETTINGS)).toEqual(list);
  });

  it("deletes one bot by id and keeps the counter", () => {
    const list = state([bot("custom-1"), bot("custom-2")], 3);
    expect(deleteCustomBot(list, "custom-1")).toEqual({ bots: [bot("custom-2")], next: 3 });
    expect(deleteCustomBot(list, "custom-9").bots).toHaveLength(2);
  });

  it("merges two copies once per id, the first winning, with the higher counter, up to ten", () => {
    const merged = mergeCustomBots(state([bot("custom-1", "mine")], 2), state([bot("custom-1", "theirs"), bot("custom-4", "other")], 5));
    expect(merged.bots.map((entry) => [entry.id, entry.name])).toEqual([["custom-1", "mine"], ["custom-4", "other"]]);
    expect(merged.next).toBe(5);
    expect(mergeCustomBots(state(Array.from({ length: 14 }, (_, index) => bot(`custom-${index + 1}`))), EMPTY_CUSTOM_BOTS).bots).toHaveLength(MAX_CUSTOM_BOTS);
  });

  it("does not bring back a bot that was deleted here from an older copy", () => {
    const stored = state([bot("custom-1", "deleted here"), bot("custom-2", "kept")], 3);
    const merged = mergeCustomBots(state([bot("custom-2", "kept")], 3), stored, new Set(["custom-1"]));
    expect(ids(merged)).toEqual(["custom-2"]);
    expect(ids(mergeCustomBots(stored, EMPTY_CUSTOM_BOTS, new Set(["custom-1", "custom-2"])))).toEqual([]);
  });
});

describe("custom bot as the app plays it", () => {
  it("is named as you named it, with the genome its sliders set", () => {
    const info = customBotInfo(bot("custom-3", "Sly Fox", { tightness: 70, aggression: 20, bluff: 60 }));
    expect(info).toMatchObject({ id: "custom-3", label: "Sly Fox", genome: settingsToGenome({ tightness: 70, aggression: 20, bluff: 60 }) });
  });

  it("plays only legal moves against every built-in bot", () => {
    const { agent } = customBotInfo(bot("custom-1", "Test", { tightness: 100, aggression: 100, bluff: 100 }));
    for (const opponent of BUILT_IN_BOTS) {
      expect(() => evaluateMirroredMatchup(agent, opponent.agent, 12_000_000, 40), opponent.id).not.toThrow();
    }
  });
});

describe("custom bot storage", () => {
  it("saves and loads the same bots and counter, in a versioned format", () => {
    const store = memoryStore();
    const list = state([bot("custom-1", "A"), bot("custom-4", "B", { tightness: 1, aggression: 2, bluff: 3 })], 9);
    expect(saveCustomBots(list, store)).toBe(true);
    expect(JSON.parse(store.data.get(CUSTOM_KEY)!)).toMatchObject({ version: CUSTOM_VERSION, next: 9 });
    expect(loadCustomBots(store)).toEqual(list);
  });

  it("keeps the counter after every bot is deleted, so an old id is never given out again", () => {
    const store = memoryStore();
    let list = addCustomBot(addCustomBot(EMPTY_CUSTOM_BOTS, "A", DEFAULT_SETTINGS), "B", DEFAULT_SETTINGS);
    list = deleteCustomBot(deleteCustomBot(list, "custom-1"), "custom-2");
    saveCustomBots(list, store);
    const loaded = loadCustomBots(store);
    expect(loaded).toEqual({ bots: [], next: 3 });
    expect(ids(addCustomBot(loaded, "New", DEFAULT_SETTINGS))).toEqual(["custom-3"]);
  });

  it("works out a counter when the stored one is missing or too low", () => {
    const bots = [bot("custom-2"), bot("custom-6")];
    for (const next of [undefined, "x", 0, -4, 1.5, 3]) {
      const loaded = loadCustomBots(memoryStore({ [CUSTOM_KEY]: JSON.stringify({ version: CUSTOM_VERSION, next, bots }) }));
      expect(loaded.next, String(next)).toBe(7);
    }
    expect(loadCustomBots(memoryStore({ [CUSTOM_KEY]: JSON.stringify({ version: CUSTOM_VERSION, next: 40, bots }) })).next).toBe(40);
  });

  it("ignores data it cannot trust, dropping only the damaged bots and tidying names", () => {
    expect(loadCustomBots(memoryStore())).toEqual(EMPTY_CUSTOM_BOTS);
    expect(loadCustomBots(memoryStore({ [CUSTOM_KEY]: "{no" }))).toEqual(EMPTY_CUSTOM_BOTS);
    expect(loadCustomBots(memoryStore({ [CUSTOM_KEY]: JSON.stringify({ version: 9, bots: [bot("custom-1")] }) }))).toEqual(EMPTY_CUSTOM_BOTS);
    const mixed = [
      bot("custom-1", "  Good   one "),
      { ...bot("custom-2"), settings: { tightness: 500, aggression: 0, bluff: 0 } },
      { ...bot("custom-3"), name: 5 },
      bot("random"),
      bot("custom-0001"),
      null,
      bot("custom-1", "Duplicate id"),
      bot("custom-5", "\u0000\u0001")
    ];
    const loaded = loadCustomBots(memoryStore({ [CUSTOM_KEY]: JSON.stringify({ version: CUSTOM_VERSION, bots: mixed }) }));
    expect(loaded.bots.map((entry) => [entry.id, entry.name])).toEqual([["custom-1", "Good one"], ["custom-5", DEFAULT_BOT_NAME]]);
    expect(loaded.next).toBe(6);
  });

  it("clears what it saved, and survives a browser that blocks storage", () => {
    const store = memoryStore();
    saveCustomBots(state([bot("custom-1")]), store);
    expect(clearCustomBots(store)).toBe(true);
    expect(loadCustomBots(store)).toEqual(EMPTY_CUSTOM_BOTS);
    const blocked = {
      getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); }
    };
    expect(loadCustomBots(blocked)).toEqual(EMPTY_CUSTOM_BOTS);
    expect(saveCustomBots(state([bot("custom-1")]), blocked)).toBe(false);
    expect(clearCustomBots(blocked)).toBe(false);
    expect(loadCustomBots(null)).toEqual(EMPTY_CUSTOM_BOTS);
    expect(saveCustomBots(EMPTY_CUSTOM_BOTS, null)).toBe(false);
    expect(clearCustomBots(null)).toBe(false);
  });
});
