import { useState } from "react";
import { cardLabel, legalActions, type GameState } from "@ai-poker/poker-engine";
import { HAND_CATEGORIES, potOddsNeeded, type HelperInput } from "./odds.js";
import { useI18n } from "./i18n.js";
import { PlayingCard } from "./Table.js";
import { useOdds } from "./useOdds.js";

/** 12x12 pixel jester hat for the Joker card. */
const HAT = [
  "#..........#",
  "##........##",
  ".##..##..##.",
  ".###.##.###.",
  "..########..",
  "..########..",
  "...######...",
  "..########..",
  ".##########.",
  "............",
  "..#.#..#.#..",
  "............",
];
const HAT_PATH = HAT.flatMap((row, y) => [...row].map((cell, x) => cell === "#" ? `M${x} ${y}h1v1h-1z` : "")).join("");

function JokerArt() {
  return (
    <svg className="joker-hat" viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true">
      <path d={HAT_PATH} fill="currentColor" />
    </svg>
  );
}

/**
 * The Joker: a card on the left edge. Click it to open a helper that shows, for the player
 * whose cards you see, what the hand is now, what it may become by the river, the chance to
 * win against hidden hands, and the pot odds for a call. It never reads other players' cards.
 */
export function Helper({ game, viewer, seed }: Readonly<{ game: GameState; viewer: number; seed: number }>) {
  const t = useI18n();
  const [open, setOpen] = useState(false);
  const player = game.players[viewer];
  const opponents = game.players.filter((other, index) => index !== viewer && !other.folded).length;
  const handOver = game.street === "showdown";
  const usable = Boolean(player) && !player!.folded && !handOver && player!.holeCards.length === 2 && opponents > 0;
  const job = open && usable
    ? { kind: "helper" as const, input: { hole: player!.holeCards, board: game.board, opponents, seed } satisfies HelperInput }
    : null;
  const odds = useOdds(job);

  const pct = (value: number) => value > 0 && value < 0.001 ? `<${t.num(0.1, 1)}%` : `${t.num(value * 100, value < 0.1 ? 1 : 0)}%`;
  const call = !handOver && game.currentPlayer === viewer
    ? legalActions(game, viewer).find((action) => action.type === "call")
    : undefined;
  const canCheck = !handOver && game.currentPlayer === viewer && legalActions(game, viewer).some((action) => action.type === "check");
  const equity = odds ? odds.win + odds.tie : null;
  const need = call?.amount ? potOddsNeeded(game.pot, call.amount) : null;

  return (
    <>
      <button type="button" className={open ? "joker on" : "joker"} aria-expanded={open} aria-controls="helper-panel"
        aria-label={open ? t.helper.close : t.helper.open} title={t.helper.title} onClick={() => setOpen(!open)}>
        <span className="joker-corner" aria-hidden="true">★</span>
        <JokerArt />
        <span className="joker-word" aria-hidden="true">{t.helper.joker}</span>
      </button>

      {open && (
        <aside id="helper-panel" className="helper" aria-label={t.helper.title}>
          <header className="helper-head">
            <h2>{t.helper.title}</h2>
            <button type="button" className="secondary helper-close" onClick={() => setOpen(false)} aria-label={t.helper.close}>×</button>
          </header>

          {!player || player.holeCards.length < 2 ? <p>{t.helper.noCards}</p>
            : player.folded ? <p>{t.helper.folded}</p>
            : handOver ? <p>{t.helper.handOver}</p>
            : (
              <>
                <div className="helper-cards">
                  <div>
                    <h3>{t.helper.yourCards}</h3>
                    <div className="mini-row">{player.holeCards.map((card) => <PlayingCard card={card} key={cardLabel(card)} />)}</div>
                  </div>
                  {game.board.length > 0 && (
                    <div>
                      <h3>{t.helper.board}</h3>
                      <div className="mini-row">{game.board.map((card) => <PlayingCard card={card} key={cardLabel(card)} />)}</div>
                    </div>
                  )}
                </div>

                {!odds ? <p className="helper-wait">{t.helper.computing}</p> : (
                  <>
                    <p className="helper-now">{t.helper.rightNow} <strong>{t.handNames[odds.current]}</strong></p>

                    <div className="helper-win">
                      <span className="helper-label">{t.helper.winChance}</span>
                      <strong className="helper-big">{pct(equity!)}</strong>
                      <span className="helper-sub">{t.helper.vsOpponents(opponents)}{odds.tie >= 0.005 ? ` · ${t.helper.split(pct(odds.tie))}` : ""}</span>
                      <span className="meter" aria-hidden="true"><span style={{ width: `${equity! * 100}%` }} /></span>
                    </div>

                    {need !== null && call?.amount ? (
                      <div className={equity! >= need ? "helper-advice good" : "helper-advice bad"}>
                        <p>{t.helper.potOdds(t.num(call.amount), t.num(game.pot), pct(need))}</p>
                        <p><strong>{equity! >= need ? t.helper.goodCall : t.helper.badCall}</strong></p>
                      </div>
                    ) : canCheck ? <div className="helper-advice good"><p>{t.helper.freeCheck}</p></div> : null}

                    <h3>{t.helper.byRiver}</h3>
                    <ul className="helper-chances">
                      {[...HAND_CATEGORIES].reverse().filter((category) => odds.byRiver[category] > 0).map((category) => (
                        <li key={category} className={category === odds.current ? "now" : undefined}>
                          <span className="name">{t.handNames[category]}</span>
                          <span className="bar" aria-hidden="true"><span style={{ width: `${Math.max(2, odds.byRiver[category] * 100)}%` }} /></span>
                          <span className="value">{pct(odds.byRiver[category])}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="helper-note">{t.helper.note(t.num(odds.iterations))}</p>
                    <p className="helper-note">{t.helper.tableTip}</p>
                  </>
                )}
              </>
            )}
        </aside>
      )}
    </>
  );
}
