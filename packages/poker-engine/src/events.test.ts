import { describe, expect, it } from "vitest";
import { deserializeEvents, migrateEventStream, serializeEvents } from "./events.js";
import { event } from "./game.js";

describe("versioned event streams", () => {
  it("round-trips the current schema", () => {
    const stream = deserializeEvents(serializeEvents([event("hand-started", { seed: 1 })]));
    expect(stream.eventSchemaVersion).toBe(1);
    expect(stream.events[0].type).toBe("hand-started");
  });

  it("rejects malformed or unsupported streams instead of silently defaulting", () => {
    expect(() => deserializeEvents("{}")).toThrow("Unsupported event schema");
    expect(() => migrateEventStream({ eventSchemaVersion: 2, events: [] })).toThrow("Unsupported event schema");
    expect(() => migrateEventStream({ eventSchemaVersion: 1, events: "not-an-array" })).toThrow("Unsupported event schema");
    expect(() => migrateEventStream({ eventSchemaVersion: 1, events: [{ type: "missing-version", payload: {} }] })).toThrow("Invalid event entry");
    expect(() => migrateEventStream({ eventSchemaVersion: 1, events: [{ eventSchemaVersion: 1, type: "", payload: {} }] })).toThrow("Invalid event entry");
    expect(() => migrateEventStream(null)).toThrow("Invalid event stream");
  });
});
