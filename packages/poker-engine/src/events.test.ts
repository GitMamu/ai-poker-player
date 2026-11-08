import { describe, expect, it } from "vitest";
import { deserializeEvents, serializeEvents } from "./events.js";
import { event } from "./game.js";

describe("versioned event streams", () => {
  it("round-trips the current schema", () => {
    const stream = deserializeEvents(serializeEvents([event("hand-started", { seed: 1 })]));
    expect(stream.eventSchemaVersion).toBe(1);
    expect(stream.events[0].type).toBe("hand-started");
  });
});
