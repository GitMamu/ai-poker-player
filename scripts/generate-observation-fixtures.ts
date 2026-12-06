import { writeFileSync } from "node:fs";
import { buildObservationFixtures, OBSERVATION_FIXTURE_PATH } from "./observation-fixtures.js";

const fixtures = buildObservationFixtures();
writeFileSync(OBSERVATION_FIXTURE_PATH, JSON.stringify(fixtures) + "\n");
console.log(`Wrote ${fixtures.cases.length} cases (observation v${fixtures.version}, ${fixtures.size} numbers) to ${OBSERVATION_FIXTURE_PATH}`);
