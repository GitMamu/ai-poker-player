import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { SimulationBenchmark } from "@ai-poker/agents";
import { defaultHeuristicGenome, type Agent } from "@ai-poker/agents";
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
import { ADAPTIVE_ID, BUILT_IN_BOTS, READER_ID, adaptiveBot, evolvedBot, readerBot, type BotInfo, type BotRef } from "./bots.js";
import { DIFFICULTY_LEVELS, levelForBot } from "./difficulty.js";
import { loadNetworkBot, NETWORK_ID, NETWORK_LISTING } from "./networkBot.js";
import { handHistory, llmMessages, moveFromAnswer } from "./llm/llmMove.js";
import { chatReply, coachAnswer, naturalExplanation } from "./llm/llmText.js";
import { explainFacts, type LastHand } from "./llm/tasks.js";
import { moveWords } from "./speedTest/prompt.js";
import { llmSupported, loadLlmPlayer, type LlmPlayer } from "./llm/llmPlayer.js";
import { GAME_MODEL } from "./speedTest/models.js";
import { I18nProvider, LANG_NAMES, LANGS, initialLang, makeI18n, saveLang, type Lang } from "./i18n.js";
import { randomSeed } from "./randomSeed.js";
import { replayEvents, type ReplayResult } from "./replay.js";
import { ARCHIVE_KEY, addHand, archiveHand, clearArchive, loadArchive, mergeArchives, saveArchive, withEquities, type ArchivedHand } from "./handArchive.js";
import { decisionAt, reviewHand } from "./review.js";
import { coachedHand } from "./handAnalysis.js";
import { MIN_PROFILE_HANDS, adaptGenome, buildProfile, findLeaks, readerSettings } from "./profile.js";
import { computeStats } from "./stats.js";
import { CoachPanel } from "./CoachPanel.js";
import { DAILY_KEY, DAILY_SEATS, addDailyResult, clearDaily, dailyChallenge, dateKey, loadDaily, mergeDailyResults, saveDaily, type DailyChallenge, type DailyResult } from "./daily.js";
import { DailySection } from "./DailySection.js";
import { SharePanel } from "./SharePanel.js";
import { coachDecision, type CoachedDecision } from "./coach.js";
import { TutorialSection } from "./TutorialSection.js";
import {
  LESSONS, LESSON_KEY, LESSON_SEATS, findLesson, lessonFacts, loadProgress, markLessonDone, mergeProgress, saveProgress, type Lesson, type LessonProgress
} from "./tutorial.js";
import type { BotSettings } from "./builder.js";
import {
  CUSTOM_KEY, addCustomBot, counterAbove, customBotInfo, deleteCustomBot, isCustomId, loadCustomBots, mergeCustomBots, saveCustomBots, updateCustomBot,
  type CustomBotsState
} from "./customBots.js";
import { SHARE_PREFIX, readSharedHand, shareUrl, type ShareErrorCode } from "./shareHand.js";
import { useCoachQueue } from "./useCoachQueue.js";
import { Helper } from "./Helper.js";
import { Table } from "./Table.js";
import { useOdds } from "./useOdds.js";
import { BotsTab } from "./tabs/BotsTab.js";
import { EvolveTab } from "./tabs/EvolveTab.js";
import { LearnTab } from "./tabs/LearnTab.js";
import { ReplayTab, type ReplaySpeed } from "./tabs/ReplayTab.js";
import { StatsTab } from "./tabs/StatsTab.js";
import "./styles.css";

const TABS = ["play", "bots", "learn", "evolve", "replay", "stats", "dev"] as const;
type TabId = (typeof TABS)[number];
/** ?tab=learn (from the city's FHMM) or ?tab=play (from its casino) opens that tab first. */
function tabFromUrl(): TabId | null {
  try {
    const t = new URLSearchParams(window.location.search).get("tab");
    return (TABS as readonly string[]).includes(t ?? "") ? (t as TabId) : null;
  } catch { return null; }
}


