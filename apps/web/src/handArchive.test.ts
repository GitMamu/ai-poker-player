import { describe, expect, it } from "vitest";
import {
  ARCHIVE_BACKUP_KEY, ARCHIVE_KEY, ARCHIVE_LIMIT, ARCHIVE_VERSION, addHand, archiveHand, clearArchive, handId, loadArchive,
  mergeArchives, saveArchive, withEquities, type ArchivedHand
} from "./handArchive.js";
import { checkOrCall, playHand } from "./testHands.js";

function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key)
  };
}
const hand = (seed: number, savedAt = seed): ArchivedHand => archiveHand(playHand(seed, 2, checkOrCall), "check-call", savedAt);

describe("hand archive", () => {
  it("identifies a hand by its content: same events, same id", () => {
    expect(handId("abc")).toMatch(/^[0-9a-f]{8}$/);
    expect(handId("abc")).toBe(handId("abc"));
    expect(handId("abc")).not.toBe(handId("abd"));
    expect(hand(5).id).toBe(hand(5, 999).id);
    expect(hand(5).id).not.toBe(hand(6).id);
  });

  it("remembers the name of a bot you built, tidied, and leaves it out for the built-in bots", () => {
    const events = playHand(7, 2, checkOrCall);
    expect(archiveHand(events, "custom-3", 1, "  Sly   Fox ")).toMatchObject({ opponentId: "custom-3", opponentName: "Sly Fox" });
    expect("opponentName" in archiveHand(events, "random", 1)).toBe(false);
    // The name is not part of what identifies the hand.
    expect(archiveHand(events, "custom-3", 1, "A").id).toBe(archiveHand(events, "custom-3", 1, "B").id);
  });

  it("keeps a stored opponent name, tidied, and drops one that is not text, not the hand", () => {
    const named = { ...hand(1), opponentId: "custom-2", opponentName: "  Good   name " };
    const broken = { ...hand(2), opponentId: "custom-3", opponentName: 42 };
    const loaded = loadArchive(memoryStore({ [ARCHIVE_KEY]: JSON.stringify({ version: ARCHIVE_VERSION, hands: [named, broken] }) }));
    expect(loaded[0]).toMatchObject({ opponentName: "Good name" });
    expect(loaded[1]).toMatchObject({ opponentId: "custom-3" });
    expect("opponentName" in loaded[1]!).toBe(false);
  });

  it("keeps the events in the same text format as Tech tab save and load", () => {
    const events = playHand(7, 2, checkOrCall);
    const archived = archiveHand(events, "random", 123);
    expect(JSON.parse(archived.events)).toEqual({ eventSchemaVersion: 2, events });
    expect(archived).toMatchObject({ opponentId: "random", savedAt: 123 });
  });

  it("adds hands oldest to newest, ignores a hand already saved, and keeps the newest ones", () => {
    const first = hand(1);
    expect(addHand([first], hand(1, 50))).toEqual([first]);
    let hands: ArchivedHand[] = [];
    for (let seed = 1; seed <= ARCHIVE_LIMIT + 5; seed += 1) hands = addHand(hands, hand(seed));
    expect(hands).toHaveLength(ARCHIVE_LIMIT);
    expect(hands[0]!.savedAt).toBe(6);
    expect(hands.at(-1)!.savedAt).toBe(ARCHIVE_LIMIT + 5);
  });

  it("saves and loads the same hands, in a versioned format", () => {
    const store = memoryStore();
    const hands = [hand(1), hand(2)];
    expect(saveArchive(hands, store)).toBe(true);
    expect(JSON.parse(store.data.get(ARCHIVE_KEY)!).version).toBe(ARCHIVE_VERSION);
    expect(loadArchive(store)).toEqual(hands);
  });

  it("ignores data it cannot trust: nothing saved, bad text, another version, wrong shape", () => {
    expect(loadArchive(memoryStore())).toEqual([]);
    expect(loadArchive(memoryStore({ [ARCHIVE_KEY]: "{not json" }))).toEqual([]);
    expect(loadArchive(memoryStore({ [ARCHIVE_KEY]: JSON.stringify({ version: 99, hands: [hand(1)] }) }))).toEqual([]);
    expect(loadArchive(memoryStore({ [ARCHIVE_KEY]: JSON.stringify({ version: ARCHIVE_VERSION, hands: "no" }) }))).toEqual([]);
    const mixed = [hand(1), { id: 5 }, null, "text", { ...hand(2), savedAt: "yesterday" }, hand(3)];
    expect(loadArchive(memoryStore({ [ARCHIVE_KEY]: JSON.stringify({ version: ARCHIVE_VERSION, hands: mixed }) })))
      .toEqual([hand(1), hand(3)]);
  });

  it("fills in the equities of one hand and leaves the others alone", () => {
    const hands = [hand(1), hand(2)];
    const filled = withEquities(hands, hands[1]!.id, [0.25, 0.75]);
    expect(filled[0]).toEqual(hands[0]);
    expect(filled[1]).toEqual({ ...hands[1], equities: [0.25, 0.75] });
    expect(withEquities(hands, "nope", [0.5])).toEqual(hands);
  });

  it("keeps valid equities when loading, and drops only a malformed list, not the hand", () => {
    const good = { ...hand(1), equities: [0, 0.5, 1] };
    const outOfRange = { ...hand(2), equities: [0.5, 1.5] };
    const notNumbers = { ...hand(3), equities: ["a"] };
    const loaded = loadArchive(memoryStore({
      [ARCHIVE_KEY]: JSON.stringify({ version: ARCHIVE_VERSION, hands: [good, outOfRange, notNumbers] })
    }));
    expect(loaded).toEqual([good, hand(2), hand(3)]);
  });

  it("prefers the copy that has equities when the same hand is in both archives", () => {
    const plain = hand(1);
    const analyzed = { ...hand(1), equities: [0.4] };
    expect(mergeArchives([plain], [analyzed])[0]!.equities).toEqual([0.4]);
    expect(mergeArchives([analyzed], [plain])[0]!.equities).toEqual([0.4]);
  });

  it("clears everything it saved, including the backup", () => {
    const store = memoryStore({ [ARCHIVE_KEY]: JSON.stringify({ version: 99, hands: [] }) });
    saveArchive([hand(1)], store);
    expect(store.data.has(ARCHIVE_BACKUP_KEY)).toBe(true);
    expect(clearArchive(store)).toBe(true);
    expect(loadArchive(store)).toEqual([]);
    expect(store.data.has(ARCHIVE_BACKUP_KEY)).toBe(false);
  });

  it("merges two copies once per hand, oldest first, keeping the newest", () => {
    const merged = mergeArchives([hand(1), hand(3)], [hand(2), hand(3, 99)]);
    expect(merged.map((saved) => saved.savedAt)).toEqual([1, 2, 3]);
    const many = mergeArchives(
      Array.from({ length: ARCHIVE_LIMIT }, (_, index) => hand(index + 1)),
      Array.from({ length: 10 }, (_, index) => hand(ARCHIVE_LIMIT + index + 1))
    );
    expect(many).toHaveLength(ARCHIVE_LIMIT);
    expect(many.at(-1)!.savedAt).toBe(ARCHIVE_LIMIT + 10);
  });

  it("keeps a copy of data in another version before replacing it, and does not overwrite that copy", () => {
    const old = JSON.stringify({ version: 99, hands: ["future format"] });
    const store = memoryStore({ [ARCHIVE_KEY]: old });
    expect(saveArchive([hand(1)], store)).toBe(true);
    expect(store.data.get(ARCHIVE_BACKUP_KEY)).toBe(old);
    expect(loadArchive(store)).toEqual([hand(1)]);
    saveArchive([hand(1), hand(2)], store);
    expect(store.data.get(ARCHIVE_BACKUP_KEY)).toBe(old);
  });

  it("makes no backup when the stored data is already in this version", () => {
    const store = memoryStore();
    saveArchive([hand(1)], store);
    saveArchive([hand(1), hand(2)], store);
    expect(store.data.has(ARCHIVE_BACKUP_KEY)).toBe(false);
  });

  it("does not fail when the browser blocks storage", () => {
    const blocked = {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("blocked"); },
      removeItem: () => { throw new Error("blocked"); }
    };
    expect(loadArchive(blocked)).toEqual([]);
    expect(saveArchive([hand(1)], blocked)).toBe(false);
    expect(clearArchive(blocked)).toBe(false);
    expect(loadArchive(null)).toEqual([]);
    expect(saveArchive([hand(1)], null)).toBe(false);
    expect(clearArchive(null)).toBe(false);
  });
});
