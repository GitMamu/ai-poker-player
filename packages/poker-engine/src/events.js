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
    if (candidate.events.some((entry) => {
        if (!entry || typeof entry !== "object")
            return true;
        const eventEntry = entry;
        return eventEntry.eventSchemaVersion !== 1 || typeof eventEntry.type !== "string" || eventEntry.type.length === 0;
    })) {
        throw new Error("Invalid event entry");
    }
    return {
        eventSchemaVersion: 1,
        events: candidate.events
    };
}
export function deserializeEvents(serialized) {
    return migrateEventStream(JSON.parse(serialized));
}