/** The language-model opponent's entry in the opponent list; its moves come from the worker, not from an agent. */
const LLM_ID = "llm";
const LLM_LISTING: BotInfo = {
  id: LLM_ID,
  label: "Language model",
  description: "A small language model fine-tuned on the Grandmaster's moves, running in the browser.",
  agent: () => { throw new Error("The language model answers through its worker, not as an agent"); }
};
export function App() {
  const [lang, setLang] = useState<Lang>(initialLang);
  const [archive, setArchive] = useState<readonly ArchivedHand[]>(loadArchive);
  const archiveRef = useRef<readonly ArchivedHand[]>(archive);
  // The bots you built with the bot builder: kept in this browser, named as you named them. Ids of deleted
  // bots are never reused, and hands remember the name of a bot you built, so a deleted bot keeps its name.
  const [customState, setCustomState] = useState<CustomBotsState>(loadCustomBots);
  const customRef = useRef<CustomBotsState>(customState);
  const removedBots = useRef(new Set<string>());
  const customBots = customState.bots;
  const botNames = useMemo(() => ({
    ...Object.fromEntries(archive.flatMap((hand) => (hand.opponentName ? [[hand.opponentId, hand.opponentName] as const] : []))),
    ...Object.fromEntries(customBots.map((bot) => [bot.id, bot.name]))
  }), [archive, customBots]);
  const t = useMemo(() => makeI18n(lang, botNames), [lang, botNames]);
  useEffect(() => {
    document.documentElement.lang = lang;
    saveLang(lang);
  }, [lang]);
  // A link to a hand (the part after #) opens that hand in the Replay tab; a bad link shows why it was not used.
  const [initialShared] = useState(() => readSharedHand(window.location.hash));
  const sharedAtStart = initialShared && "events" in initialShared ? initialShared.events : null;
  const [sharedError, setSharedError] = useState<Readonly<{ code: ShareErrorCode; detail: string }> | null>(
    initialShared && "error" in initialShared ? { code: initialShared.code, detail: initialShared.error } : null
  );
  const [tab, setTab] = useState<TabId>(() => (sharedAtStart ? "replay" : tabFromUrl() ?? "play"));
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
  // The neural net (Grandmaster) is downloaded the first time you pick it, so the page loads no slower without it.
  const [networkBot, setNetworkBot] = useState<BotInfo | null>(null);
  const [networkStatus, setNetworkStatus] = useState<"idle" | "loading" | "failed">("idle");
  const chooseLevelBot = (botId: string) => {
    if (botId !== NETWORK_ID || networkBot) {
      setOpponentId(botId);
      return;
    }
    setNetworkStatus("loading");
    loadNetworkBot().then((bot) => {
      setNetworkBot(bot);
      setNetworkStatus("idle");
      setOpponentId(bot.id);
    }, () => setNetworkStatus("failed"));
  };
  // The language-model opponent (roadmap 5, step 7): 1.4 GB, so it is loaded only when you ask for it, and only
  // offered where WebGPU can run it. It answers in a worker; the game reads its move and checks it.
  const llmPlayer = useRef<LlmPlayer | null>(null);
  const [llmStatus, setLlmStatus] = useState<"checking" | "unsupported" | "idle" | "loading" | "ready" | "failed">("checking");
  const [llmProgress, setLlmProgress] = useState("");
  const [llmThinking, setLlmThinking] = useState(false);
  const [explanationByLlm, setExplanationByLlm] = useState<false | "move" | "wording">(false);
  // Roadmap 5.4: with the model loaded, it may retell the bots' moves in plain words, from their recorded numbers.
  const [naturalWording, setNaturalWording] = useState(false);
  const explainTicket = useRef(0);
  // Roadmap 5.3: chat with the language model between hands. It knows only how the last hand went for it.
  const [chatLog, setChatLog] = useState<readonly { who: "you" | "model"; text: string }[]>([]);
  const [chatDraft, setChatDraft] = useState("");
  const [chatWaiting, setChatWaiting] = useState(false);
  const llmLastHand = useRef<LastHand>({ none: true });
  useEffect(() => {
    let live = true;
    llmSupported().then((supported) => { if (live) setLlmStatus((status) => (status === "checking" ? (supported ? "idle" : "unsupported") : status)); });
    return () => { live = false; };
  }, []);
  const loadLlm = () => {
    setLlmStatus("loading");
    setLlmProgress("");
    loadLlmPlayer((loaded) => setLlmProgress(`${(loaded / 1e9).toFixed(2)} GB`)).then((player) => {
      llmPlayer.current = player;
      setLlmStatus("ready");
      if (seatCount === 2) setOpponentId(LLM_ID);
    }, () => setLlmStatus("failed"));
  };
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
  // The language model's question is built from the hand's moves, read here so the bot effect needs no new trigger.
  const historyRef = useRef(history);
  historyRef.current = history;
  const [replayError, setReplayError] = useState<string | null>(null);
  const [settlement, setSettlement] = useState<Settlement | null>(null);
  const [benchmark, setBenchmark] = useState<SimulationBenchmark | null>(null);
  const [benchmarkError, setBenchmarkError] = useState<string | null>(null);
  const [replayPosition, setReplayPosition] = useState(sharedAtStart?.length ?? 1);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [replaySpeed, setReplaySpeed] = useState<ReplaySpeed>(1);
  // Who the current hand is against, and whether it may be saved: only a hand dealt here, played
  // from its first move against one computer opponent. Switching the opponent or turning the
  // computer off mid-hand, or loading a hand from text, makes the hand ineligible until the next deal.
  // The daily challenge: today's fixed hand (the date is UTC, so it is the same for everyone), your saved
  // results, and the run being played now. `dailyVoid` marks a daily hand that did not count.
  const [today, setToday] = useState(() => dateKey(new Date()));
  const challenge = useMemo(() => dailyChallenge(today), [today]);
  const [dailyResults, setDailyResults] = useState<readonly DailyResult[]>(loadDaily);
  const dailyRef = useRef<readonly DailyResult[]>(dailyResults);
  const [dailyRun, setDailyRun] = useState<DailyChallenge | null>(null);
  const [dailyVoid, setDailyVoid] = useState(false);
  const dailyRecordedFor = useRef<readonly GameEvent[] | null>(null);
  // The guided hands: the lesson being played, which ones you have finished, and your last move judged.
  const [tutorialRun, setTutorialRun] = useState<Lesson | null>(null);
  const [lessonProgress, setLessonProgress] = useState<LessonProgress>(loadProgress);
  const lessonRef = useRef<LessonProgress>(lessonProgress);
  const [lessonFeedback, setLessonFeedback] = useState<CoachedDecision | "unjudged" | null>(null);
  const lessonRecordedFor = useRef<readonly GameEvent[] | null>(null);
  // False once the cards were revealed during a daily hand, which voids the try.
  const dailyClean = useRef(true);
  // Your opponent, seats and computer setting from before a daily hand, to go back to afterwards.
  const dailyBackup = useRef<Readonly<{
    before: Readonly<{ opponentId: string; botEnabled: boolean; seatCount: number }>;
    during: Readonly<{ opponentId: string; seatCount: number }>;
  }> | null>(null);
  useEffect(() => {
    // A new day starts at 00:00 UTC, also for a page that has been left open.
    const refresh = () => setToday((current) => {
      const next = dateKey(new Date());
      return next === current ? current : next;
    });
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const [coachMode, setCoachMode] = useState(readCoachMode);
  const [lastArchivedId, setLastArchivedId] = useState<string | null>(null);
  const handMeta = useRef({ opponentId: "check-call", eligible: true });
  const archivedHistory = useRef<readonly GameEvent[] | null>(null);
  const [storageBlocked, setStorageBlocked] = useState(false);
  // A saved hand opened from the Stats tab. It only exists while the Replay tab is open, and the live hand is untouched.
  const [reviewEvents, setReviewEvents] = useState<GameEvent[] | null>(sharedAtStart);
  const [reviewKind, setReviewKind] = useState<"saved" | "shared">(sharedAtStart ? "shared" : "saved");
  const [reviewOpponentId, setReviewOpponentId] = useState("check-call");
  const workerRef = useRef<Worker | null>(null);
  // What the Adaptive bot has learned about you from your saved hands. The genome is compared by value,
  // so the bot is only rebuilt when what it learned actually changes.
  const stats = useMemo(() => computeStats(archive), [archive]);
  // Hands against the Adaptive bot and the Reader are left out, so they cannot learn from the effect of their own bluffs.
  const profile = useMemo(() => buildProfile(computeStats(archive.filter((hand) => hand.opponentId !== ADAPTIVE_ID && hand.opponentId !== READER_ID))), [archive]);
  const adaptiveGenomeText = JSON.stringify(adaptGenome(profile));
  const adaptive = useMemo(() => adaptiveBot(JSON.parse(adaptiveGenomeText)), [adaptiveGenomeText]);
  const readerSettingsText = JSON.stringify(readerSettings(profile));
  const reader = useMemo(() => readerBot(JSON.parse(readerSettingsText)), [readerSettingsText]);
  const customInfos = useMemo(() => customBots.map(customBotInfo), [customBots]);
  // The language model is listed once loaded, and only heads-up, the only game it was trained on.
  const llmListed = llmStatus === "ready" && seatCount === 2;
  const bots = useMemo(() => [...BUILT_IN_BOTS, ...(networkBot ? [networkBot] : []), ...(llmListed ? [LLM_LISTING] : []), adaptive, reader,
    ...customInfos, ...evolvedBots], [networkBot, llmListed, adaptive, reader, customInfos, evolvedBots]);
  // The Bots tab's tools run in a worker that rebuilds bots from their ids and downloads the neural net itself
  // when a run needs it, so the tab lists it even before this page has loaded it.
  const labBots = useMemo(() => (networkBot ? bots
    : [...BUILT_IN_BOTS, NETWORK_LISTING, ...bots.slice(BUILT_IN_BOTS.length)]), [bots, networkBot]);
  const opponent = bots.find((bot) => bot.id === opponentId) ?? BUILT_IN_BOTS[0]!;
  // The opponent plays a whole hand as it was when the hand was dealt: the Adaptive bot with the genome it had
  // then, and a bot you built as it was even if you edit it in the Bots tab meanwhile. (Choosing another opponent
  // in the middle of a hand still changes who plays, as it always did.)
  const agentAtDeal = useRef<{ id: string; agent: Agent }>({ id: opponent.id, agent: opponent.agent });
  const viewingReplay = tab === "replay";

  const stopBenchmark = () => {
    workerRef.current?.terminate();
    workerRef.current = null;
  };
  useEffect(() => () => {
    workerRef.current?.terminate();
    workerRef.current = null;
  }, []);
  const reset = (nextSeed: number, requestedSeatCount?: number, daily?: DailyChallenge, lesson?: Lesson) => {
    // A daily hand or a lesson is always against its own opponent, with the computer on, heads-up. It borrows
    // your settings: the next hand that is not one of those goes back to what you had, unless you changed
    // them in the meantime.
    // Only a new deal goes back to your settings; restarting the same hand keeps them as they are, and
    // restarting a lesson hand restarts the lesson (it must not turn into a hand that gets saved).
    const newDeal = nextSeed !== seed;
    const activeLesson = lesson ?? (!daily && tutorialRun && !newDeal && requestedSeatCount === undefined ? tutorialRun : undefined);
    const borrowed = daily ?? activeLesson;
    const backup = dailyBackup.current;
    const untouched = backup !== null && opponent.id === backup.during.opponentId && botEnabled && seatCount === backup.during.seatCount;
    const restore = !borrowed && untouched && newDeal ? backup.before : null;
    const nextSeatCount = requestedSeatCount ?? restore?.seatCount ?? seatCount;
    dailyBackup.current = borrowed
      ? { before: untouched ? backup.before : { opponentId, botEnabled, seatCount }, during: { opponentId: borrowed.opponentId, seatCount: nextSeatCount } }
      : newDeal ? null : backup;
    // A lesson hand is not saved with your hands, so it cannot skew your stats, your profile or the coach.
    handMeta.current = {
      opponentId: borrowed?.opponentId ?? restore?.opponentId ?? opponent.id,
      eligible: daily ? true : activeLesson ? false : restore ? restore.botEnabled : botEnabled
    };
    if (borrowed) {
      setOpponentId(borrowed.opponentId);
      setBotEnabled(true);
    } else if (restore) {
      setOpponentId(restore.opponentId);
      setBotEnabled(restore.botEnabled);
    }
    dailyClean.current = true;
    setTutorialRun(activeLesson ?? null);
    setLessonFeedback(null);
    setDailyRun(daily ?? null);
    setDailyVoid(false);
    const dealtAgainst = borrowed?.opponentId ?? restore?.opponentId ?? opponent.id;
    const dealt = bots.find((bot) => bot.id === dealtAgainst) ?? opponent;
    agentAtDeal.current = { id: dealt.id, agent: dealt.agent };
    setLastArchivedId(null);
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
  /** Deals a lesson's fixed hand against its own opponent, heads-up. */
  const startLesson = (id: string) => {
    const lesson = findLesson(id);
    if (lesson) reset(lesson.seed, LESSON_SEATS, undefined, lesson);
  };
  const nextLesson = () => {
    const at = LESSONS.findIndex((lesson) => lesson.id === tutorialRun?.id);
    const following = LESSONS[at + 1];
    if (following) startLesson(following.id);
  };
  /** Deals today's fixed hand against today's opponent. Only your first finished try of the day counts. */
  const startDaily = () => {
    // Read the date again: the card may be from before midnight UTC if the page has been idle.
    const fresh = dailyChallenge(dateKey(new Date()));
    setToday(fresh.dateKey);
    reset(fresh.seed, DAILY_SEATS, fresh);
  };
  const clearDailyResults = () => {
    clearDaily();
    dailyRef.current = [];
    setDailyResults([]);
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
      setBenchmarkError(t.speedStartFailed(error instanceof Error ? error.message : t.unknownError));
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
      setBenchmarkError(t.speedFailed(error.message || t.backgroundError));
      stopBenchmark();
    };
    worker.onmessageerror = () => {
      if (workerRef.current !== worker) return;
      setBenchmarkError(t.speedFailed(t.unreadable));
      stopBenchmark();
    };
    try {
      worker.postMessage({ deals: 5_000, seed });
    } catch (error) {
      setBenchmarkError(t.speedStartFailed(error instanceof Error ? error.message : t.unknownError));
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
      handMeta.current = { ...handMeta.current, eligible: false };
      setDailyRun(null);
      setDailyVoid(false);
      setTutorialRun(null);
      setLessonFeedback(null);
      setLastArchivedId(null);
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
      const detail = error instanceof Error ? error.message : t.unknownError;
      setReplayError(t.invalidText(detail));
    }
  };
  const choose = (action: Action) => {
    setReplayMode(false);
    // In a lesson, your move is judged the moment you make it, with the numbers on the screen.
    const facts = tutorialRun ? lessonFacts(game) : null;
    if (facts && !lessonOdds) setLessonFeedback("unjudged");
    if (facts && lessonOdds) {
      setLessonFeedback(coachDecision({
        eventIndex: history.length, playerIndex: 0, playerId: game.players[0]!.id, actor: "human", street: game.street, action,
        pot: facts.pot, toCall: facts.toCall, facingBet: facts.facingBet, potOddsNeeded: facts.needed,
        holeCards: facts.hole, board: facts.board, opponents: facts.opponents
      }, Math.min(1, lessonOdds.win + lessonOdds.tie)));
    }
    if (explanationsEnabled) {
      // Your own move: the game's template, never the model's words, and any model wording still on its way is dropped.
      explainTicket.current += 1;
      setExplanationByLlm(false);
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
    if (opponent.id === LLM_ID) {
      const player = llmPlayer.current;
      if (!player) return;
      // The answer arrives later; if the hand moved on meanwhile (a new deal, a reset), it is dropped.
      let stale = false;
      setLlmThinking(true);
      const playerId = game.players[playerIndex].id;
      const legal = legalActions(game, playerIndex);
      const play = (answer: string) => {
        if (stale) return;
        setLlmThinking(false);
        const move = moveFromAnswer(answer, legal);
        if (explanationsEnabled) {
          explainTicket.current += 1;
          setExplanationByLlm(move.legal && move.reason !== "" ? "move" : false);
          setLatestExplanation(!move.legal ? t.llm.noMove : move.reason || explainDecision({
            playerId, street: game.street, pot: game.pot,
            toCall: Math.max(0, game.currentBet - game.players[playerIndex].streetCommitted), decision: { action: move.action.type }
          }));
        }
        setGame((current) => applyAction(current, move.action));
        // Its reason and table talk are saved with the move, so the table and the Replay tab show them later
        // without the model (roadmap 5.3).
        setHistory((entries) => [...entries, event("action", {
          playerId, actor: "bot", action: move.action, ...(move.legal ? { llm: { reason: move.reason, talk: move.talk } } : {})
        }, entries[0]!.eventSchemaVersion)]);
      };
      player.ask(llmMessages(game, playerIndex, handHistory(seed, seatCount, historyRef.current))).then(play, () => {
        // A lost GPU or a crashed worker: the hand still ends, with check or fold, and the model must be loaded again.
        if (stale) return;
        llmPlayer.current = null;
        setLlmStatus("failed");
        play("");
      });
      return () => { stale = true; setLlmThinking(false); };
    }
    const agent = agentAtDeal.current.id === opponent.id ? agentAtDeal.current.agent : opponent.agent;
    const decision = agent({ state: game, playerIndex, rngState: botRngState });
    if (explanationsEnabled) {
      const toCall = Math.max(0, game.currentBet - game.players[playerIndex].streetCommitted);
      setExplanationByLlm(false);
      setLatestExplanation(explainDecision({
        playerId: game.players[playerIndex].id,
        street: game.street,
        pot: game.pot,
        toCall,
        decision: { action: decision.action.type }
      }));
      const ticket = (explainTicket.current += 1);
      const model = llmPlayer.current;
      if (naturalWording && model) {
        // The template stays unless the model's wording arrives for this same move and keeps to its numbers.
        naturalExplanation(model.ask, explainFacts(opponent.label, game.street, moveWords(decision.action, game), game.pot, toCall, decision.reason))
          .then((text) => {
            if (text && ticket === explainTicket.current) {
              setLatestExplanation(text);
              setExplanationByLlm("wording");
            }
          }, () => undefined);
      }
    }
    setGame((current) => applyAction(current, decision.action));
    setBotRngState(decision.rngState);
    setHistory((entries) => [...entries, event("action", {
      playerId: game.players[playerIndex].id,
      actor: "bot",
      action: decision.action,
      // Why it moved, saved with the hand so the Replay tab can explain it later (roadmap 2.3).
      ...(decision.reason ? { reason: decision.reason } : {})
    }, entries[0]!.eventSchemaVersion)]);
  }, [botEnabled, botRngState, explanationsEnabled, game, naturalWording, opponent, replayMode, seatCount, seed, settlement, t, viewingReplay]);
  // How the last finished hand went for the language model's seat, for the chat between hands.
  useEffect(() => {
    if (!settlement || replayMode || opponent.id !== LLM_ID || game.players.length !== 2) return;
    llmLastHand.current = { chips: (settlement.payouts[1] ?? 0) - game.players[1]!.committed };
  }, [game.players, opponent.id, replayMode, settlement]);
  const sendChat = () => {
    const model = llmPlayer.current;
    const message = chatDraft.trim();
    if (!model || !message || chatWaiting) return;
    setChatDraft("");
    setChatWaiting(true);
    setChatLog((log) => [...log.slice(-9), { who: "you", text: message }]);
    chatReply(model.ask, llmLastHand.current, message).then(
      (reply) => setChatLog((log) => [...log, { who: "model", text: reply ?? t.llm.chatNoReply }]),
      () => setChatLog((log) => [...log, { who: "model", text: t.llm.chatNoReply }])
    ).finally(() => setChatWaiting(false));
  };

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

  useEffect(() => {
    if (settlement) return;
    if (!botEnabled || opponent.id !== handMeta.current.opponentId) handMeta.current = { ...handMeta.current, eligible: false };
  }, [botEnabled, opponent.id, settlement]);
  // Every hand finished against one computer opponent is saved in this browser, once, for review and stats.
  useEffect(() => {
    if (replayMode || !settlement || history[history.length - 1]?.type !== "settled") return;
    if (archivedHistory.current === history) return;
    archivedHistory.current = history;
    if (!handMeta.current.eligible) return;
    const builtBy = handMeta.current.opponentId;
    const hand = archiveHand(history, builtBy, Date.now(), isCustomId(builtBy) ? customRef.current.bots.find((bot) => bot.id === builtBy)?.name : undefined);
    // Merge with what is stored now, so a second open tab does not wipe this tab's hands (or the reverse).
    const next = addHand(mergeArchives(loadArchive(), archiveRef.current), hand);
    archiveRef.current = next;
    setArchive(next);
    setLastArchivedId(hand.id);
    setStorageBlocked(!saveArchive(next));
  }, [history, replayMode, settlement]);
  // Seeing the opponent's cards (Show all cards, or the Replay tab) during a daily hand voids the try.
  useEffect(() => {
    if (dailyRun && !settlement && (showAllCards || viewingReplay)) dailyClean.current = false;
  }, [dailyRun, settlement, showAllCards, viewingReplay]);
  // Another open tab saved or deleted hands or daily results: pick up what is stored now.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === LESSON_KEY) {
        const next = loadProgress();
        lessonRef.current = next;
        setLessonProgress(next);
      }
      if (event.key === null || event.key === DAILY_KEY) {
        const next = loadDaily();
        dailyRef.current = next;
        setDailyResults(next);
      }
      if (event.key === null || event.key === ARCHIVE_KEY) {
        const next = loadArchive();
        archiveRef.current = next;
        setArchive(next);
      }
      if (event.key === null || event.key === CUSTOM_KEY) {
        // The counter only goes up: keep the higher one, so a list cleared elsewhere does not restart the ids.
        const loaded = loadCustomBots();
        const next = { ...loaded, next: Math.max(loaded.next, customRef.current.next) };
        customRef.current = next;
        setCustomState(next);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  // A lesson counts as done when you play its hand to the end against its own opponent.
  useEffect(() => {
    if (replayMode || !settlement || history[history.length - 1]?.type !== "settled") return;
    if (lessonRecordedFor.current === history) return;
    lessonRecordedFor.current = history;
    const startedSeed = (history[0]?.payload as { seed?: number } | undefined)?.seed;
    // The lesson's own hand, against its own opponent, and played out: folding it away is not finishing it.
    if (!tutorialRun || startedSeed !== tutorialRun.seed || !botEnabled || opponent.id !== tutorialRun.opponentId || game.players[0]?.folded) return;
    const next = markLessonDone(mergeProgress(loadProgress(), lessonRef.current), tutorialRun.id, Date.now());
    lessonRef.current = next;
    setLessonProgress(next);
    if (!saveProgress(next)) setStorageBlocked(true);
  }, [botEnabled, game, history, opponent.id, replayMode, settlement, tutorialRun]);
  // The first finished try of the day counts, if the whole hand was played against the opponent of the day.
  useEffect(() => {
    if (replayMode || !settlement || history[history.length - 1]?.type !== "settled") return;
    if (dailyRecordedFor.current === history) return;
    dailyRecordedFor.current = history;
    const started = history[0]?.payload as { seed?: number } | undefined;
    if (!dailyRun || started?.seed !== dailyRun.seed) return;
    if (!handMeta.current.eligible || !dailyClean.current) {
      setDailyVoid(true);
      return;
    }
    const entry: DailyResult = {
      dateKey: dailyRun.dateKey,
      seed: dailyRun.seed,
      opponentId: dailyRun.opponentId,
      netChips: (settlement.payouts[0] ?? 0) - game.players[0]!.committed,
      playedAt: Date.now()
    };
    const next = addDailyResult(mergeDailyResults(loadDaily(), dailyRef.current), entry);
    dailyRef.current = next;
    setDailyResults(next);
    if (!saveDaily(next)) setStorageBlocked(true);
  }, [dailyRun, game, history, replayMode, settlement]);
  // Works out your chance to win at each decision of every saved hand, for the coach and the Stats tab.
  useCoachQueue(archive, (handId, equities) => {
    const merged = mergeArchives(loadArchive(), withEquities(archiveRef.current, handId, equities));
    archiveRef.current = merged;
    setArchive(merged);
    setStorageBlocked(!saveArchive(merged));
  });
  const coached = useMemo(() => {
    if (!coachMode || !lastArchivedId) return null;
    const saved = archive.find((hand) => hand.id === lastArchivedId);
    return saved ? coachedHand(saved) : null;
  }, [archive, coachMode, lastArchivedId]);
  // Ask the coach (roadmap 5.4): the model answers from this hand's record; null means the game's own text is shown.
  const askCoach = useCallback((question: string) => {
    const model = llmPlayer.current;
    if (!model || !coached) return Promise.resolve(null);
    return coachAnswer(model.ask, coached, question);
  }, [coached]);

  // Replay tab: a read-only view rebuilt from the first `replayPosition` events of the live hand,
  // or of a saved hand opened from the Stats tab.
  const source = reviewEvents ?? history;
  const sourceSeed = (source[0]?.payload as { seed?: number } | undefined)?.seed ?? seed;
  const position = Math.min(Math.max(replayPosition, 1), source.length);
  const replayView = useMemo<ReplayResult | null>(() => {
    if (!viewingReplay) return null;
    try {
      return replayEvents(source.slice(0, position));
    } catch {
      return null;
    }
  }, [source, position, viewingReplay]);
  // Hand review: the facts and odds behind the decision at the current replay step.
  const decisions = useMemo(() => (viewingReplay ? reviewHand(source) : []), [source, viewingReplay]);
  const currentDecision = decisionAt(decisions, position);
  const decisionOdds = useOdds(currentDecision && currentDecision.opponents > 0
    ? { kind: "helper" as const, input: { hole: currentDecision.holeCards, board: currentDecision.board, opponents: currentDecision.opponents, seed: sourceSeed } }
    : null);
  useEffect(() => {
    if (!viewingReplay || !replayPlaying) return;
    if (position >= source.length) {
      setReplayPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setReplayPosition(position + 1), 1000 / replaySpeed);
    return () => window.clearTimeout(timer);
  }, [source.length, position, replayPlaying, replaySpeed, viewingReplay]);

  const selectTab = (next: TabId) => {
    if (next === tab) return;
    setReplayPlaying(false);
    if (tab === "replay") {
      setReviewEvents(null);
      clearShareHash();
    }
    if (next === "replay") setReplayPosition(history.length);
    setTab(next);
  };
  const watchHand = (id: string, at?: number) => {
    const saved = archive.find((hand) => hand.id === id);
    if (!saved) return;
    try {
      const events = [...deserializeEvents(saved.events).events];
      replayEvents(events);
      setReviewEvents(events);
      setReviewKind("saved");
      setReviewOpponentId(saved.opponentId);
      setReplayPlaying(false);
      setReplayPosition(at === undefined ? events.length : Math.min(Math.max(at, 1), events.length));
      setTab("replay");
    } catch {
      // A hand that cannot be replayed is not opened; Stats already leaves such hands out.
    }
  };
  /** Opens a hand from a link in the Replay tab, next to your own hand, which stays untouched. */
  const openShared = (events: GameEvent[]) => {
    setSharedError(null);
    setReviewEvents(events);
    setReviewKind("shared");
    setReplayPlaying(false);
    setReplayPosition(events.length);
    setTab("replay");
  };
  useEffect(() => {
    const onHashChange = () => {
      const found = readSharedHand(window.location.hash);
      if (!found) return;
      if ("error" in found) {
        // The notice is in the Game tab, so go there, whatever tab was open.
        setSharedError({ code: found.code, detail: found.error });
        setReplayPlaying(false);
        setReviewEvents(null);
        setTab("play");
      } else openShared(found.events);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);
  const clearSavedHands = () => {
    clearArchive();
    archiveRef.current = [];
    setArchive([]);
    setStorageBlocked(false);
  };
  const onTabKey = (keyEvent: KeyboardEvent<HTMLDivElement>) => {
    const offset = keyEvent.key === "ArrowRight" ? 1 : keyEvent.key === "ArrowLeft" ? -1 : 0;
    if (!offset) return;
    keyEvent.preventDefault();
    const index = TABS.indexOf(tab);
    const next = TABS[(index + offset + TABS.length) % TABS.length]!;
    selectTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  };
  const toggleReplay = () => {
    if (replayPlaying) {
      setReplayPlaying(false);
      return;
    }
    if (position >= source.length) setReplayPosition(1);
    setReplayPlaying(true);
  };
  const storeCustomBots = (next: CustomBotsState) => {
    customRef.current = next;
    setCustomState(next);
    if (!saveCustomBots(next)) setStorageBlocked(true);
  };
  /** Saves a bot you built. Returns its id, or null when nothing was saved: the bot you were editing is gone, or there is no room. */
  const saveCustomBot = (name: string, settings: BotSettings, editingId: string | null): string | null => {
    try {
      if (editingId) {
        if (!customRef.current.bots.some((bot) => bot.id === editingId)) return null;
        storeCustomBots(updateCustomBot(customRef.current, editingId, name, settings));
        return editingId;
      }
      // Pick up bots another open tab saved, so two bots never get the same id. This tab's own list wins where
      // they differ, and bots deleted in this tab do not come back from an older stored copy.
      // The new id is also above every bot id a saved hand mentions, so it cannot take over an old bot's hands.
      const merged = mergeCustomBots(customRef.current, loadCustomBots(), removedBots.current);
      const next = addCustomBot(counterAbove(merged, archiveRef.current.map((hand) => hand.opponentId)), name, settings);
      storeCustomBots(next);
      return next.bots[next.bots.length - 1]!.id;
    } catch {
      return null;
    }
  };
  const removeCustomBot = (id: string) => {
    removedBots.current.add(id);
    storeCustomBots(deleteCustomBot(customRef.current, id));
    if (opponentId === id) setOpponentId("check-call");
  };
  const playCustomBot = (id: string) => {
    setOpponentId(id);
    setBotEnabled(true);
    selectTab("play");
  };
  const playAdaptive = () => {
    setOpponentId(ADAPTIVE_ID);
    setBotEnabled(true);
    selectTab("play");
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
    if (id === READER_ID) return { id, search: reader.search! };
    const genome = id === ADAPTIVE_ID ? adaptive.genome
      : customInfos.find((bot) => bot.id === id)?.genome ?? evolvedGenomes.get(id)?.genome;
    return genome ? { id, genome } : { id };
  };

  const shownGame = replayView?.game ?? game;
  const shownHistory = viewingReplay ? source.slice(0, position) : history;
  const reviewing = reviewEvents !== null;
  const opponentLabel = t.botLabel(reviewing ? reviewOpponentId : opponent.id);
  // A hand from your own list has "you" and an opponent; a hand from a link has two anonymous seats.
  const named = reviewing ? reviewKind === "saved" : botEnabled;
  const shareLink = useMemo(() => {
    if (!viewingReplay) return null;
    try {
      return shareUrl(source, window.location);
    } catch {
      return null;
    }
  }, [source, viewingReplay]);
  const seatNames = shownGame.players.map((_, index) => !named ? `${t.seat} ${index}`
    : index === 0 ? t.you : opponentLabel.toUpperCase());
  // You see your own cards (or, in pass-and-play, the cards of whoever is acting).
  // Others stay face down until a contested showdown. Replay and "Show all cards" reveal everything.
  const contested = shownGame.players.filter((player) => !player.folded).length > 1;
  const viewer = botEnabled ? 0 : shownGame.currentPlayer;
  const cardsVisible = shownGame.players.map((player, index) => showAllCards || viewingReplay || index === viewer ||
    (shownGame.street === "showdown" && contested && !player.folded));
  // Seat win chances use real hole cards, so they appear only when every live seat is face up.
  const allLiveVisible = shownGame.players.every((player, index) => player.folded || cardsVisible[index]);
  const seatOdds = useOdds(allLiveVisible && contested && shownGame.street !== "showdown"
    ? { kind: "seats" as const, input: { players: shownGame.players.map(({ holeCards, folded }) => ({ holeCards, folded })), board: shownGame.board, seed: sourceSeed } }
    : null);
  const yourTurn = game.street !== "showdown" && (!botEnabled || game.currentPlayer === 0);
  const lessonFactsNow = tutorialRun && !settlement && !viewingReplay ? lessonFacts(game) : null;
  const lessonOdds = useOdds(lessonFactsNow
    ? { kind: "helper" as const, input: { hole: lessonFactsNow.hole, board: lessonFactsNow.board, opponents: lessonFactsNow.opponents, seed } }
    : null);
  const seatLabel = (index: number) => `S${index} ${botEnabled ? (index === 0 ? t.you : opponentLabel) : `${t.seat} ${index}`}`;

  return (
    <I18nProvider value={t}>
    <main className={panelOpen ? "app" : "app panel-closed"}>
      <div className="stage">
        <header className="masthead">
          <h1>AI Poker</h1>
          <div className="lang-switch" role="group" aria-label={t.language}>
            {LANGS.map((code) => (
              <button key={code} type="button" className={code === lang ? "lang on" : "lang"} aria-pressed={code === lang}
                lang={code} title={LANG_NAMES[code]} aria-label={LANG_NAMES[code]} onClick={() => setLang(code)}>{code}</button>
            ))}
          </div>
        </header>
        <Table game={shownGame} history={shownHistory} seatNames={seatNames} cardsVisible={cardsVisible}
          mode={viewingReplay ? "replay" : "live"} winChances={seatOdds} />
        <Helper game={shownGame} viewer={viewer} seed={seed} />

        {!viewingReplay && (
          <section className="controls play-bar" aria-label={t.yourActions}>
            {game.street === "showdown"
              ? <p className="turn">{t.handComplete}</p>
              : <p className="turn">{t.currentPlayer} <strong>{game.players[game.currentPlayer].id}</strong>{yourTurn ? t.yourTurn : ""}</p>}
            <div className="action-row big-actions">
              {actions.map((action) => (
                <button className={`act act-${action.type}`} disabled={(botEnabled && game.currentPlayer !== 0) || Boolean(settlement)} key={`${action.type}-${action.amount ?? ""}`} onClick={() => choose(action)}>
                  {action.type}{action.amount === undefined ? "" : ` ${action.amount}`}
                </button>
              ))}
            </div>
            {game.street !== "showdown" && <p className="hint">{t.streetsAuto}</p>}
            {replayMode && game.street !== "showdown" && (
              <div className="hint">
                <p>{t.replayPaused}</p>
                <button className="secondary" onClick={() => setReplayMode(false)}>{t.resumeLive}</button>
              </div>
            )}
            <div className="action-row">
              <button className={settlement ? "next-hand" : "secondary"} onClick={newHand}>{t.newHand}</button>
              <button className="secondary" onClick={() => reset(seed)}>{t.resetHand}</button>
            </div>
          </section>
        )}
        {settlement && !viewingReplay && (
          <section className="history result-banner" aria-label="Settlement">
            <h2>{t.result}</h2>
            <p>{t.winner} {showdown(game).map(seatLabel).join(", ") || t.none}</p>
            <p>{t.payouts} {settlement.payouts.map((amount, index) => amount > 0 ? `${seatLabel(index)} +${amount}` : null).filter(Boolean).join(" · ")}</p>
          </section>
        )}
        {explanationsEnabled && latestExplanation && (
          <section className="history" aria-label="Decision explanation">
            <h2>{t.decisionExplanation}</h2>
            <p>{latestExplanation}</p>
            <p className="note">{explanationByLlm === "move" ? t.llm.ownWords : explanationByLlm === "wording" ? t.llm.wordedNote : t.templateNote}</p>
          </section>
        )}
      </div>

      <aside className={panelOpen ? "side" : "side collapsed"} aria-label={t.sidePanel}>
        <button className="panel-toggle" aria-expanded={panelOpen} aria-controls="side-body"
          aria-label={panelOpen ? t.menuCollapseLabel : t.menuOpenLabel} onClick={() => setPanelOpen((open) => !open)}>
          {panelOpen ? t.menuCollapse : t.menuOpen}
        </button>
        <div id="side-body" hidden={!panelOpen}>
          <div className="tabs" role="tablist" aria-label={t.modes} onKeyDown={onTabKey}>
            {TABS.map((id) => (
              <button key={id} id={`tab-${id}`} role="tab" type="button"
                aria-selected={tab === id} aria-controls={`panel-${id}`} tabIndex={tab === id ? 0 : -1}
                className={tab === id ? "tab on" : "tab"} onClick={() => selectTab(id)}>
                {t.tabs[id]}
              </button>
            ))}
          </div>

          <TabPanel id="play" active={tab === "play"}>
            <div className="panel-stack">
              {sharedError && (
                <section className="panel-section">
                  <p role="alert">{t.share.invalid(t.share.reasons[sharedError.code] ?? sharedError.detail)}</p>
                  <button type="button" className="secondary" onClick={() => { setSharedError(null); clearShareHash(); }}>{t.share.dismiss}</button>
                </section>
              )}
              {coachMode && settlement && !tutorialRun && <CoachPanel coached={coached} available={handMeta.current.eligible && !replayMode}
                ask={llmStatus === "ready" ? askCoach : undefined} />}
              <TutorialSection progress={lessonProgress} run={tutorialRun} facts={lessonFactsNow}
                equity={lessonOdds ? Math.min(1, lessonOdds.win + lessonOdds.tie) : null}
                decisions={history.filter((entry) => entry.type === "action" && (entry.payload as { actor?: string }).actor !== "bot").length}
                feedback={lessonFeedback} net={tutorialRun && settlement ? (settlement.payouts[0] ?? 0) - game.players[0]!.committed : null}
                onStart={startLesson} onNext={nextLesson} onLeave={newHand} />
              <DailySection challenge={challenge} results={dailyResults} running={dailyRun !== null && !settlement} voided={dailyVoid}
                onPlay={startDaily} onClear={clearDailyResults} />
              <section className="panel-section">
                <h2>{t.settings}</h2>
                <div className="field" role="group" aria-label={t.difficulty}>
                  <span>{t.difficulty}</span>
                  <div className="action-row">
                    {DIFFICULTY_LEVELS.map((level) => {
                      const on = botEnabled && level.id === levelForBot(opponent.id);
                      return (
                        <button key={level.id} type="button" className={on ? "toggle on" : "toggle"} aria-pressed={on}
                          disabled={!botEnabled || networkStatus === "loading"} onClick={() => chooseLevelBot(level.botId)}>{t.levels[level.id]}</button>
                      );
                    })}
                  </div>
                  {networkStatus === "loading" && <p className="note" role="status">{t.networkLoading}</p>}
                  {networkStatus === "failed" && <p className="note" role="alert">{t.networkFailed}</p>}
                  {botEnabled && levelForBot(opponent.id) === null && opponent.id !== ADAPTIVE_ID && opponent.id !== READER_ID && opponent.id !== LLM_ID && <p className="note">{t.customOpponent}</p>}
                </div>
                {llmStatus !== "checking" && (
                  <div className="field">
                    <span>{t.llm.title}</span>
                    {llmStatus === "unsupported" ? <p className="note">{t.llm.unsupported}</p> : <p className="note">{t.llm.intro(GAME_MODEL.sizeGb.toFixed(1))}</p>}
                    {(llmStatus === "idle" || llmStatus === "failed") && (
                      <div className="action-row">
                        <button type="button" className="secondary" disabled={!botEnabled} onClick={loadLlm}>{t.llm.load}</button>
                      </div>
                    )}
                    {llmStatus === "loading" && <p className="note" role="status">{t.llm.loading(llmProgress)}</p>}
                    {llmStatus === "failed" && <p className="note" role="alert">{t.llm.failed}</p>}
                    {llmStatus === "ready" && <p className="note" role="status">{seatCount === 2 ? t.llm.ready : t.llm.headsUp}</p>}
                    {llmThinking && <p className="note" role="status">{t.llm.thinking}</p>}
                    {llmStatus === "ready" && (
                      <label className="checkbox">
                        <input type="checkbox" checked={naturalWording} disabled={!explanationsEnabled}
                          onChange={(change) => setNaturalWording(change.target.checked)} />
                        {t.llm.naturalWording}
                      </label>
                    )}
                    {llmStatus === "ready" && opponent.id === LLM_ID && (
                      <div className="llm-chat" aria-label={t.llm.chatTitle}>
                        <span>{t.llm.chatTitle}</span>
                        {chatLog.length > 0 && (
                          <ol className="chat-log" aria-live="polite">
                            {chatLog.map((line, index) => (
                              <li key={index} className={`chat-${line.who}`}>
                                <strong>{line.who === "you" ? t.llm.chatYou : t.llm.chatModel}:</strong> {line.text}
                              </li>
                            ))}
                          </ol>
                        )}
                        <form className="action-row" onSubmit={(submit) => { submit.preventDefault(); sendChat(); }}>
                          <input type="text" value={chatDraft} maxLength={200} aria-label={t.llm.chatInput}
                            placeholder={t.llm.chatPlaceholder} disabled={!settlement || chatWaiting}
                            onChange={(change) => setChatDraft(change.target.value)} />
                          <button type="submit" className="secondary" disabled={!settlement || chatWaiting || !chatDraft.trim()}>{t.llm.chatSend}</button>
                        </form>
                        <p className="note">{settlement ? t.llm.chatNote : t.llm.chatBetweenHands}</p>
                      </div>
                    )}
                  </div>
                )}
                <div className="field-grid">
                  <label className="field">
                    <span>{t.players}</span>
                    <select value={seatCount} onChange={(event) => reset(seed, Number(event.target.value))}>
                      {[2, 3, 4, 5, 6, 7, 8].map((count) => <option key={count} value={count}>{count}</option>)}
                    </select>
                  </label>
                  <label className="field">
                    <span>{t.opponent}</span>
                    <select value={opponent.id} disabled={!botEnabled} onChange={(event) => setOpponentId(event.target.value)}>
                      {bots.map((bot) => <option key={bot.id} value={bot.id}>{t.botLabel(bot.id)}</option>)}
                    </select>
                  </label>
                </div>
                <label className="checkbox">
                  <input type="checkbox" checked={botEnabled} onChange={(event) => setBotEnabled(event.target.checked)} />
                  {t.playVsComputer}
                </label>
                <label className="checkbox">
                  <input type="checkbox" checked={coachMode} onChange={(event) => {
                    setCoachMode(event.target.checked);
                    saveCoachMode(event.target.checked);
                  }} />
                  {t.coach.toggle}
                </label>
                {coachMode && <p className="note">{t.coach.hint}</p>}
                {botEnabled && opponent.id === ADAPTIVE_ID && (
                  <p className="note">
                    {profile.ready
                      ? t.adaptiveReady(`${t.num((adaptive.genome?.bluffFrequency ?? 0) * 100, 0)}%`, `${t.num(defaultHeuristicGenome.bluffFrequency * 100, 0)}%`)
                      : t.adaptiveLearning(profile.hands, MIN_PROFILE_HANDS)}
                  </p>
                )}
                {botEnabled && opponent.id === READER_ID && (
                  <p className="note">
                    {!profile.ready ? t.adaptiveLearning(profile.hands, MIN_PROFILE_HANDS)
                      : findLeaks(profile).includes("folds-too-much") ? t.readerFolds(`${t.num((reader.search?.bluffFrequency ?? 0) * 100, 0)}%`)
                      : findLeaks(profile).length > 0 ? t.readerCalls
                      : t.readerNothing}
                  </p>
                )}
                <p className="note">
                  {botEnabled ? t.describeBot(opponent) : t.passAndPlay}
                </p>
                <button onClick={newHand}>{t.newHand}</button>
              </section>
              <section className="panel-section">
                <h2>{t.howTo}</h2>
                <ol className="steps">
                  {t.howToSteps((text) => <b>{text}</b>).map((step, index) => <li key={index}>{step}</li>)}
                </ol>
              </section>
            </div>
          </TabPanel>

          <TabPanel id="bots" active={tab === "bots"}>
            <BotsTab bots={labBots} toRef={toRef} customBots={customBots} onSaveCustom={saveCustomBot}
              onDeleteCustom={removeCustomBot} onPlayCustom={playCustomBot} />
          </TabPanel>
          <TabPanel id="learn" active={tab === "learn"}>
            <LearnTab />
          </TabPanel>
          <TabPanel id="evolve" active={tab === "evolve"}>
            <EvolveTab onPlayChampion={playChampion} />
          </TabPanel>
          <TabPanel id="replay" active={tab === "replay"}>
            <div className="panel-stack">
              {reviewEvents && (
                <section className="panel-section" aria-label={reviewKind === "shared" ? t.share.banner : t.savedHandBanner(opponentLabel)}>
                  <p>{reviewKind === "shared" ? t.share.banner : t.savedHandBanner(opponentLabel)}</p>
                  <button type="button" className="secondary" onClick={() => selectTab("play")}>{reviewKind === "shared" ? t.share.back : t.backToLive}</button>
                </section>
              )}
              <ReplayTab history={source} position={position} playing={replayPlaying} speed={replaySpeed}
                decisions={decisions} current={currentDecision} equity={decisionOdds ? decisionOdds.win + decisionOdds.tie : null}
                onSeek={(next) => { setReplayPlaying(false); setReplayPosition(next); }}
                onTogglePlay={toggleReplay} onSpeed={setReplaySpeed} />
              <SharePanel url={shareLink} />
            </div>
          </TabPanel>

          <TabPanel id="stats" active={tab === "stats"}>
            <StatsTab stats={stats} storageBlocked={storageBlocked} onWatch={watchHand} onClear={clearSavedHands}
              exploit={{ profile, leaks: findLeaks(profile), adaptedBluff: adaptive.genome?.bluffFrequency ?? 0, normalBluff: defaultHeuristicGenome.bluffFrequency }}
              onPlayAdaptive={playAdaptive} />
          </TabPanel>

          <TabPanel id="dev" active={tab === "dev"}>
            <div className="panel-stack">
              <section className="panel-section">
                <h2>{t.tinkerers}</h2>
                <label className="field">
                  <span>{t.seedLabel}</span>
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
                {seedError && <p id="seed-error" role="alert">{t.seedError}</p>}
                <label className="checkbox">
                  <input type="checkbox" checked={showAllCards} onChange={(event) => setShowAllCards(event.target.checked)} />
                  {t.showAllCards}
                </label>
                <label className="checkbox">
                  <input type="checkbox" checked={explanationsEnabled} onChange={(event) => {
                    setExplanationsEnabled(event.target.checked);
                    if (!event.target.checked) setLatestExplanation(null);
                  }} />
                  {t.explainBots}
                </label>
                <button className="secondary" onClick={runBenchmark}>{t.speedTest}</button>
                {benchmark && (
                  <div className="result" aria-label="Browser benchmark">
                    <p>Seed: {benchmark.seed}</p>
                    <p>{t.speedResult(t.num(benchmark.mirroredHands), t.num(benchmark.deals), t.num(benchmark.elapsedMs, 1), t.num(Math.round(benchmark.mirroredHandsPerSecond)))}</p>
                    <p>{benchmark.meetsTarget ? t.targetMet : t.targetMissed}: {t.num(benchmark.targetMirroredHandsPerSecond)} {t.handsPerSecond}.</p>
                  </div>
                )}
                {benchmarkError && <p role="alert">{benchmarkError}</p>}
              </section>
              <section className="panel-section" aria-label="Replay event JSON">
                <h2>{t.saveLoad}</h2>
                <p className="note">{t.saveLoadNote}</p>
                <textarea value={eventJson} onChange={(input) => {
                  setEventJson(input.target.value);
                  setReplayError(null);
                }} rows={5} aria-label="Replay event JSON" aria-invalid={Boolean(replayError)} aria-describedby={replayError ? "replay-error" : undefined} />
                {replayError && <p id="replay-error" role="alert">{replayError}</p>}
                <div className="action-row">
                  <button className="secondary" onClick={exportEvents}>{t.save}</button>
                  <button className="secondary" onClick={importEvents}>{t.load}</button>
                </div>
              </section>
              {settlement && (
                <section className="panel-section" aria-label="Settlement details">
                  <h2>{t.payout}</h2>
                  <p className="note">{t.pots}: {settlement.pots.map((pot, index) => `${t.potN(index + 1)}: ${pot.amount}`).join(" · ")}</p>
                  <p className="note">{t.winnings}: {settlement.payouts.map((amount, index) => `${game.players[index].id} ${amount}`).join(" · ")}</p>
                </section>
              )}
              <section className="panel-section history-log" aria-label="Hand history">
                <h2>{t.rawHistory}</h2>
                {history.length === 0 ? <p>{t.noMoves}</p> : (
                  <ol>{history.map((entry, index) => <li key={`${entry.type}-${index}`}><code>{JSON.stringify(entry)}</code></li>)}</ol>
                )}
              </section>
            </div>
          </TabPanel>
        </div>
      </aside>
    </main>
    </I18nProvider>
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

/** Takes a hand link out of the address bar, so a reload does not open it again. */
function clearShareHash(): void {
  try {
    if (window.location.hash.startsWith(SHARE_PREFIX)) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  } catch {
    // The address bar cannot be changed here; the link stays, which only matters on a reload.
  }
}

const COACH_KEY = "ai-poker-coach";

function readCoachMode(): boolean {
  try {
    return localStorage.getItem(COACH_KEY) === "1";
  } catch {
    return false;
  }
}

function saveCoachMode(on: boolean): void {
  try {
    localStorage.setItem(COACH_KEY, on ? "1" : "0");
  } catch {
    // Not saved; the choice still applies for this visit.
  }
}

function isHandStartedPayload(payload: unknown): payload is { seed: number; seatCount: number } {
  if (!payload || typeof payload !== "object") return false;
  const value = payload as { seed?: unknown; seatCount?: unknown };
  const seed = value.seed;
  const seatCount = value.seatCount;
  return Number.isSafeInteger(seed) && Number.isInteger(seatCount)
    && (seatCount as number) >= 2 && (seatCount as number) <= 8;
}
