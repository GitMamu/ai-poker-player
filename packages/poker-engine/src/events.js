export function serializeEvents(events) {
    const stream = { eventSchemaVersion: 1, events };
    return JSON.stringify(stream);
}
export function migrateEventStream(input) {
    if (!input || typeof input !== "object")
        throw new Error("Invalid event stream");
    const candidate = input;
    if (candidate.eventSchemaVersion !== 1 || !Array.isArray(candidate.events)) {
        throw new Error("Unsupported event schema");
    }
    return {
        eventSchemaVersion: 1,
        events: candidate.events
    };
}
export function deserializeEvents(serialized) {
    return migrateEventStream(JSON.parse(serialized));
}
