import type { GameEvent } from "./game.js";
export type VersionedEventStream = Readonly<{
    eventSchemaVersion: 1;
    events: readonly GameEvent[];
}>;
export declare function serializeEvents(events: readonly GameEvent[]): string;
export declare function migrateEventStream(input: unknown): VersionedEventStream;
export declare function deserializeEvents(serialized: string): VersionedEventStream;
