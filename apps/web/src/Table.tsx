import { cardLabel, type Card, type GameEvent, type GameState } from "@ai-poker/poker-engine";
import { useI18n } from "./i18n.js";
import { readLlmWords } from "./llm/llmMove.js";

/** 9x9 pixel bitmaps for the suits, drawn as crisp SVG squares. */
const SUIT_PIXELS: Record<Card["suit"], readonly string[]> = {
  hearts: [
    ".##...##.",
    "####.####",
    "#########",
    "#########",
    ".#######.",
    "..#####..",
    "...###...",
    "....#....",
    ".........",
  ],
  diamonds: [
    "....#....",
    "...###...",
    "..#####..",
    ".#######.",
    "#########",
    ".#######.",
    "..#####..",
    "...###...",
    "....#....",
  ],
  spades: [
    "....#....",
    "...###...",
    "..#####..",
    ".#######.",
    "#########",
    "#########",
    ".##.#.##.",
    "....#....",
    "..#####..",
  ],
  clubs: [
    "...###...",
    "..#####..",
    "..#####..",
    "##.###.##",
    "#########",
    "#########",
    "##..#..##",
    "....#....",
    "..#####..",
  ],
};

const SUIT_PATHS = Object.fromEntries(Object.entries(SUIT_PIXELS).map(([suit, rows]) => [suit,
  rows.flatMap((row, y) => [...row].map((cell, x) => cell === "#" ? `M${x} ${y}h1v1h-1z` : "")).join("")])) as Record<Card["suit"], string>;

export function SuitIcon({ suit, className }: Readonly<{ suit: Card["suit"]; className?: string }>) {
  return (
    <svg className={className} viewBox="0 0 9 9" shapeRendering="crispEdges" aria-hidden="true">
      <path d={SUIT_PATHS[suit]} fill="currentColor" />
    </svg>
  );
}

const COURT = new Set(["J", "Q", "K"]);

export function PlayingCard({ card }: Readonly<{ card: Card }>) {
  const label = cardLabel(card);
  const rank = label.slice(0, -1);
  const red = card.suit === "hearts" || card.suit === "diamonds";
  return (
    <span className={`card face ${red ? "red" : "black"}`} aria-label={label} title={label}>
      <span className="corner top" aria-hidden="true"><b>{rank}</b><SuitIcon suit={card.suit} /></span>
      {COURT.has(rank)
        ? <span className="court" aria-hidden="true"><b>{rank}</b><SuitIcon suit={card.suit} /></span>
        : <SuitIcon suit={card.suit} className="pip" />}
      <span className="corner bottom" aria-hidden="true"><b>{rank}</b><SuitIcon suit={card.suit} /></span>
    </span>
  );
}

/** Latest action text for each player id, read from the visible event history. */
export function lastActions(history: readonly GameEvent[]): ReadonlyMap<string, string> {
  const actions = new Map<string, string>();
  for (const entry of history) {
    if (entry.type !== "action" || !entry.payload || typeof entry.payload !== "object") continue;
    const payload = entry.payload as { playerId?: unknown; action?: { type?: unknown; amount?: unknown } };
    if (typeof payload.playerId !== "string" || typeof payload.action?.type !== "string") continue;
    actions.set(payload.playerId, typeof payload.action.amount === "number"
      ? `${payload.action.type} ${payload.action.amount}`
      : payload.action.type);
  }
  return actions;
}

/** The language model's latest table talk for each player id in the visible history (roadmap 5.3). */
export function lastTalk(history: readonly GameEvent[]): ReadonlyMap<string, string> {
  const talk = new Map<string, string>();
  for (const entry of history) {
    if (entry.type !== "action") continue;
    const playerId = (entry.payload as { playerId?: unknown } | null)?.playerId;
    const words = readLlmWords(entry.payload);
    if (typeof playerId === "string" && words?.talk) talk.set(playerId, words.talk);
  }
  return talk;
}

/** Seats sit on an ellipse, starting at the bottom (you) and going clockwise. */
function seatPosition(index: number, count: number) {
  const angle = Math.PI / 2 + (index * 2 * Math.PI) / count;
  const sin = Math.sin(angle);
  // Pull top seats up and bottom seats down so the panels hang off the rail, not over the board.
  return { left: `${50 + 47 * Math.cos(angle)}%`, top: `${50 + 46 * sin}%`, transform: `translate(-50%, ${-50 + 38 * sin}%)` };
}

