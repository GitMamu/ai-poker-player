import { useEffect, useMemo, useRef, useState } from "react";
import { checkOrCallAgent } from "@ai-poker/agents/baseline";
import type { SimulationBenchmark } from "@ai-poker/agents";
import { explainDecision } from "@ai-poker/explanations";
import {
  applyAction,
  buildSidePots,
  cardLabel,
  createMultiwayGame,
  dealNextStreet,
  deserializeEvents,
  event,
  isBettingRoundComplete,
  legalActions,
  serializeEvents,
  settleSidePots,
  showdown,
  type Action,
  type GameEvent,
  type GameState,
  type Settlement
} from "@ai-poker/poker-engine";
import { replayEvents } from "./replay.js";
import "./styles.css";

export function App() {
  const [seed, setSeed] = useState(42);
  const [seedInput, setSeedInput] = useState("42");
  const [seedError, setSeedError] = useState(false);
  const [seatCount, setSeatCount] = useState(2);
  const [botEnabled, setBotEnabled] = useState(true);
  const [replayMode, setReplayMode] = useState(false);
  const [explanationsEnabled, setExplanationsEnabled] = useState(false);
  const [latestExplanation, setLatestExplanation] = useState<string | null>(null);
  const [botRngState, setBotRngState] = useState(42);
  const initialGame = useMemo(() => createMultiwayGame(seed, seatCount), [seed, seatCount]);
  const [game, setGame] = useState<GameState>(initialGame);
  const [history, setHistory] = useState<GameEvent[]>([
    event("hand-started", { seed, seatCount })
  ]);
  const [eventJson, setEventJson] = useState("");
  const [replayError, setReplayError] = useState<string | null>(null);
  const [settlement, setSettlement] = useState<Settlement | null>(null);
  const [benchmark, setBenchmark] = useState<SimulationBenchmark | null>(null);
  const [benchmarkError, setBenchmarkError] = useState<string | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const stopBenchmark = () => {
    workerRef.current?.terminate();
    workerRef.current = null;
  };
  useEffect(() => () => {
    workerRef.current?.terminate();
    workerRef.current = null;
  }, []);
  const reset = (nextSeed: number, nextSeatCount = seatCount) => {
    stopBenchmark();
    setSeed(nextSeed);
    setSeedInput(String(nextSeed));
    setSeedError(false);
    setSeatCount(nextSeatCount);
    setGame(createMultiwayGame(nextSeed, nextSeatCount));
    setHistory([event("hand-started", { seed: nextSeed, seatCount: nextSeatCount })]);
    setEventJson("");
    setReplayError(null);
    setBotRngState(nextSeed);
    setSettlement(null);
    setBenchmark(null);
    setBenchmarkError(null);
    setLatestExplanation(null);
    setReplayMode(false);
  };
  const actions = legalActions(game);
  const runBenchmark = () => {
    stopBenchmark();
    setBenchmark(null);
    setBenchmarkError(null);
    let worker: Worker;
    try {
      worker = new Worker(new URL("./simulation.worker.ts", import.meta.url), { type: "module" });
    } catch (error) {
      setBenchmarkError(`Benchmark failed to start: ${error instanceof Error ? error.message : "Unknown error"}`);
      return;
    }
    workerRef.current = worker;
    worker.onmessage = (message: MessageEvent<SimulationBenchmark>) => {
      if (workerRef.current !== worker) return;
      setBenchmark(message.data);
      stopBenchmark();
    };
    worker.onerror = (error) => {
      if (workerRef.current !== worker) return;
      setBenchmarkError(`Benchmark failed: ${error.message || "Worker error"}`);
      stopBenchmark();
    };
    worker.onmessageerror = () => {
      if (workerRef.current !== worker) return;
      setBenchmarkError("Benchmark failed: could not read the worker response");
      stopBenchmark();
    };
    try {
      worker.postMessage({ deals: 5_000, seed });
    } catch (error) {
      setBenchmarkError(`Benchmark failed to start: ${error instanceof Error ? error.message : "Unknown error"}`);
      stopBenchmark();
    }
  };
  const exportEvents = () => {
    setEventJson(serializeEvents(history));
    setReplayError(null);
  };
  const importEvents = () => {
    try {
      const imported = [...deserializeEvents(eventJson).events];
      const replayed = replayEvents(imported);
      const started = imported[0];
      if (!started || !isHandStartedPayload(started.payload)) throw new Error("Replay is missing its hand seed");
      stopBenchmark();
      setSeed(started.payload.seed);
      setSeedInput(String(started.payload.seed));
      setSeedError(false);
      setSeatCount(started.payload.seatCount);
      setGame(replayed.game);
      setSettlement(replayed.settlement);
      setHistory(imported);
      setBotRngState(started.payload.seed);
      setBenchmark(null);
      setBenchmarkError(null);
      setLatestExplanation(null);
      setReplayMode(true);
      setReplayError(null);
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Unknown error";
      setReplayError(`Invalid replay: ${detail}`);
    }
  };
  const choose = (action: Action) => {
    setReplayMode(false);
    if (explanationsEnabled) {
      setLatestExplanation(explainDecision({
        playerId: game.players[game.currentPlayer].id,
        street: game.street,
        pot: game.pot,
        toCall: Math.max(0, game.currentBet - game.players[game.currentPlayer].streetCommitted),
        decision: { action: action.type }
      }));
    }
    setGame(applyAction(game, action));
    setHistory((entries) => [...entries, event("action", {
      playerId: game.players[game.currentPlayer].id,
      action
    }, entries[0]!.eventSchemaVersion)]);
  };
  useEffect(() => {
    if (replayMode || !botEnabled || game.currentPlayer === 0 || game.street === "showdown" ||
      settlement || isBettingRoundComplete(game)) return;
    const playerIndex = game.currentPlayer;
    const decision = checkOrCallAgent({ state: game, playerIndex, rngState: botRngState });
    if (explanationsEnabled) {
      setLatestExplanation(explainDecision({
        playerId: game.players[playerIndex].id,
        street: game.street,
        pot: game.pot,
        toCall: Math.max(0, game.currentBet - game.players[playerIndex].streetCommitted),
        decision: { action: decision.action.type }
      }));
    }
    setGame((current) => applyAction(current, decision.action));
    setBotRngState(decision.rngState);
    setHistory((entries) => [...entries, event("action", {
      playerId: game.players[playerIndex].id,
      actor: "bot",
      action: decision.action
    }, entries[0]!.eventSchemaVersion)]);
  }, [botEnabled, botRngState, explanationsEnabled, game, replayMode, settlement]);

  useEffect(() => {
    if (replayMode || settlement || game.street === "showdown" || !isBettingRoundComplete(game)) return;
    const next = dealNextStreet(game);
    setGame(next);
    if (next.street !== game.street) {
      setHistory((entries) => [...entries, event("street-dealt", { street: next.street }, entries[0]!.eventSchemaVersion)]);
    }

  }, [game, replayMode, settlement]);

  useEffect(() => {
    if (settlement || game.street !== "showdown") return;
    const winners = showdown(game);
    const pots = buildSidePots(game.players.map((player) => ({
      amount: player.committed,
      folded: player.folded
    })));
    const winnersByPot = pots.map((pot) => showdown(game, pot.eligiblePlayers));
    const result = settleSidePots(
      game.players.map((player) => ({ amount: player.committed, folded: player.folded })),
      winnersByPot,
      game.button,
      history[0]?.eventSchemaVersion === 1 ? "button-inclusive" : "left-of-button"
    );
    setGame((current) => ({
      ...current,
      players: current.players.map((player, index) => ({
        ...player,
        stack: player.stack + (result.payouts[index] ?? 0)
      }))
    }));
    setSettlement(result);
    if (!replayMode) {
      setHistory((entries) => [...entries, event("settled", { winners, payouts: result.payouts }, entries[0]!.eventSchemaVersion)]);
    }
  }, [game, history, replayMode, settlement]);

  return (
    <main className="page">
      <header>
        <p className="eyebrow">AI Poker Player · foundation</p>
        <h1>Learn poker by watching the state change.</h1>
        <p className="intro">This first table is deterministic: the same seed creates the same cards and legal actions.</p>
      </header>
      <section className="table" aria-label="Poker table">
        {game.players.map((player, index) => (
          <div className={`seat seat-${index}`} key={player.id}>
            <strong>{player.id}{index === game.button ? " · button" : ""}</strong>
            <span>
              {player.stack} chips · committed {player.committed}
              {player.folded ? " · folded" : player.stack === 0 ? " · all-in" : ""}
            </span>
            <div className="cards">{player.holeCards.map((card) => <span className="card" key={cardLabel(card)}>{cardLabel(card)}</span>)}</div>
          </div>
        ))}
        <div className="center">
          <span className="street">{game.street}</span>
          <strong className="pot">Pot {game.pot}</strong>
          <div className="board">{game.board.length === 0 ? "No community cards yet" : game.board.map(cardLabel).join(" · ")}</div>
        </div>
      </section>
      <section className="controls">
        <label>
          Replay seed
          <input type="number" value={seedInput} aria-invalid={seedError}
            aria-describedby={seedError ? "seed-error" : undefined} onChange={(event) => {
              const value = event.target.value;
              setSeedInput(value);
              const nextSeed = Number(value);
              if (!value || !Number.isSafeInteger(nextSeed)) {
                setSeedError(true);
                return;
              }
              reset(nextSeed);
            }} />
        </label>
        {seedError && <p id="seed-error" role="alert">Enter a whole number within JavaScript's safe integer range.</p>}
        <label>
          Seats
          <select value={seatCount} onChange={(event) => reset(seed, Number(event.target.value))}>
            {[2, 3, 4, 5, 6, 7, 8].map((count) => <option key={count} value={count}>{count}</option>)}
          </select>
        </label>
        <label className="checkbox">
          <input type="checkbox" checked={botEnabled} onChange={(event) => setBotEnabled(event.target.checked)} />
          Bot seat
        </label>
        <label className="checkbox">
          <input type="checkbox" checked={explanationsEnabled} onChange={(event) => {
            setExplanationsEnabled(event.target.checked);
            if (!event.target.checked) setLatestExplanation(null);
          }} />
          Explain decisions
        </label>
        <button className="secondary" onClick={runBenchmark}>Run 10,000-mirrored-hand worker benchmark</button>
        <div>
          {game.street === "showdown"
            ? <p>Hand complete</p>
            : <p>Current player: <strong>{game.players[game.currentPlayer].id}</strong></p>}
          <p>Legal actions:</p>
          <div className="action-row">
            {actions.map((action) => (
              <button disabled={(botEnabled && game.currentPlayer !== 0) || Boolean(settlement)} key={`${action.type}-${action.amount ?? ""}`} onClick={() => choose(action)}>
                {action.type}{action.amount === undefined ? "" : ` ${action.amount}`}
              </button>
            ))}
          </div>
          {game.street !== "showdown" && <p className="hint">The next street is dealt automatically when the betting round is complete.</p>}
          <button className="secondary" onClick={() => reset(seed)}>Reset hand</button>
        </div>
      </section>
      {benchmark && (
        <section className="history" aria-label="Browser benchmark">
          <h2>Browser benchmark</h2>
          <p>Seed: {benchmark.seed}</p>
          <p>{benchmark.mirroredHands.toLocaleString()} mirrored hands from {benchmark.deals.toLocaleString()} distinct deals in {benchmark.elapsedMs.toFixed(1)} ms ({Math.round(benchmark.mirroredHandsPerSecond).toLocaleString()} mirrored hands/sec).</p>
          <p>{benchmark.meetsTarget ? "Meets" : "Does not meet"} the configured throughput target of {benchmark.targetMirroredHandsPerSecond.toLocaleString()} mirrored hands/sec.</p>
        </section>
      )}
      {benchmarkError && <p role="alert">{benchmarkError}</p>}
      {replayMode && game.street !== "showdown" && (
        <div className="hint">
          <p>Replay mode is paused at the imported state.</p>
          <button className="secondary" onClick={() => setReplayMode(false)}>Resume live play</button>
        </div>
      )}
      {explanationsEnabled && latestExplanation && (
        <section className="history" aria-label="Decision explanation">
          <h2>Decision explanation</h2>
          <p>{latestExplanation}</p>
          <p className="hint">Template explanation only; it cannot change the game state.</p>
        </section>
      )}
      {settlement && (
        <section className="history" aria-label="Settlement">
          <h2>Settlement</h2>
          <p>Winners: {showdown(game).map((index) => game.players[index].id).join(", ") || "none"}</p>
          <p>Side pots: {settlement.pots.map((pot, index) => `Pot ${index + 1}: ${pot.amount} chips`).join(" · ")}</p>
          <p>Payouts: {settlement.payouts.map((amount, index) => `${game.players[index].id} ${amount}`).join(" · ")}</p>
        </section>
      )}
      <section className="history" aria-label="Hand history">
        <h2>Hand history</h2>
        {history.length === 0 ? <p>No actions yet. Choose a legal action to start the replay.</p> : (
          <ol>{history.map((entry, index) => <li key={`${entry.type}-${index}`}><code>{JSON.stringify(entry)}</code></li>)}</ol>
        )}
      </section>
      <section className="history" aria-label="Replay event JSON">
        <h2>Replay event JSON</h2>
        <p>Export the current event stream, or paste a version 1 stream to restore the visible history.</p>
        <textarea value={eventJson} onChange={(input) => {
          setEventJson(input.target.value);
          setReplayError(null);
        }} rows={5} aria-label="Replay event JSON" aria-invalid={Boolean(replayError)} aria-describedby={replayError ? "replay-error" : undefined} />
        {replayError && <p id="replay-error" role="alert">{replayError}</p>}
        <div className="action-row">
          <button className="secondary" onClick={exportEvents}>Export events</button>
          <button className="secondary" onClick={importEvents}>Import events</button>
        </div>
      </section>
    </main>
  );
}

function isHandStartedPayload(payload: unknown): payload is { seed: number; seatCount: number } {
  if (!payload || typeof payload !== "object") return false;
  const value = payload as { seed?: unknown; seatCount?: unknown };
  const seed = value.seed;
  const seatCount = value.seatCount;
  return Number.isSafeInteger(seed) && Number.isInteger(seatCount)
    && (seatCount as number) >= 2 && (seatCount as number) <= 8;
}
