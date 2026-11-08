import type { GameEvent } from "./game.js";

export type VersionedEventStream = Readonly<{
  eventSchemaVersion: 1;
  events: readonly GameEvent[];
}>;

export function serializeEvents(events: readonly GameEvent[]): string {
  const stream: VersionedEventStream = { eventSchemaVersion: 1, events };
  return JSON.stringify(stream);
}

export function migrateEventStream(input: unknown): VersionedEventStream {
  if (!input || typeof input !== "object") throw new Error("Invalid event stream");
  const candidate = input as { eventSchemaVersion?: unknown; events?: unknown };
  if (candidate.eventSchemaVersion !== 1 || !Array.isArray(candidate.events)) {
    throw new Error("Unsupported event schema");
  }
  if (candidate.events.some((entry) => {
    if (!entry || typeof entry !== "object") return true;
    const eventEntry = entry as { eventSchemaVersion?: unknown; type?: unknown };
    return eventEntry.eventSchemaVersion !== 1 || typeof eventEntry.type !== "string" || eventEntry.type.length === 0;
  })) {
    throw new Error("Invalid event entry");
  }
  return {
    eventSchemaVersion: 1,
    events: candidate.events as GameEvent[]
  };
}

export function deserializeEvents(serialized: string): VersionedEventStream {
  return migrateEventStream(JSON.parse(serialized) as unknown);
}
