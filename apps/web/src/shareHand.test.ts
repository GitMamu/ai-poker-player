import { describe, expect, it } from "vitest";
import { event, type Action, type GameEvent } from "@ai-poker/poker-engine";
import {
  MAX_SHARED_LENGTH, MAX_SHARED_MOVES, SHARE_PREFIX, ShareLinkError, decodeHand, encodeHand, readSharedHand, shareUrl, type ShareErrorCode
} from "./shareHand.js";
import { replayEvents } from "./replay.js";
import { checkOrCall, foldWhenPossible, playHand, raiseWhenPossible } from "./testHands.js";

const asVersion1 = (events: readonly GameEvent[]): GameEvent[] => events.map((entry) => ({ ...entry, eventSchemaVersion: 1 as const }));
const kinds = (events: readonly GameEvent[]) => events.map((entry) => entry.type);
const mixed = (actions: readonly Action[], turn: number) => (turn % 3 === 0 ? raiseWhenPossible(actions) : checkOrCall(actions));

describe("share a hand: what the link holds", () => {
  it("is short, and holds the seed, the seats and the moves in order", () => {
    const body = encodeHand(playHand(42, 2, checkOrCall));
    expect(body).toMatch(/^2\.[0-9a-z]+\.2\.[fkcr0-9b_]+$/);
    expect(body.split(".")[1]).toBe((42).toString(36));
    expect(body.split(".")[3]!.startsWith("c1_")).toBe(true);
    expect(body.length).toBeLessThan(80);
  });

  it("marks the moves the computer made", () => {
    const events = playHand(7, 3, checkOrCall, new Set([1, 2]));
    const moves = encodeHand(events).split(".")[3]!.split("_");
    const actors = events.filter((entry) => entry.type === "action").map((entry) => (entry.payload as { actor?: string }).actor);
    expect(moves.map((move) => move.endsWith("b"))).toEqual(actors.map((actor) => actor === "bot"));
    expect(moves.some((move) => move.endsWith("b"))).toBe(true);
    expect(moves.some((move) => !move.endsWith("b"))).toBe(true);
  });

  it("builds a full link for the page it is opened from, with the hand after the #", () => {
    const events = playHand(5, 2, foldWhenPossible);
    const url = shareUrl(events, { origin: "https://example.test", pathname: "/play/" });
    expect(url).toBe(`https://example.test/play/#hand=${encodeHand(events)}`);
  });

  it("refuses events that are not a hand", () => {
    expect(() => encodeHand([])).toThrow("seed and seat count");
    expect(() => encodeHand([event("action", { playerId: "x", action: { type: "fold" } })])).toThrow("seed and seat count");
    const events = playHand(3, 2, checkOrCall);
    const damaged = events.map((entry, index) => (index === 1 ? event("action", { playerId: "x", action: { type: "raise", amount: -4 } }) : entry));
    expect(() => encodeHand(damaged)).toThrow("not valid");
  });
});

