import { compareOnTable, createHeuristicAgent, createSearchAgent, defaultSearchSettings, evaluateTable, type Agent } from "@ai-poker/agents";
import { legalActions, type Action } from "@ai-poker/poker-engine";
import { resolveBot } from "../apps/web/src/bots.js";
import { DIFFICULTY_LEVELS } from "../apps/web/src/difficulty.js";
import { readerSettings, type Profile } from "../apps/web/src/profile.js";

// Roadmap 2.8: the bots at 3- and 6-seat tables, next to heads-up. Every result is seeded and comes from
// rotated deals (each deal is played once with the candidate in every seat). Not part of `npm test`: it takes
// several minutes. Usage: npm run tables:evaluate [-- deals] (default 2,000 deals per line).
const DEALS = Number(process.argv[2] ?? 2_000);
const SEED = 20_000_000;
const SEAT_COUNTS = [2, 3, 6] as const;

const fmt = (n: number) => (n >= 0 ? "+" : "") + n.toFixed(2);
const range = ([low, high]: readonly [number, number]) => `${fmt(low)} to ${fmt(high)}`;
const verdict = ([low, high]: readonly [number, number]) => (low > 0 ? "wins" : high < 0 ? "LOSES" : "unclear");
const field = (agent: Agent, seats: number) => Array<Agent>(seats - 1).fill(agent);
const levels = DIFFICULTY_LEVELS.map((level) => ({ ...level, agent: resolveBot({ id: level.botId }).agent }));

console.log(`Seeds ${SEED} to ${SEED + DEALS - 1}, ${DEALS} deals per line, chips per hand with 95% range.\n`);

console.log("## 1. Difficulty ladder: each level against a table full of the level below");
console.log("| Level | Seats | Chips per hand | 95% range | Result |\n|---|---|---|---|---|");
for (let i = 1; i < levels.length; i += 1) {
  for (const seats of SEAT_COUNTS) {
    const r = evaluateTable(levels[i]!.agent, field(levels[i - 1]!.agent, seats), SEED, DEALS);
    console.log(`| ${levels[i]!.id} vs ${levels[i - 1]!.id} | ${seats} | ${fmt(r.meanChipsPerHand)} | ${range(r.confidence95ChipsPerHand)} | ${verdict(r.confidence95ChipsPerHand)} |`);
  }
}

console.log("\n## 2. Mixed table: each level against the other levels, in turn as the field");
console.log("Score = mean over the six fields of chips per hand; wins/losses count fields with the 95% range above/below zero.");
console.log("| Level | Seats | Score | Wins | Losses |\n|---|---|---|---|---|");
for (const seats of SEAT_COUNTS) {
  for (const level of levels) {
    const results = levels.filter((other) => other !== level)
      .map((other) => evaluateTable(level.agent, field(other.agent, seats), SEED, DEALS));
    const score = results.reduce((sum, r) => sum + r.meanChipsPerHand, 0) / results.length;
    const wins = results.filter((r) => r.confidence95ChipsPerHand[0] > 0).length;
    const losses = results.filter((r) => r.confidence95ChipsPerHand[1] < 0).length;
    console.log(`| ${level.id} | ${seats} | ${fmt(score)} | ${wins} | ${losses} |`);
  }
}

console.log("\n## 3. The Reader's gain over the plain Thinker (paired, same deals and field)");
console.log("| Field | Seats | Gain per hand | 95% range | Result |\n|---|---|---|---|---|");
const pick = (choose: (actions: readonly Action[]) => Action): Agent => ({ state, playerIndex, rngState }) =>
  ({ action: choose(legalActions(state, playerIndex)), rngState });
const first = (actions: readonly Action[], ...types: Action["type"][]) =>
  types.map((type) => actions.find((action) => action.type === type)).find(Boolean) ?? actions[0]!;
const opponents = {
  "folds to most bets": createHeuristicAgent({ callThreshold: 0.6, raiseThreshold: 0.75, bluffFrequency: 0 }),
  "never folds": pick((actions) => first(actions, "check", "call")),
  "raises almost everything": createHeuristicAgent({ callThreshold: 0.1, raiseThreshold: 0.2, bluffFrequency: 0.4 })
};
const profile: Profile = { hands: 40, ready: true, vpip: 0.7, pfr: 0.2, betsFaced: 30, foldToBet: 0.8 };
const reader = createSearchAgent(readerSettings(profile));
const thinker = createSearchAgent(defaultSearchSettings);
for (const [name, opponent] of Object.entries(opponents)) {
  for (const seats of SEAT_COUNTS) {
    const r = compareOnTable(reader, thinker, field(opponent, seats), SEED, DEALS);
    console.log(`| ${name} | ${seats} | ${fmt(r.meanGainPerHand)} | ${range(r.confidence95GainPerHand)} | ${verdict(r.confidence95GainPerHand)} |`);
  }
}
