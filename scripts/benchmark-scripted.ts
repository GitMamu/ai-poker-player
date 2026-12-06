import { applyAction, buildSidePots, createMultiwayGame, dealNextStreet, hashSeed, isBettingRoundComplete, legalActions, mulberry32, settleSidePots, showdown } from "@ai-poker/poker-engine";

// The TypeScript side of ml/benchmark_engine.py (roadmap 3.2): the same scripted player and full settlement.
function play(seed: number, seats: number) {
  const random = mulberry32(hashSeed(seed, "actions"));
  let state = createMultiwayGame(seed, seats);
  while (state.street !== "showdown") {
    if (isBettingRoundComplete(state)) { state = dealNextStreet(state); continue; }
    const legal = legalActions(state);
    const others = legal.filter((action) => action.type !== "fold");
    state = applyAction(state, random() < 0.1 || others.length === 0 ? legal[0]! : others[Math.floor(random() * others.length)]!);
  }
  const contributions = state.players.map((player) => ({ amount: player.committed, folded: player.folded }));
  return settleSidePots(contributions, buildSidePots(contributions).map((pot) => showdown(state, pot.eligiblePlayers)), state.button).payouts;
}

const hands = Number(process.argv[2] ?? 20_000);
for (const seats of [2, 6]) {
  for (let seed = 1; seed <= 500; seed += 1) play(seed, seats); // warm up the JIT
  const start = performance.now();
  for (let seed = 1; seed <= hands; seed += 1) play(seed, seats);
  console.log(`typescript ${seats} seats: ${Math.round(hands / ((performance.now() - start) / 1000)).toLocaleString("en")} hands per second`);
}
