import { mkdirSync, writeFileSync } from "node:fs";
import {
  createSearchAgent,
  defaultSearchSettings,
  encodeObservation,
  legalActionMask,
  OBSERVATION_SIZE,
  OBSERVATION_VERSION,
  type Agent
} from "@ai-poker/agents";
import { applyAction, createMultiwayGame, dealNextStreet, hashSeed, isBettingRoundComplete, mulberry32 } from "@ai-poker/poker-engine";
import { BUILT_IN_BOTS } from "../apps/web/src/bots.js";
import { visibleState } from "./observation-fixtures.js";

// Teacher data for imitation training (roadmap 3.3): the Thinker's decisions at tables of 2, 3 and 6 seats
// against a mixed field. Each decision is stored as the spec's observation, the mask and the Thinker's action.
// Usage: npm run imitation:data [-- trainHands validHands]. Writes ml/data/imitation-v1/ (not committed).
const TRAIN_HANDS = Number(process.argv[2] ?? 40_000);
const VALID_HANDS = Number(process.argv[3] ?? 4_000);
const OUT = "ml/data/imitation-v1";
const TRAIN_SEED = 30_000_000;
const VALID_SEED = 40_000_000;
const SEAT_CHOICES = [2, 2, 3, 3, 6] as const;

const teacher = createSearchAgent(defaultSearchSettings);
const field: readonly Agent[] = BUILT_IN_BOTS.map((bot) => bot.agent);

function collect(startSeed: number, hands: number) {
  const observations: number[] = [];
  const masks: number[] = [];
  const actions: number[] = [];
  for (let offset = 0; offset < hands; offset += 1) {
    const seed = startSeed + offset;
    const pick = mulberry32(hashSeed(seed, "table"));
    const seats = SEAT_CHOICES[Math.floor(pick() * SEAT_CHOICES.length)]!;
    // The teacher sits in one seat; the others are drawn from the built-in bots, the Thinker included.
    const teacherSeat = Math.floor(pick() * seats);
    const agents = Array.from({ length: seats }, (_, seat) =>
      seat === teacherSeat ? teacher : field[Math.floor(pick() * field.length)]!);
    const rng = agents.map((_, seat) => hashSeed(seed, `seat-${seat}`));
    let state = createMultiwayGame(seed, seats);
    while (state.street !== "showdown") {
      if (isBettingRoundComplete(state)) {
        state = dealNextStreet(state);
        continue;
      }
      const seat = state.currentPlayer;
      const output = agents[seat]!({ state, playerIndex: seat, rngState: rng[seat]! });
      rng[seat] = output.rngState;
      if (seat === teacherSeat) {
        const seen = visibleState(state, seat);
        observations.push(...encodeObservation(seen, seat));
        masks.push(...legalActionMask(seen, seat));
        const type = output.action.type;
        actions.push(type === "fold" ? 0 : type === "raise" ? 2 : 1);
      }
      state = applyAction(state, output.action);
    }
  }
  return { observations, masks, actions };
}

mkdirSync(OUT, { recursive: true });
const meta: Record<string, unknown> = { observationVersion: OBSERVATION_VERSION, observationSize: OBSERVATION_SIZE, teacher: "search", teacherSettings: defaultSearchSettings };
for (const [name, seed, hands] of [["train", TRAIN_SEED, TRAIN_HANDS], ["valid", VALID_SEED, VALID_HANDS]] as const) {
  const start = Date.now();
  const data = collect(seed, hands);
  writeFileSync(`${OUT}/${name}-observations.f32`, Buffer.from(new Float32Array(data.observations).buffer));
  writeFileSync(`${OUT}/${name}-masks.u8`, Buffer.from(new Uint8Array(data.masks)));
  writeFileSync(`${OUT}/${name}-actions.u8`, Buffer.from(new Uint8Array(data.actions)));
  meta[name] = { seed, hands, decisions: data.actions.length, actionCounts: [0, 1, 2].map((a) => data.actions.filter((x) => x === a).length) };
  console.log(`${name}: ${hands} hands, ${data.actions.length} decisions in ${((Date.now() - start) / 1000).toFixed(0)} s`);
}
writeFileSync(`${OUT}/meta.json`, JSON.stringify(meta, null, 2) + "\n");