describe("share a hand: the same hand comes back", () => {
  const cases: [string, number, number, Parameters<typeof playHand>[2]][] = [
    ["check and call down", 2, 11, checkOrCall],
    ["fold first", 2, 12, foldWhenPossible],
    ["raise whenever possible (all-ins and side pots)", 4, 13, raiseWhenPossible],
    ["a mix of raising and calling", 6, 14, mixed],
    ["eight players", 8, 15, mixed]
  ];

  it.each(cases)("%s", (_name, seats, firstSeed, chooser) => {
    for (let seed = firstSeed; seed < firstSeed + 25; seed += 1) {
      const original = playHand(seed, seats, chooser, new Set([1]));
      const decoded = decodeHand(encodeHand(original));
      expect(replayEvents(decoded), `seed ${seed}`).toEqual(replayEvents(original));
      expect(decoded.filter((entry) => entry.type === "action")).toEqual(original.filter((entry) => entry.type === "action"));
    }
  });

  it("gives a finished hand its street announcements in order and its result", () => {
    const decoded = decodeHand(encodeHand(playHand(21, 2, checkOrCall)));
    const streets = decoded.filter((entry) => entry.type === "street-dealt").map((entry) => (entry.payload as { street: string }).street);
    // The app announces the showdown too, so a shared hand carries the same announcements as one it played.
    expect(streets).toEqual(["flop", "turn", "river", "showdown"]);
    expect(kinds(decoded).at(-1)).toBe("settled");
    const { settlement } = replayEvents(decoded);
    expect((decoded.at(-1)!.payload as { payouts: number[] }).payouts).toEqual(settlement!.payouts);
  });

  it("announces every street of an all-in run-out", () => {
    for (let seed = 30; seed < 60; seed += 1) {
      const decoded = decodeHand(encodeHand(playHand(seed, 2, raiseWhenPossible)));
      const streets = decoded.filter((entry) => entry.type === "street-dealt").length;
      const folded = decoded.some((entry) => entry.type === "action" && (entry.payload as { action: Action }).action.type === "fold");
      if (!folded) expect(streets, `seed ${seed}`).toBe(4);
    }
  });

  it("leaves a hand that is not finished without a result", () => {
    const decoded = decodeHand(encodeHand(playHand(33, 2, checkOrCall).slice(0, 2)));
    expect(kinds(decoded)).toEqual(["hand-started", "action"]);
    expect(replayEvents(decoded).settlement).toBeNull();
    // Once the first betting round is over the next street is announced, but there is still no result.
    const later = decodeHand(encodeHand(playHand(33, 2, checkOrCall).slice(0, 3)));
    expect(kinds(later)).toEqual(["hand-started", "action", "action", "street-dealt"]);
    expect(replayEvents(later).settlement).toBeNull();
  });

  it("keeps the older rules for an older hand", () => {
    const original = asVersion1(playHand(44, 4, mixed));
    const decoded = decodeHand(encodeHand(original));
    expect(encodeHand(original).startsWith("1.")).toBe(true);
    expect(decoded.every((entry) => entry.eventSchemaVersion === 1)).toBe(true);
    expect(replayEvents(decoded)).toEqual(replayEvents(original));
  });

  it("keeps every seed apart from the negative marker, even one whose letters start like it", () => {
    // 23 is "n" in base 36: an earlier marker for negative seeds clashed with it.
    expect((23).toString(36)).toBe("n");
    for (const seed of [23, 24, -23, 35, 36, 1_000_000]) {
      const original = playHand(seed, 2, checkOrCall);
      expect(replayEvents(decodeHand(encodeHand(original))), `seed ${seed}`).toEqual(replayEvents(original));
      expect((decodeHand(encodeHand(original))[0]!.payload as { seed: number }).seed).toBe(seed);
    }
  });

  it("handles the smallest and largest seeds, and a negative one", () => {
    for (const seed of [0, 4_294_967_295, Number.MAX_SAFE_INTEGER, -5]) {
      const original = playHand(seed, 2, checkOrCall);
      expect(replayEvents(decodeHand(encodeHand(original))), `seed ${seed}`).toEqual(replayEvents(original));
    }
  });
});

describe("share a hand: a link from someone else is checked, not trusted", () => {
  const good = encodeHand(playHand(42, 2, checkOrCall));
  const [version, seed, seats, moves] = good.split(".") as [string, string, string, string];
  const rejects = (body: string, reason: string) => expect(() => decodeHand(body), body.slice(0, 40)).toThrow(reason);

  it("accepts the good link", () => {
    expect(() => decodeHand(good)).not.toThrow();
  });

  it("refuses the wrong shape, length or version", () => {
    rejects("", "wrong length");
    rejects("x".repeat(MAX_SHARED_LENGTH + 1), "wrong length");
    rejects("2.abc.2", "expected form");
    rejects("2.abc.2.k.extra", "expected form");
    rejects(`${version}.${seed}.${seats}.c1.5`, "expected form");
    rejects(`3.${seed}.${seats}.${moves}`, "version");
    rejects(`.${seed}.${seats}.${moves}`, "version");
  });

  it("refuses a bad seed or player count", () => {
    for (const bad of ["", "!!", "ZZ", "a b", "-", "--1", "1".repeat(12), "zzzzzzzzzzz"]) rejects(`${version}.${bad}.${seats}.${moves}`, "seed");
    for (const bad of ["1", "9", "0", "10", "x", "", "-2"]) rejects(`${version}.${seed}.${bad}.${moves}`, "number of players");
  });

  it("refuses moves that are not moves", () => {
    for (const bad of ["x", "c", "r", "k5", "f3", "c0x", "cc1", "c-1", "R3", "k_", "_k", "k__k", "c1234567890"]) {
      // After a legal first move (the button calls), so it is the shape of the move that is refused.
      rejects(`${version}.${seed}.${seats}.c1_${bad}`, "not valid");
    }
    rejects(`${version}.${seed}.${seats}._k`, "not valid");
  });

  it("refuses moves the rules do not allow", () => {
    rejects(`${version}.${seed}.${seats}.c99`, "not allowed by the rules");
    rejects(`${version}.${seed}.${seats}.r1`, "not allowed by the rules");
    // Checking is not allowed when there is a bet to call.
    rejects(`${version}.${seed}.${seats}.k`, "not allowed by the rules");
    // A fold ends a heads-up hand, so a move after it is one move too many.
    rejects(`${version}.${seed}.${seats}.f_k`, "more moves than the hand has");
  });

  it("refuses more moves than the hand has, and than the limit", () => {
    rejects(`${version}.${seed}.${seats}.${moves}_k_k_k`, "more moves than the hand has");
    rejects(`${version}.${seed}.${seats}.${Array.from({ length: MAX_SHARED_MOVES + 1 }, () => "k").join("_")}`, "too many moves");
  });

  it("refuses text that is not plain data, without running anything", () => {
    for (const bad of ["2.<script>alert(1)</script>.2.k", "2.1.2.k_javascript:alert(1)", "__proto__", "2.1.2.constructor", "2.1.2.toString"]) {
      expect(() => decodeHand(bad)).toThrow();
    }
  });
});

