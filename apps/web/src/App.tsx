import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { SimulationBenchmark } from "@ai-poker/agents";
import type { EvolvedGenome } from "@ai-poker/evolution";
import { explainDecision } from "@ai-poker/explanations";
import {
  applyAction,
  buildSidePots,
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
import { BUILT_IN_BOTS, evolvedBot, type BotInfo, type BotRef } from "./bots.js";
import { randomSeed } from "./randomSeed.js";
import { replayEvents, type ReplayResult } from "./replay.js";
import { Table } from "./Table.js";
import { BotsTab } from "./tabs/BotsTab.js";
import { EvolveTab } from "./tabs/EvolveTab.js";
import { LearnTab } from "./tabs/LearnTab.js";
import { ReplayTab, type ReplaySpeed } from "./tabs/ReplayTab.js";
import "./styles.css";

const TABS = [
  { id: "play", label: "Spiel" },
  { id: "bots", label: "Bots" },
  { id: "learn", label: "Lernen" },
  { id: "evolve", label: "Zucht" },
  { id: "replay", label: "Replay" },
  { id: "dev", label: "Technik" }
] as const;
type TabId = (typeof TABS)[number]["id"];

export function App() {
  const [tab, setTab] = useState<TabId>("play");
  const [panelOpen, setPanelOpen] = useState(true);
  // A fresh random seed per page load; it stays visible and recorded, so the hand is replayable.
  const [startSeed] = useState(randomSeed);
  const [seed, setSeed] = useState(startSeed);
  const [seedInput, setSeedInput] = useState(String(startSeed));
  const [seedError, setSeedError] = useState(false);
  const [seatCount, setSeatCount] = useState(2);
  const [botEnabled, setBotEnabled] = useState(true);
  const [showAllCards, setShowAllCards] = useState(false);
  const [opponentId, setOpponentId] = useState("check-call");
  const [evolvedBots, setEvolvedBots] = useState<readonly BotInfo[]>([]);
  const [evolvedGenomes, setEvolvedGenomes] = useState<ReadonlyMap<string, EvolvedGenome>>(new Map());
  const [replayMode, setReplayMode] = useState(false);
  const [explanationsEnabled, setExplanationsEnabled] = useState(false);
  const [latestExplanation, setLatestExplanation] = useState<string | null>(null);
  const [botRngState, setBotRngState] = useState(startSeed);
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
  const [replayPosition, setReplayPosition] = useState(1);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [replaySpeed, setReplaySpeed] = useState<ReplaySpeed>(1);
  const workerRef = useRef<Worker | null>(null);
  const bots = useMemo(() => [...BUILT_IN_BOTS, ...evolvedBots], [evolvedBots]);
  const opponent = bots.find((bot) => bot.id === opponentId) ?? BUILT_IN_BOTS[0]!;
  const viewingReplay = tab === "replay";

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
  /** Deals a fresh hand from a new random seed; the seed is shown, so the hand stays reproducible. */
  const newHand = () => reset(randomSeed());
  const actions = legalActions(game);
  const runBenchmark = () => {
    stopBenchmark();
    setBenchmark(null);
    setBenchmarkError(null);
    let worker: Worker;
    try {
      worker = new Worker(new URL("./simulation.worker.ts", import.meta.url), { type: "module" });
    } catch (error) {
      setBenchmarkError(`Tempo-Test konnte nicht starten: ${error instanceof Error ? error.message : "Unbekannter Fehler"}`);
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
      setBenchmarkError(`Tempo-Test fehlgeschlagen: ${error.message || "Hintergrund-Fehler"}`);
      stopBenchmark();
    };
    worker.onmessageerror = () => {
      if (workerRef.current !== worker) return;
      setBenchmarkError("Tempo-Test fehlgeschlagen: Antwort nicht lesbar");
      stopBenchmark();
    };
    try {
      worker.postMessage({ deals: 5_000, seed });
    } catch (error) {
      setBenchmarkError(`Tempo-Test konnte nicht starten: ${error instanceof Error ? error.message : "Unbekannter Fehler"}`);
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
      setReplayError(`Text ungültig: ${detail}`);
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
    // Bots wait while the Replay tab is open so the live hand does not move underneath it.
    if (replayMode || viewingReplay || !botEnabled || game.currentPlayer === 0 || game.street === "showdown" ||
      settlement || isBettingRoundComplete(game)) return;
    const playerIndex = game.currentPlayer;
    const decision = opponent.agent({ state: game, playerIndex, rngState: botRngState });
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
  }, [botEnabled, botRngState, explanationsEnabled, game, opponent, replayMode, settlement, viewingReplay]);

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

  // Replay tab: a read-only view rebuilt from the first `replayPosition` events.
  const position = Math.min(Math.max(replayPosition, 1), history.length);
  const replayView = useMemo<ReplayResult | null>(() => {
    if (!viewingReplay) return null;
    try {
      return replayEvents(history.slice(0, position));
    } catch {
      return null;
    }
  }, [history, position, viewingReplay]);
  useEffect(() => {
    if (!viewingReplay || !replayPlaying) return;
    if (position >= history.length) {
      setReplayPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setReplayPosition(position + 1), 1000 / replaySpeed);
    return () => window.clearTimeout(timer);
  }, [history.length, position, replayPlaying, replaySpeed, viewingReplay]);

  const selectTab = (next: TabId) => {
    if (next === tab) return;
    setReplayPlaying(false);
    if (next === "replay") setReplayPosition(history.length);
    setTab(next);
  };
  const onTabKey = (keyEvent: KeyboardEvent<HTMLDivElement>) => {
    const offset = keyEvent.key === "ArrowRight" ? 1 : keyEvent.key === "ArrowLeft" ? -1 : 0;
    if (!offset) return;
    keyEvent.preventDefault();
    const index = TABS.findIndex((item) => item.id === tab);
    const next = TABS[(index + offset + TABS.length) % TABS.length]!.id;
    selectTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  };
  const toggleReplay = () => {
    if (replayPlaying) {
      setReplayPlaying(false);
      return;
    }
    if (position >= history.length) setReplayPosition(1);
    setReplayPlaying(true);
  };
  const playChampion = (champion: EvolvedGenome) => {
    const bot = evolvedBot(champion.id, champion.genome);
    setEvolvedBots((current) => [...current.filter((item) => item.id !== bot.id), bot]);
    setEvolvedGenomes((current) => new Map(current).set(champion.id, champion));
    setOpponentId(bot.id);
    setBotEnabled(true);
    selectTab("play");
  };
  const toRef = (id: string): BotRef => {
    const genome = evolvedGenomes.get(id)?.genome;
    return genome ? { id, genome } : { id };
  };

  const shownGame = replayView?.game ?? game;
  const shownHistory = viewingReplay ? history.slice(0, position) : history;
  const seatNames = shownGame.players.map((_, index) => !botEnabled ? `SEAT ${index}`
    : index === 0 ? "YOU" : opponent.label.toUpperCase());
  // You see your own cards (or, in pass-and-play, the cards of whoever is acting).
  // Others stay face down until a contested showdown. Replay and "Show all cards" reveal everything.
  const contested = shownGame.players.filter((player) => !player.folded).length > 1;
  const viewer = botEnabled ? 0 : shownGame.currentPlayer;
  const cardsVisible = shownGame.players.map((player, index) => showAllCards || viewingReplay || index === viewer ||
    (shownGame.street === "showdown" && contested && !player.folded));
  const yourTurn = game.street !== "showdown" && (!botEnabled || game.currentPlayer === 0);
  const seatLabel = (index: number) => `S${index} ${botEnabled ? (index === 0 ? "YOU" : opponent.label) : `SEAT ${index}`}`;

  return (
    <main className={panelOpen ? "app" : "app panel-closed"}>
      <div className="stage">
        <header className="masthead">
          <h1>AI Poker</h1>
          <p className="tagline">Insert coin · Texas Hold'em</p>
        </header>
        <Table game={shownGame} history={shownHistory} seatNames={seatNames} cardsVisible={cardsVisible}
          mode={viewingReplay ? "replay" : "live"} seed={seed} />

        {!viewingReplay && (
          <section className="controls play-bar" aria-label="Your actions">
            {game.street === "showdown"
              ? <p className="turn">Hand complete</p>
              : <p className="turn">Current player: <strong>{game.players[game.currentPlayer].id}</strong>{yourTurn ? " · your turn" : ""}</p>}
            <div className="action-row big-actions">
              {actions.map((action) => (
                <button className={`act act-${action.type}`} disabled={(botEnabled && game.currentPlayer !== 0) || Boolean(settlement)} key={`${action.type}-${action.amount ?? ""}`} onClick={() => choose(action)}>
                  {action.type}{action.amount === undefined ? "" : ` ${action.amount}`}
                </button>
              ))}
            </div>
            {game.street !== "showdown" && <p className="hint">Streets deal automatically.</p>}
            {replayMode && game.street !== "showdown" && (
              <div className="hint">
                <p>Replay mode is paused at the imported state.</p>
                <button className="secondary" onClick={() => setReplayMode(false)}>Resume live play</button>
              </div>
            )}
            <div className="action-row">
              <button className={settlement ? "next-hand" : "secondary"} onClick={newHand}>New hand</button>
              <button className="secondary" onClick={() => reset(seed)}>Reset hand</button>
            </div>
          </section>
        )}
        {settlement && !viewingReplay && (
          <section className="history result-banner" aria-label="Settlement">
            <h2>Result</h2>
            <p>Winner: {showdown(game).map(seatLabel).join(", ") || "none"}</p>
            <p>Payouts: {settlement.payouts.map((amount, index) => amount > 0 ? `${seatLabel(index)} +${amount}` : null).filter(Boolean).join(" · ")}</p>
          </section>
        )}
        {explanationsEnabled && latestExplanation && (
          <section className="history" aria-label="Decision explanation">
            <h2>Decision explanation</h2>
            <p>{latestExplanation}</p>
            <p className="note">Template explanation only; it cannot change the game state.</p>
          </section>
        )}
      </div>

      <aside className={panelOpen ? "side" : "side collapsed"} aria-label="Side panel">
        <button className="panel-toggle" aria-expanded={panelOpen} aria-controls="side-body"
          aria-label={panelOpen ? "Menü zuklappen" : "Menü öffnen"} onClick={() => setPanelOpen((open) => !open)}>
          {panelOpen ? "Zuklappen »" : "« Menü"}
        </button>
        <div id="side-body" hidden={!panelOpen}>
          <div className="tabs" role="tablist" aria-label="Modes" onKeyDown={onTabKey}>
            {TABS.map((item) => (
              <button key={item.id} id={`tab-${item.id}`} role="tab" type="button"
                aria-selected={tab === item.id} aria-controls={`panel-${item.id}`} tabIndex={tab === item.id ? 0 : -1}
                className={tab === item.id ? "tab on" : "tab"} onClick={() => selectTab(item.id)}>
                {item.label}
              </button>
            ))}
          </div>

          <TabPanel id="play" active={tab === "play"}>
            <div className="panel-stack">
              <section className="panel-section">
                <h2>Einstellungen</h2>
                <div className="field-grid">
                  <label className="field">
                    <span>Spieler</span>
                    <select value={seatCount} onChange={(event) => reset(seed, Number(event.target.value))}>
                      {[2, 3, 4, 5, 6, 7, 8].map((count) => <option key={count} value={count}>{count}</option>)}
                    </select>
                  </label>
                  <label className="field">
                    <span>Gegner</span>
                    <select value={opponent.id} disabled={!botEnabled} onChange={(event) => setOpponentId(event.target.value)}>
                      {bots.map((bot) => <option key={bot.id} value={bot.id}>{bot.label}</option>)}
                    </select>
                  </label>
                </div>
                <label className="checkbox">
                  <input type="checkbox" checked={botEnabled} onChange={(event) => setBotEnabled(event.target.checked)} />
                  Gegen den Computer spielen
                </label>
                <p className="note">
                  {botEnabled ? opponent.description : "Du spielst alle Plätze selbst. Man sieht nur die Karten von dem, der gerade dran ist."}
                </p>
                <button onClick={newHand}>Neue Hand</button>
              </section>
              <section className="panel-section">
                <h2>So geht's</h2>
                <ol className="steps">
                  <li>Wenn du dran bist, klickst du unter dem Tisch auf einen Knopf: <b>Fold</b> = aufgeben, <b>Check</b> = abwarten, <b>Call</b> = mitgehen, <b>Raise</b> = erhöhen.</li>
                  <li>Am Ende gewinnt, wer die besten 5 Karten hat. Oder wer als Letzter noch dabei ist.</li>
                  <li>Mit <b>Neue Hand</b> gibt es neue Karten.</li>
                </ol>
              </section>
            </div>
          </TabPanel>

          <TabPanel id="bots" active={tab === "bots"}>
            <BotsTab bots={bots} toRef={toRef} />
          </TabPanel>
          <TabPanel id="learn" active={tab === "learn"}>
            <LearnTab />
          </TabPanel>
          <TabPanel id="evolve" active={tab === "evolve"}>
            <EvolveTab onPlayChampion={playChampion} />
          </TabPanel>
          <TabPanel id="replay" active={tab === "replay"}>
            <ReplayTab history={history} position={position} playing={replayPlaying} speed={replaySpeed}
              onSeek={(next) => { setReplayPlaying(false); setReplayPosition(next); }}
              onTogglePlay={toggleReplay} onSpeed={setReplaySpeed} />
          </TabPanel>

          <TabPanel id="dev" active={tab === "dev"}>
            <div className="panel-stack">
              <section className="panel-section">
                <h2>Für Tüftler</h2>
                <label className="field">
                  <span>Startzahl der Hand (Seed)</span>
                  <input id="seed-input" type="number" value={seedInput} aria-invalid={seedError}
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
                {seedError && <p id="seed-error" role="alert">Bitte eine ganze Zahl eingeben. Die gleiche Zahl gibt immer die gleichen Karten.</p>}
                <label className="checkbox">
                  <input type="checkbox" checked={showAllCards} onChange={(event) => setShowAllCards(event.target.checked)} />
                  Alle Karten zeigen
                </label>
                <label className="checkbox">
                  <input type="checkbox" checked={explanationsEnabled} onChange={(event) => {
                    setExplanationsEnabled(event.target.checked);
                    if (!event.target.checked) setLatestExplanation(null);
                  }} />
                  Züge der Bots erklären
                </label>
                <button className="secondary" onClick={runBenchmark}>Tempo-Test: 10'000 Hände</button>
                {benchmark && (
                  <div className="result" aria-label="Browser benchmark">
                    <p>Seed: {benchmark.seed}</p>
                    <p>{benchmark.mirroredHands.toLocaleString()} Hände ({benchmark.deals.toLocaleString()} Austeilungen, je zweimal) in {benchmark.elapsedMs.toFixed(1)} ms. Das sind {Math.round(benchmark.mirroredHandsPerSecond).toLocaleString()} Hände pro Sekunde.</p>
                    <p>{benchmark.meetsTarget ? "Ziel erreicht" : "Ziel nicht erreicht"}: {benchmark.targetMirroredHandsPerSecond.toLocaleString()} Hände pro Sekunde.</p>
                  </div>
                )}
                {benchmarkError && <p role="alert">{benchmarkError}</p>}
              </section>
              <section className="panel-section" aria-label="Replay event JSON">
                <h2>Speichern / Laden</h2>
                <p className="note">Speichere diese Hand als Text. Oder füge so einen Text ein, um eine Hand zurückzuholen.</p>
                <textarea value={eventJson} onChange={(input) => {
                  setEventJson(input.target.value);
                  setReplayError(null);
                }} rows={5} aria-label="Replay event JSON" aria-invalid={Boolean(replayError)} aria-describedby={replayError ? "replay-error" : undefined} />
                {replayError && <p id="replay-error" role="alert">{replayError}</p>}
                <div className="action-row">
                  <button className="secondary" onClick={exportEvents}>Speichern</button>
                  <button className="secondary" onClick={importEvents}>Laden</button>
                </div>
              </section>
              {settlement && (
                <section className="panel-section" aria-label="Settlement details">
                  <h2>Auszahlung</h2>
                  <p className="note">Töpfe: {settlement.pots.map((pot, index) => `Topf ${index + 1}: ${pot.amount}`).join(" · ")}</p>
                  <p className="note">Gewinne: {settlement.payouts.map((amount, index) => `${game.players[index].id} ${amount}`).join(" · ")}</p>
                </section>
              )}
              <section className="panel-section history-log" aria-label="Hand history">
                <h2>Spielverlauf (Rohdaten)</h2>
                {history.length === 0 ? <p>Noch keine Züge.</p> : (
                  <ol>{history.map((entry, index) => <li key={`${entry.type}-${index}`}><code>{JSON.stringify(entry)}</code></li>)}</ol>
                )}
              </section>
            </div>
          </TabPanel>
        </div>
      </aside>
    </main>
  );
}

/** Panels stay mounted while hidden so results and running jobs survive tab switches. */
function TabPanel({ id, active, children }: Readonly<{ id: TabId; active: boolean; children: ReactNode }>) {
  return (
    <section role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} hidden={!active} className="tab-panel">
      {children}
    </section>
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
