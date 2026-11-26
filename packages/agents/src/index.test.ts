import { describe, expect, it } from "vitest";
import {
  aggressiveAgent,
  checkOrCallAgent,
  conservativeAgent,
  emptyTelemetry,
  probabilityAwareAgent,
  createHeuristicAgent,
  defaultHeuristicGenome,
  randomAgent,
  recordDecision,
  type Agent,
  type AgentOutput,
  type BotReason
} from "./index.js";
import { createHeadsUpGame, legalActions, mulberry32, type GameState, type Rank } from "@ai-poker/poker-engine";

describe("baseline agents", () => {
  it("return legal, deterministic actions for the same state and seed", () => {
    const state = createHeadsUpGame(12);
    for (const agent of [randomAgent, conservativeAgent, aggressiveAgent, probabilityAwareAgent]) {
      const first = agent({ state, playerIndex: 0, rngState: 99 });
      const second = agent({ state, playerIndex: 0, rngState: 99 });
      expect(first).toEqual(second);
      expect(legalActions(state)).toContainEqual(first.action);
    }
  });

  it("records action telemetry without mutating prior values", () => {
    const state = createHeadsUpGame(3);
    const action = aggressiveAgent({ state, playerIndex: 0, rngState: 1 }).action;
    const initial = emptyTelemetry();
    const next = recordDecision(initial, action);
    expect(initial.decisions).toBe(0);
    expect(next.decisions).toBe(1);
    expect(next[action.type === "fold" ? "folds" : action.type === "check" ? "checks" : action.type === "call" ? "calls" : "raises"]).toBe(1);
  });

  it("creates a deterministic parameterized heuristic agent", () => {
    const state = createHeadsUpGame(3);
    const agent = createHeuristicAgent(defaultHeuristicGenome);
    expect(agent({ state, playerIndex: 0, rngState: 10 })).toEqual(
      agent({ state, playerIndex: 0, rngState: 10 })
    );
  });

  it("rejects non-finite genome parameters", () => {
    for (const key of ["callThreshold", "raiseThreshold", "bluffFrequency"] as const) {
      expect(() => createHeuristicAgent({ ...defaultHeuristicGenome, [key]: NaN }))
        .toThrow("Heuristic genome values are invalid");
    }
  });
});

describe("bot reasons", () => {
  const bots: ReadonlyArray<readonly [string, Agent]> = [
    ["check-call", checkOrCallAgent],
    ["random", randomAgent],
    ["conservative", conservativeAgent],
    ["aggressive", aggressiveAgent],
    ["probability", probabilityAwareAgent],
    ["heuristic", createHeuristicAgent({ callThreshold: 0.4, raiseThreshold: 0.7, bluffFrequency: 0.3 })]
  ];
  /** Every bot at many deals and random-number states, so each rule branch is reached. */
  const cases: Array<{ name: string; state: GameState; rngState: number; output: AgentOutput; reason: BotReason }> = [];
  for (const [name, agent] of bots) {
    for (let seed = 1; seed <= 60; seed += 1) {
      const state = createHeadsUpGame(seed);
      const rngState = seed * 7919;
      const output = agent({ state, playerIndex: state.currentPlayer, rngState });
      cases.push({ name, state, rngState, output, reason: output.reason as BotReason });
    }
  }

  it("is given by every built-in bot, and is plain data that survives JSON", () => {
    for (const { name, reason } of cases) {
      expect(reason, name).toBeDefined();
      expect(JSON.parse(JSON.stringify(reason)), name).toEqual(reason);
    }
  });

  it("reaches every rule branch, so the checks below mean something", () => {
    const seen = new Set(cases.map(({ reason }) => reason.rule));
    for (const rule of ["check-call", "random", "strong", "bluff", "medium", "weak", "weak-facing-bet", "default"]) {
      expect(seen.has(rule as never), rule).toBe(true);
    }
  });

  it("names the rule that the bot's own thresholds say it took", () => {
    for (const { name, reason } of cases) {
      if (reason.strength === undefined || reason.raiseThreshold === undefined || reason.callThreshold === undefined) continue;
      if (name !== "probability" && name !== "heuristic") continue;
      const strong = reason.strength >= reason.raiseThreshold;
      const bluff = !strong && (reason.bluffRoll as number) < (reason.bluffFrequency as number);
      const expected = strong ? "strong" : bluff ? "bluff" : reason.strength >= reason.callThreshold ? "medium" : "weak";
      expect(reason.rule, `${name} strength ${reason.strength} roll ${reason.bluffRoll}`).toBe(expected);
    }
  });

  it("matches the move: the bot takes the move its rule asked for whenever that move is legal", () => {
    for (const { name, state, output, reason } of cases) {
      const legal = legalActions(state, state.currentPlayer).map((action) => action.type);
      // Calling when there is nothing to call is a check.
      const wanted = reason.wanted === "call" && !reason.facingBet ? "check" : reason.wanted;
      if (legal.includes(wanted)) expect(output.action.type, `${name} wanted ${reason.wanted}`).toBe(wanted);
      expect(legal, name).toContain(output.action.type);
    }
  });

  it("states a bet to answer only when checking was not possible", () => {
    for (const { name, state, reason } of cases) {
      const canCheck = legalActions(state, state.currentPlayer).some((action) => action.type === "check");
      expect(reason.facingBet, name).toBe(!canCheck);
    }
  });

  it("never depends on an opponent's hidden cards", () => {
    for (const [name, agent] of bots) {
      for (let seed = 1; seed <= 20; seed += 1) {
        const state = createHeadsUpGame(seed);
        const me = state.currentPlayer;
        const swapped: GameState = {
          ...state,
          players: state.players.map((player, index) => index === me ? player : { ...player, holeCards: [...player.holeCards].reverse().map((card) => ({ ...card, rank: (card.rank === 14 ? 2 : card.rank + 1) as Rank })) })
        };
        const before = agent({ state, playerIndex: me, rngState: seed });
        const after = agent({ state: swapped, playerIndex: me, rngState: seed });
        expect(after, `${name} seed ${seed}`).toEqual(before);
      }
    }
  });

  it("leaves the random-number stream alone: the next state is the same whatever the reason", () => {
    // Worked out here, apart from the agents, so a reason cannot quietly disturb later draws.
    const nextState = (rngState: number) => {
      const random = mulberry32(rngState);
      random();
      return Math.floor(random() * 0x1_0000_0000) >>> 0;
    };
    for (const { name, rngState, output } of cases) expect(output.rngState, name).toBe(nextState(rngState));
  });

  it("gives the same move, state and reason for the same input", () => {
    for (const [name, agent] of bots) {
      const state = createHeadsUpGame(5);
      const input = { state, playerIndex: state.currentPlayer, rngState: 321 };
      expect(agent(input), name).toEqual(agent(input));
    }
  });
});