describe("share a hand: reading a page address", () => {
  it("finds nothing in other addresses", () => {
    for (const hash of ["", "#", "#top", "#hand", "#handy=2.1.2.k", "hand=2.1.2.k"]) expect(readSharedHand(hash)).toBeNull();
  });

  it("returns the hand for a good link, and the reason for a bad one", () => {
    const events = playHand(42, 2, checkOrCall);
    const found = readSharedHand(`#hand=${encodeHand(events)}`)!;
    expect("events" in found && replayEvents(found.events)).toEqual(replayEvents(events));
    expect(readSharedHand("#hand=2.zzz.9.k")).toEqual({ error: "the number of players is not valid", code: "players" });
    expect(readSharedHand("#hand=")).toEqual({ error: "the link has the wrong length", code: "length" });
  });

  it("starts every link with one prefix, which the page and the reader agree on", () => {
    expect(SHARE_PREFIX).toBe("#hand=");
    const events = playHand(42, 2, checkOrCall);
    expect(shareUrl(events, { origin: "https://example.test", pathname: "/" })).toContain(`/${SHARE_PREFIX}`);
    expect(readSharedHand(`${SHARE_PREFIX}${encodeHand(events)}`)).not.toBeNull();
  });
});

describe("share a hand: every reason has a code", () => {
  const code = (body: string): ShareErrorCode => {
    try {
      decodeHand(body);
    } catch (error) {
      if (error instanceof ShareLinkError) return error.code;
    }
    throw new Error(`not refused: ${body}`);
  };

  it("tells apart each way a link can be refused", () => {
    expect(code("")).toBe("length");
    expect(code("2.g.2")).toBe("form");
    expect(code("9.g.2.c1")).toBe("version");
    expect(code("2.!!.2.c1")).toBe("seed");
    expect(code("2.g.9.c1")).toBe("players");
    expect(code(`2.g.2.${Array.from({ length: MAX_SHARED_MOVES + 1 }, () => "k").join("_")}`)).toBe("tooManyMoves");
    expect(code("2.g.2.x")).toBe("move");
    expect(code("2.g.2.f_k")).toBe("moreMoves");
    expect(code("2.g.2.c99")).toBe("notAllowed");
  });

  it("reports a code for a link that is not a link at all", () => {
    expect(readSharedHand("#hand=%%%")).toMatchObject({ code: expect.any(String) });
  });
});

/**
 * Links are shared to be opened later. The link holds the seed, the seats and the moves, and the
 * engine's own settings (stack, blinds, the shuffle) are not in it. If one of those changes, these
 * real links stop dealing the cards they were shared with, and this test fails: change the link
 * format's version field then, so old links keep working under the old settings.
 */
describe("share a hand: old links keep their cards", () => {
  const cards = (events: GameEvent[]) => {
    const { game } = replayEvents(events);
    const show = (card: { rank: number; suit: string }) => `${card.rank}${card.suit[0]}`;
    return { hole: game.players.map((player) => player.holeCards.map(show)), board: game.board.map(show) };
  };

  it("deals a heads-up hand the same cards as when the link was made", () => {
    const events = decodeHand("2.182py2n.2.r3_c2b_kb_r2_c2b_kb_r2_c2b_kb_r2_c2b");
    expect(cards(events)).toEqual({ hole: [["12h", "14c"], ["14s", "3c"]], board: ["11d", "6h", "2d", "13d", "11s"] });
    const { game, settlement } = replayEvents(events);
    expect(game.players.map((player) => player.committed)).toEqual([10, 10]);
    expect(settlement!.payouts).toEqual([20, 0]);
    // Each seat started with 200 chips: the stacks only come out right with the same starting stack.
    expect(game.players.map((player) => player.stack)).toEqual([210, 190]);
  });

  it("deals a four-player all-in hand the same cards and the same payout", () => {
    const events = decodeHand("2.g.4.r4_r6_r7_c6_c4_c2_r2_r4_r6_c6_c4_c2_r2_r4_r6_c6_c4_c2_r2_r4_r6_c6_c4_c2");
    expect(cards(events)).toEqual({
      hole: [["7s", "2s"], ["8c", "10s"], ["6h", "11c"], ["11h", "12d"]],
      board: ["13s", "3s", "13c", "11s", "8d"]
    });
    const { game, settlement } = replayEvents(events);
    expect(game.players.map((player) => player.committed)).toEqual([26, 26, 26, 26]);
    expect(settlement!.payouts).toEqual([104, 0, 0, 0]);
    expect(game.players.map((player) => player.stack)).toEqual([278, 174, 174, 174]);
  });
});
