import { StrictMode, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { applyAction, cardLabel, createHeadsUpGame, dealNextStreet, legalActions, type Action, type GameState } from "@ai-poker/poker-engine";
import "./styles.css";

function App() {
  const [seed, setSeed] = useState(42);
  const initialGame = useMemo(() => createHeadsUpGame(seed), [seed]);
  const [game, setGame] = useState<GameState>(initialGame);
  const reset = (nextSeed: number) => {
    setSeed(nextSeed);
    setGame(createHeadsUpGame(nextSeed));
  };
  const actions = legalActions(game);
  const choose = (action: Action) => setGame(applyAction(game, action));
  const deal = () => setGame(dealNextStreet(game));

  return (
    <main className="page">
      <header>
        <p className="eyebrow">AI Poker Player · foundation</p>
        <h1>Learn poker by watching the state change.</h1>
        <p className="intro">This first table is deterministic: the same seed creates the same cards and legal actions.</p>
      </header>
      <section className="table" aria-label="Poker table">
        <div className="seat seat-top">
          <strong>{game.players[1].id}</strong>
          <span>{game.players[1].stack} chips</span>
          <div className="cards">{game.players[1].holeCards.map((card) => <span className="card" key={cardLabel(card)}>{cardLabel(card)}</span>)}</div>
        </div>
        <div className="center">
          <span className="street">{game.street}</span>
          <strong className="pot">Pot {game.pot}</strong>
          <div className="board">{game.board.length === 0 ? "No community cards yet" : game.board.map(cardLabel).join(" · ")}</div>
        </div>
        <div className="seat seat-bottom">
          <strong>{game.players[0].id}</strong>
          <span>{game.players[0].stack} chips</span>
          <div className="cards">{game.players[0].holeCards.map((card) => <span className="card" key={cardLabel(card)}>{cardLabel(card)}</span>)}</div>
        </div>
      </section>
      <section className="controls">
        <label>
          Replay seed
          <input type="number" value={seed} onChange={(event) => reset(Number(event.target.value) || 0)} />
        </label>
        <div>
          <p>Current player: <strong>{game.players[game.currentPlayer].id}</strong></p>
          <p>Legal actions:</p>
          <div className="action-row">
            {actions.map((action) => (
              <button key={`${action.type}-${action.amount ?? ""}`} onClick={() => choose(action)}>
                {action.type}{action.amount === undefined ? "" : ` ${action.amount}`}
              </button>
            ))}
          </div>
          {game.street !== "showdown" && <button className="secondary" onClick={deal}>Deal next street</button>}
          <button className="secondary" onClick={() => reset(seed)}>Reset hand</button>
        </div>
      </section>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode><App /></StrictMode>
);
