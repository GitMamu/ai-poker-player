import { describe, expect, it } from "vitest";
// @ts-expect-error Vitest executes the TypeScript source directly.
import { deserializeEvents, migrateEventStream, serializeEvents } from "./events.ts";
// @ts-expect-error Vitest executes the TypeScript source directly.
import { event } from "./game.ts";
import { deserializeEvents as deserializeEmittedEvents, serializeEvents as serializeEmittedEvents } from "./events.js";
import { event as emittedEvent } from "./game.js";

describe("versioned event streams", () => {
  it("round-trips the current schema", () => {
    const stream = deserializeEvents(serializeEvents([event("hand-started", { seed: 1 })]));
    expect(stream.eventSchemaVersion).toBe(2);
    expect(stream.events[0].type).toBe("hand-started");
  });

  it("rejects malformed or unsupported streams instead of silently defaulting", () => {
    expect(() => deserializeEvents("{}")).toThrow("Unsupported event schema");
    expect(() => migrateEventStream({ eventSchemaVersion: 3, events: [] })).toThrow("Unsupported event schema");
    expect(() => migrateEventStream({ eventSchemaVersion: 1, events: "not-an-array" })).toThrow("Unsupported event schema");
    expect(() => migrateEventStream({ eventSchemaVersion: 1, events: [{ type: "missing-version", payload: {} }] })).toThrow("Invalid event entry");
    expect(() => migrateEventStream({ eventSchemaVersion: 1, events: [{ eventSchemaVersion: 1, type: "", payload: {} }] })).toThrow("Invalid event entry");
    expect(() => migrateEventStream(null)).toThrow("Invalid event stream");
  });

  it("preserves legacy streams and rejects mixed schema versions", () => {
    const legacy = event("hand-started", { seed: 1 }, 1);
    expect(deserializeEvents(serializeEvents([legacy])).eventSchemaVersion).toBe(1);
    expect(() => serializeEvents([legacy, event("action", {})])).toThrow("Invalid event entry");
    expect(() => migrateEventStream({ eventSchemaVersion: 2, events: [legacy] })).toThrow("Invalid event entry");
  });

  it("keeps emitted JavaScript serialization aligned across schema versions", () => {
    for (const version of [1, 2] as const) {
      const entries = [event("hand-started", { seed: 1 }, version)];
      const emittedEntries = [emittedEvent("hand-started", { seed: 1 }, version)];
      expect(emittedEntries).toEqual(entries);
      expect(serializeEmittedEvents(emittedEntries)).toBe(serializeEvents(entries));
      expect(deserializeEmittedEvents(serializeEvents(entries))).toEqual(deserializeEvents(serializeEvents(entries)));
    }
    expect(emittedEvent("hand-started", {}).eventSchemaVersion).toBe(2);
  });
});
