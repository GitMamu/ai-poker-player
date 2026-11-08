import { cardLabel, type Card, type GameEvent, type GameState } from "@ai-poker/poker-engine";

const SUIT_SYMBOLS: Record<Card["suit"], string> = { clubs: "♣", diamonds: "♦", hearts: "♥", spades: "♠" };

export function PlayingCard({ card }: Readonly<{ card: Card }>) {
  const label = cardLabel(card);
  return (
    <span className="card" aria-label={label} title={label}>
      <b aria-hidden="true">{label.slice(0, -1)}</b>
      <span aria-hidden="true">{SUIT_SYMBOLS[card.suit]}</span>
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

/** Seats sit on an ellipse, starting at the bottom (you) and going clockwise. */
function seatPosition(index: number, count: number) {
  const angle = Math.PI / 2 + (index * 2 * Math.PI) / count;
  return { left: `${50 + 47 * Math.cos(angle)}%`, top: `${50 + 46 * Math.sin(angle)}%` };
}

export function HiddenCard() {
  return <span className="card back" role="img" aria-label="Hidden card" />;
}

export function Table({ game, history, seatNames, cardsVisible, mode, seed }: Readonly<{
  game: GameState;
  history: readonly GameEvent[];
  seatNames: readonly string[];
  /** Whether each seat's hole cards are face up for the viewer. */
  cardsVisible: readonly boolean[];
  mode: "live" | "replay";
  seed: number;
}>) {
  const actions = lastActions(history);
  const handOver = game.street === "showdown";
  return (
    <section className="table-area" aria-label="Poker table">
      <div className="hud">
        <span>{mode === "replay" ? "REPLAY" : "LIVE"}</span>
        <span>HAND {String(seed).padStart(6, "0")} · BLINDS {game.bigBlind / 2}/{game.bigBlind}</span>
        {game.street !== "preflop" && <span className="hud-street">{game.street}</span>}
      </div>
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
              <span>{player.stack.toLocaleString()} · in {player.committed}</span>
              <span className="seat-bar" aria-hidden="true" />
              <span className="seat-status">{status}</span>
            </div>
          );
        })}
        <div className="center">
          <div className="board" aria-label="Community cards">
            {game.board.length === 0
              ? <span className="board-empty">No community cards yet</span>
              : game.board.map((card) => <PlayingCard card={card} key={cardLabel(card)} />)}
          </div>
          <strong className="pot">Pot {game.pot.toLocaleString()}</strong>
          {game.street !== "preflop" && <span className="street">{game.street}</span>}
        </div>
      </div>
    </section>
  );
}