export function HiddenCard() {
  const t = useI18n();
  return <span className="card back" role="img" aria-label={t.hiddenCard} />;
}

/** Seven-segment style counter: unused leading digits glow faintly, like an arcade LED. */
export function LedCounter({ value, digits = 5, tone = "amber" }: Readonly<{ value: number; digits?: number; tone?: "amber" | "red" }>) {
  const text = String(Math.max(0, Math.round(value)));
  const ghost = "8".repeat(Math.max(0, digits - text.length));
  return (
    <span className={`led led-${tone}`} aria-hidden="true">
      <span className="led-ghost">{ghost}</span>{text}
    </span>
  );
}

/** Colour tag for the latest action, like the CHECK / BET chips under each seat. */
function statusTone(status: string) {
  const verb = status.split(" ")[0];
  return ["fold", "check", "call", "bet", "raise", "all-in"].includes(verb) ? verb : "idle";
}

export function Table({ game, history, seatNames, cardsVisible, mode, winChances = null }: Readonly<{
  game: GameState;
  history: readonly GameEvent[];
  seatNames: readonly string[];
  /** Whether each seat's hole cards are face up for the viewer. */
  cardsVisible: readonly boolean[];
  mode: "live" | "replay";
  /** Each seat's chance to win from here, shown only when every live seat's cards are face up. */
  winChances?: readonly number[] | null;
}>) {
  const t = useI18n();
  const actions = lastActions(history);
  const talk = lastTalk(history);
  const handOver = game.street === "showdown";
  return (
    <section className="table-area" aria-label={t.pokerTable}>
      <div className="hud">
        <span className="hud-mode">{mode === "replay" ? t.replayMode : t.live}</span>
        {game.street !== "preflop" && <span className="hud-street">{game.street}</span>}
      </div>
      <div className="table-wrap">
      <div className="table">
        {game.players.map((player, index) => {
          const status = player.folded ? "fold" : player.stack === 0 && !handOver ? "all-in" : actions.get(player.id) ?? "—";
          const active = !handOver && index === game.currentPlayer;
          return (
            <div className={`seat seat-${index}${player.folded ? " folded" : ""}${active ? " active" : ""}`}
              key={player.id} style={seatPosition(index, game.players.length)}
              aria-current={active ? "true" : undefined}>
              <div className="cards">{player.holeCards.map((card) => cardsVisible[index]
                ? <PlayingCard card={card} key={cardLabel(card)} />
                : <HiddenCard key={cardLabel(card)} />)}</div>
              <strong>S{index} {seatNames[index]}{index === game.button ? " (D)" : ""}</strong>
              <span className="seat-stack">{t.num(player.stack)} · in {player.committed}</span>
              <span className="seat-bar" aria-hidden="true" />
              <span className={`seat-status tone-${statusTone(status)}`}>{status}</span>
              {talk.get(player.id) && <span className="seat-talk" aria-label={`${seatNames[index]}: ${talk.get(player.id)}`}>“{talk.get(player.id)}”</span>}
              {winChances && !player.folded && (
                <span className="seat-win" aria-label={`${t.num(winChances[index]! * 100, 0)}% ${t.seatWin}`}>
                  {t.num(winChances[index]! * 100, 0)}%
                </span>
              )}
            </div>
          );
        })}
        <div className="center">
          <div className="board" aria-label={t.communityCards}>
            {game.board.length === 0
              ? <span className="board-empty">{t.noCommunity}</span>
              : game.board.map((card) => <PlayingCard card={card} key={cardLabel(card)} />)}
            {Array.from({ length: game.board.length === 0 ? 0 : 5 - game.board.length }, (_, slot) =>
              <span className="card slot" aria-hidden="true" key={`slot-${slot}`} />)}
          </div>
          <strong className="pot" aria-label={`${t.pot} ${t.num(game.pot)}`}>
            <span className="pot-label">{t.pot}</span>
            <LedCounter value={game.pot} />
          </strong>
          {game.street !== "preflop" && <span className="street">{game.street}</span>}
        </div>
      </div>
      </div>
    </section>
  );
}
