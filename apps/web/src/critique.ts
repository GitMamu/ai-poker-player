import { simulateEquity, type Agent, type BotReason } from "@ai-poker/agents";
import {
  applyAction, cardLabel, createHeadsUpGame, dealNextStreet, event, hashSeed, isBettingRoundComplete, mulberry32,
  type Action, type GameEvent, type Street
} from "@ai-poker/poker-engine";
import { readReason } from "./botReason.js";
import { coachDecision, type CoachedDecision } from "./coach.js";
import { reviewHand } from "./review.js";

/**
 * Self-critique (roadmap 2.4): a bot plays seeded heads-up hands, and every one of its decisions is judged
 * with the coach's own rules (coach.ts), the same ones that judge your play. Nothing new decides what a
 * mistake is. Each deal is played twice with the seats swapped, so both seats are reviewed on the same cards.
 *
 * Equity is the bot's share of the pot from its own cards and the board against random hands, as the
 * coach uses, worked out with the fast seeded simulator (simulateEquity, which ranks hands exactly like the
 * engine). Flagged mistakes come out as plain, versioned records, ready to be training data later
 * (roadmap 4.5).
 */

export const CRITIQUE_ITERATIONS = 1_000;
export const CRITIQUE_RECORD_VERSION = 1;

export type MistakeKind = "bad-call" | "bad-fold" | "free-fold";

/** One flagged mistake, as a training record. Cards are written like "AS" or "TD". */
export type MistakeRecord = Readonly<{
  version: number;
  kind: MistakeKind;
  bot: string;
  opponent: string;
  /** The deal's seed and the bot's seat, so the hand can be dealt again. */
  dealSeed: number;
  seat: number;
  street: Street;
  hole: readonly string[];
  board: readonly string[];
  pot: number;
  toCall: number;
  opponents: number;
  action: Action;
  /** The move the coach's rule prefers. */
  better: Action["type"];
  equity: number;
  needed: number;
  chipsLost: number;
  /** The bot's own reason, when it recorded one (see botReason.ts). */
  reason?: BotReason;
}>;

export type CritiqueReport = Readonly<{
  hands: number;
  decisions: number;
  mistakes: number;
  chipsLost: number;
  byKind: Readonly<Record<MistakeKind, number>>;
  byStreet: Readonly<Record<Street, Readonly<{ decisions: number; mistakes: number }>>>;
  /** Every flagged mistake, the most expensive first. */
  records: readonly MistakeRecord[];
}>;

const STREETS: readonly Street[] = ["preflop", "flop", "turn", "river"];

/** Plays one heads-up hand with the bot in `seat`, recorded like the app records it (reasons included). */
function playHand(bot: Agent, opponent: Agent, dealSeed: number, seat: number): GameEvent[] {
  const events: GameEvent[] = [event("hand-started", { seed: dealSeed, seatCount: 2 })];
  let state = createHeadsUpGame(dealSeed);
  const rng = [hashSeed(dealSeed, `critique/seat0/${seat}`), hashSeed(dealSeed, `critique/seat1/${seat}`)];
  while (state.street !== "showdown") {
    const player = state.currentPlayer;
    const decision = (player === seat ? bot : opponent)({ state, playerIndex: player, rngState: rng[player]! });
    rng[player] = decision.rngState;
    events.push(event("action", {
      playerId: state.players[player]!.id, actor: "bot", action: decision.action, ...(decision.reason ? { reason: decision.reason } : {})
    }));
    state = applyAction(state, decision.action);
    if (state.street !== "showdown" && isBettingRoundComplete(state)) {
      const before = state.street;
      state = dealNextStreet(state);
      if (state.street !== before) events.push(event("street-dealt", { street: state.street }));
    }
  }
  return events;
}

function kindOf(coached: CoachedDecision): MistakeKind {
  if (coached.freeFold) return "free-fold";
  return coached.decision.action.type === "fold" ? "bad-fold" : "bad-call";
}

const BETTER: Readonly<Record<MistakeKind, Action["type"]>> = { "bad-call": "fold", "bad-fold": "call", "free-fold": "check" };

export function critiqueBot(bot: Agent, botId: string, opponent: Agent, opponentId: string, deals: number, seed: number, iterations = CRITIQUE_ITERATIONS): CritiqueReport {
  const byKind: Record<MistakeKind, number> = { "bad-call": 0, "bad-fold": 0, "free-fold": 0 };
  const byStreet = Object.fromEntries(STREETS.map((street) => [street, { decisions: 0, mistakes: 0 }])) as Record<Street, { decisions: number; mistakes: number }>;
  const records: MistakeRecord[] = [];
  let decisions = 0;
  let chipsLost = 0;
  for (let deal = 0; deal < deals; deal += 1) {
    const dealSeed = hashSeed(seed, `critique/deal/${deal}`);
    for (const seat of [0, 1]) {
      const events = playHand(bot, opponent, dealSeed, seat);
      const mine = reviewHand(events).filter((decision) => decision.playerIndex === seat);
      mine.forEach((decision, index) => {
        const random = mulberry32(hashSeed(dealSeed, `critique/equity/${seat}/${index}`));
        const equity = simulateEquity(decision.holeCards, decision.board, decision.opponents, iterations, random);
        const coached = coachDecision(decision, equity);
        decisions += 1;
        byStreet[decision.street].decisions += 1;
        if (coached.verdict !== "mistake") return;
        const kind = kindOf(coached);
        byKind[kind] += 1;
        byStreet[decision.street].mistakes += 1;
        chipsLost += coached.chipsLost;
        const reason = readReason(events[decision.eventIndex]!.payload);
        records.push({
          version: CRITIQUE_RECORD_VERSION, kind, bot: botId, opponent: opponentId, dealSeed, seat, street: decision.street,
          hole: decision.holeCards.map(cardLabel), board: decision.board.map(cardLabel), pot: decision.pot, toCall: decision.toCall,
          opponents: decision.opponents, action: decision.action, better: BETTER[kind], equity, needed: coached.needed,
          chipsLost: coached.chipsLost, ...(reason ? { reason } : {})
        });
      });
    }
  }
  records.sort((a, b) => b.chipsLost - a.chipsLost);
  return { hands: deals * 2, decisions, mistakes: records.length, chipsLost, byKind, byStreet, records };
}

/** The records as JSON Lines: one record per line, the usual format for training data. */
export function toJsonLines(records: readonly MistakeRecord[]): string {
  return records.map((record) => JSON.stringify(record)).join("\n") + (records.length ? "\n" : "");
}
