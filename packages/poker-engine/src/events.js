export function serializeEvents(events) {
    const eventSchemaVersion = events[0]?.eventSchemaVersion ?? 2;
    const stream = migrateEventStream({ eventSchemaVersion, events });
    return JSON.stringify(stream);
}
export function migrateEventStream(input) {
    if (!input || typeof input !== "object")
        throw new Error("Invalid event stream");
    const candidate = input;
    if ((candidate.eventSchemaVersion !== 1 && candidate.eventSchemaVersion !== 2) || !Array.isArray(candidate.events)) {
        throw new Error("Unsupported event schema");
    }
    if (candidate.events.some((entry) => {
        if (!entry || typeof entry !== "object")
            return true;
        const eventEntry = entry;
        return eventEntry.eventSchemaVersion !== candidate.eventSchemaVersion || typeof eventEntry.type !== "string" || eventEntry.type.length === 0;
    })) {
        throw new Error("Invalid event entry");
    }
    return {
        eventSchemaVersion: candidate.eventSchemaVersion,
        events: candidate.events
    };
}
export function deserializeEvents(serialized) {
    return migrateEventStream(JSON.parse(serialized));
}
