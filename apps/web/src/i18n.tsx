import { createContext, useContext, type ReactNode } from "react";
import type { HeuristicGenome } from "@ai-poker/agents";

/**
 * UI translations. Poker action words (fold, check, call, raise) and street names
 * (flop, turn, river, showdown) stay in English in every language, as at real tables.
 */
export const LANGS = ["en", "de", "fr", "it"] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_NAMES: Record<Lang, string> = { en: "English", de: "Deutsch", fr: "Français", it: "Italiano" };

const LOCALES: Record<Lang, string> = { en: "en-US", de: "de-CH", fr: "fr-CH", it: "it-CH" };
type B = (text: string) => ReactNode;

const en = {
  tabs: { play: "Game", bots: "Bots", learn: "Learn", evolve: "Evolve", replay: "Replay", stats: "Stats", dev: "Tech" },
  language: "Language",
  intro: { machine: "Poker machine", insertCoin: "INSERT COIN", coin: "Insert the coin", hint: "Click the coin or drag it into the slot", credit: "CREDIT 01", opening: "OPENING TABLE…", skip: "Skip »" },
  handNames: { "high-card": "High card", pair: "Pair", "two-pair": "Two pair", "three-of-a-kind": "Three of a kind", straight: "Straight", flush: "Flush", "full-house": "Full house", "four-of-a-kind": "Four of a kind", "straight-flush": "Straight flush" },
  seatWin: "chance to win",
  helper: {
    open: "Open the poker helper", close: "Close the poker helper", title: "Poker helper", joker: "JOKER",
    yourCards: "Your cards", board: "Board", rightNow: "Right now you have", winChance: "Chance to win",
    vsOpponents: (n: number) => n === 1 ? "against 1 hidden hand" : `against ${n} hidden hands`,
    split: (pct: string) => `incl. ${pct} from split pots`,
    byRiver: "Your best hand by the river", computing: "Counting…",
    noCards: "No cards for you yet. Deal a new hand.", folded: "You folded this hand.", handOver: "The hand is over. Deal a new one.",
    potOdds: (call: string, pot: string, need: string) => `To call ${call} into a pot of ${pot} you need to win ${need} of the time.`,
    goodCall: "Your chance is higher: calling pays off in the long run.",
    badCall: "Your chance is lower: folding is cheaper in the long run.",
    freeCheck: "Checking is free: you see the next card for nothing.",
    note: (n: string) => `Estimate from ${n} simulated deals. The helper never sees other players' cards.`,
    tableTip: "Tip: turn on Show all cards (Tech tab) to see every seat's chance on the table."
  },
  // Table
  live: "LIVE", replayMode: "REPLAY", you: "YOU", seat: "SEAT",
  pokerTable: "Poker table", communityCards: "Community cards", noCommunity: "No community cards yet",
  pot: "Pot", hiddenCard: "Hidden card",
  // Play bar
  yourActions: "Your actions", handComplete: "Hand complete", currentPlayer: "Current player:", yourTurn: " · your turn",
  streetsAuto: "Streets deal automatically.", replayPaused: "Replay mode is paused at the imported state.",
  resumeLive: "Resume live play", newHand: "New hand", resetHand: "Reset hand",
  result: "Result", winner: "Winner:", none: "none", payouts: "Payouts:",
  decisionExplanation: "Decision explanation",
  templateNote: "Template explanation only; it cannot change the game state.",
  // Menu
  sidePanel: "Side panel", modes: "Modes",
  menuCollapseLabel: "Collapse menu", menuOpenLabel: "Open menu", menuCollapse: "Hide »", menuOpen: "« Menu",
  settings: "Settings", players: "Players", opponent: "Opponent", playVsComputer: "Play against the computer",
  passAndPlay: "You play every seat yourself. You only see the cards of whoever is acting.",
  howTo: "How to play",
  howToSteps: (b: B): ReactNode[] => [
    <>When it's your turn, click a button under the table: {b("Fold")} = give up, {b("Check")} = wait, {b("Call")} = match the bet, {b("Raise")} = bet more.</>,
    <>The best 5 cards win at the end. Or whoever is the last one still in.</>,
    <>{b("New hand")} deals new cards.</>
  ],
  // Tech tab
  tinkerers: "For tinkerers", seedLabel: "Hand start number (seed)",
  seedError: "Please enter a whole number. The same number always deals the same cards.",
  showAllCards: "Show all cards", explainBots: "Explain the bots' moves",
  speedTest: "Speed test: 10,000 hands",
  speedResult: (hands: string, deals: string, ms: string, perSecond: string) =>
    `${hands} hands (${deals} deals, each played twice) in ${ms} ms. That is ${perSecond} hands per second.`,
  targetMet: "Target met", targetMissed: "Target missed", handsPerSecond: "hands per second",
  speedStartFailed: (detail: string) => `Speed test could not start: ${detail}`,
  speedFailed: (detail: string) => `Speed test failed: ${detail}`,
  unreadable: "response could not be read", unknownError: "Unknown error", backgroundError: "Background error",
  saveLoad: "Save / Load", saveLoadNote: "Save this hand as text. Or paste such a text to bring a hand back.",
  save: "Save", load: "Load", invalidText: (detail: string) => `Invalid text: ${detail}`,
  payout: "Payout", pots: "Pots", potN: (n: number) => `Pot ${n}`, winnings: "Winnings",
  rawHistory: "Hand history (raw data)", noMoves: "No moves yet.",
  // Bots
  botLabels: { "check-call": "Caller", random: "Random", conservative: "Careful", aggressive: "Aggressive", probability: "Calculator", champion: "Champion" } as Record<string, string>,
  botDescriptions: {
    "check-call": "Never folds and never raises. Checks when it can, otherwise calls.",
    random: "Picks any legal move completely at random.",
    conservative: "Folds weak cards when someone bets. Otherwise checks or calls.",
    aggressive: "Raises as soon as its cards are at least medium strength.",
    probability: "Raises with strong cards, calls with medium ones, folds weak ones and bluffs 12% of the time.",
    champion: "The strongest bot here: bred over many generations and then checked on deals it had never seen."
  } as Record<string, string>,
  difficulty: "Difficulty",
  levels: { beginner: "Beginner", easy: "Easy", medium: "Medium", hard: "Hard", expert: "Expert", champion: "Champion" },
  customOpponent: "Custom opponent: pick a level or keep your choice below.",
  evolvedLabel: (id: string) => `Evolved ${id}`,
  evolvedDescription: (genome: string) => `Evolved bot: ${genome}.`,
  genome: (call: string, raise: string, bluff: string) => `calls from ${call} · raises from ${raise} · bluffs ${bluff}%`,
  // Bots tab
  botsTitle: "The computer opponents", botsPickNote: "You pick your opponent at the table in the «Game» tab.",
  compareTitle: "Compare two bots",
  compareNote: "Every round is played twice, with seats swapped. That way card luck barely counts.",
  rounds: "Rounds", startNumber: "Seed", startCompare: "Start comparison", cancel: "Cancel",
  runningBackground: "Running in the background …", isBetter: (label: string) => `${label} is better.`,
  noClearWinner: "No clear winner. Try more rounds.",
  matchupSummary: (rounds: string, hands: string, seed: number, ties: string) =>
    `${rounds} rounds · ${hands} hands · seed ${seed} · ${ties} ties`,
  matchupMean: (label: string, mean: string, low: string, high: string) =>
    `${label} wins ${mean} chips per round on average (most likely between ${low} and ${high}).`,
  colBot: "Bot", colChips: "Chips", colWon: "Won",
  // Learn tab
  learnTitle: "Watch a bot learn",
  learnIntro: "Here a bot learns a mini poker with only 3 cards (J, Q, K). It has nothing to do with the table on the left. Two ways to learn: CFR looks back and remembers what it should have done better. Q-learning learns from rewards: winning is good, losing is bad.",
  trainingRounds: "Training rounds", testGames: "Test games", train: "Train", trainingBackground: "Training in the background …",
  kuhnHistory: { "": "acts first", c: "after a check", b: "opponent bet", cb: "check, then the opponent bets" } as Record<string, string>,
  curveTitle: "Learning curve (CFR)",
  curveNote: "The number shows how much a perfect opponent could win against the bot. Smaller is better. 0 means unbeatable.",
  expectedValue: (value: string, theory: string) => `Expected win for the first player: ${value} (in theory: ${theory}).`,
  testTitle: "Test against a careful opponent",
  testSummary: (games: string, seed: number, testSeed: number) => `${games} games as first player · training seed ${seed} · test seed ${testSeed}`,
  colChipsPerGame: "Chips per game", colWonShort: "Won", colLostShort: "Lost", untrained: "Untrained",
  testNote: "Beating one opponent does not mean being unbeatable. The learning curve above is what counts for that.",
  learnedTitle: "What CFR learned", colCard: "Card", colSituation: "Situation", colBetCall: "Bet / Call",
  betWord: "bet", callWord: "call",
  // Evolve tab
  evolveTitle: "Breed bots",
  evolveIntro: "Like in nature: all bots play each other. The best survive, the others are out. Every survivor gets children that play a little differently. At the end the champion is tested with new cards, to keep it fair.",
  generations: "Generations", survivors: "Survivors", childrenPerBot: "Children per bot", roundsPerDuel: "Rounds per duel",
  mutation: "Mutation", startEvolve: "Start breeding", tournamentsBackground: "Tournaments running in the background …",
  champion: (id: string) => `Champion: ${id}`,
  bornIn: (generation: number, parent: string | null) => `born in generation ${generation}${parent ? `, parent ${parent}` : ""}`,
  championSeed: (seed: number) => `Seed ${seed}. The same settings always give the same champion.`,
  playChampion: "Play against the champion", generation: (n: number) => `Generation ${n}`,
  colUncertainty: "± Uncertainty", colResult: "Result", stays: "STAYS", out: "OUT",
  newChildren: (list: string) => `New children: ${list}`, childOf: (child: string, parent: string) => `${child} (from ${parent})`,
  // Replay tab
  replayTitle: "Watch this hand again",
  replayNote: "Go through the hand step by step. This is only for watching. The running game does not change.",
  controls: "Controls", toStart: "To the start", stepBack: "One step back", play: "Play", pause: "Pause",
  stepForward: "One step forward", toEnd: "To the end", speed: "Speed",
  stepOf: (position: number, last: number) => `Step ${position} of ${last}`,
  streetDealt: (street: string) => `${street} was dealt`, potPaid: "The pot was paid out", handStarted: "The hand started",
  savedHandBanner: (opponent: string) => `Watching a saved hand against ${opponent}.`,
  backToLive: "Back to the live hand",
  coach: {
    title: "Coach",
    toggle: "Coach mode: review my hands",
    hint: "After each hand against the computer, the coach tells you which decisions were fine and which cost chips.",
    thinking: "The coach is counting …",
    notAvailable: "The coach reviews hands you play against the computer from the first move.",
    mistakes: (n: number, total: number, chips: string) => `${n} ${n === 1 ? "mistake" : "mistakes"} in ${total} ${total === 1 ? "decision" : "decisions"}, about ${chips} chips lost on average.`,
    noDecisions: "You had no decisions to make this hand.",
    clean: (total: number) => `No mistakes in ${total} ${total === 1 ? "decision" : "decisions"}. Well played.`,
    line: (street: string, action: string, text: string) => `${street} · ${action}: ${text}`,
    goodCheck: "Fine. Checking costs nothing.",
    goodFold: (eq: string, need: string) => `Good fold. You win about ${eq} and the call needed ${need}.`,
    goodCall: (eq: string, need: string) => `Good call. You win about ${eq} and the call needed ${need}.`,
    goodRaise: (eq: string) => `Good raise. Your hand wins about ${eq}.`,
    close: (eq: string, need: string) => `Close. You win about ${eq} and a call needed ${need}, so either choice is fine.`,
    mistakeFold: (eq: string, need: string, loss: string) => `Mistake. You folded with about ${eq} to win, but the call only needed ${need}. That costs about ${loss} chips on average.`,
    mistakeCall: (eq: string, need: string, loss: string) => `Mistake. You called with about ${eq} to win, but the call needed ${need}. That costs about ${loss} chips on average.`,
    freeFold: (eq: string, loss: string) => `Mistake. You folded when checking was free. Your hand wins about ${eq}, so that gives away about ${loss} chips.`,
    bluff: (eq: string) => `Bluff. You raised with only about ${eq} to win. That is fine now and then.`,
    note: "The odds count random hidden hands, so they are an estimate and not what your opponent really holds."
  },
  stats: {
    title: "Your stats",
    note: "Counted from the hands you finish against the computer. They are saved only in this browser and never sent anywhere.",
    empty: "No finished hands yet. Play a hand against the computer and it shows up here.",
    played: "Hands played", won: "Hands won", net: "Chips in total", perHand: "Chips per hand",
    mixTitle: "What you do", habitsTitle: "Your habits",
    vpip: "Plays before the flop", pfr: "Raises before the flop", foldToBet: "Folds when facing a bet", aggression: "Raises per call", noData: "no data yet",
    opponentsTitle: "Against each opponent", colOpponent: "Opponent", colHands: "Hands", colWon: "Won", colChips: "Chips",
    recentTitle: "Latest hands", watch: "Watch",
    handLine: (date: string, opponent: string, net: string) => `${date} · vs ${opponent} · ${net}`,
    skipped: (n: number) => n === 1 ? "1 saved hand could not be read and was left out." : `${n} saved hands could not be read and were left out.`,
    blocked: "Your browser did not allow saving, so your stats only last until you close or reload this page.",
    mistakesTotal: (n: number, total: number, chips: string) => `${n} ${n === 1 ? "mistake" : "mistakes"} in ${total} ${total === 1 ? "decision" : "decisions"}, about ${chips} chips lost in total.`,
    coachTitle: "What the coach found",
    analyzing: (n: number) => `The coach is still counting ${n} ${n === 1 ? "hand" : "hands"}.`,
    bluffRate: "Raises that were bluffs", worstTitle: "Biggest mistakes",
    mistakeLine: (street: string, action: string, eq: string, need: string, loss: string) => `${street} · ${action}: you had about ${eq}, the call needed ${need} (about ${loss} chips lost)`,
    freeFoldLine: (street: string, loss: string) => `${street} · fold: checking was free (about ${loss} chips lost)`,
    clear: "Clear saved hands",
    clearAsk: (n: number) => `Delete ${n === 1 ? "the saved hand" : `all ${n} saved hands`} from this browser? This cannot be undone.`,
    clearYes: "Yes, delete", clearNo: "Cancel"
  },
  review: {
    title: "Decision at this step",
    none: "This step is not a player decision. Step to an action, or pick one below, to see the odds behind it.",
    listTitle: "All decisions in this hand",
    bot: "bot", human: "player",
    headline: (id: string, kind: string, action: string, street: string) => `${id} (${kind}) chose ${action} on the ${street}.`,
    chips: (text: string, n: number) => `${text} ${n === 1 ? "chip" : "chips"}`,
    pot: (chips: string) => `Pot before the move: ${chips}.`,
    freeCheck: "Nothing to call: checking was free.",
    toCall: (call: string, need: string) => `A call cost ${call} and had to win ${need} of the time to break even.`,
    equity: (win: string, n: number) => `With its own cards the hand won about ${win} of simulated deals against ${n === 1 ? "1 random hand" : `${n} random hands`}.`,
    computing: "Counting…",
    note: "The numbers come from the recorded hand and from simulated deals, using only this player's own cards and the board at that moment. They show the odds behind the move, not the bot's own reasoning."
  }
};

export type Dict = typeof en;

const de: Dict = {
  ...en,
  tabs: { play: "Spiel", bots: "Bots", learn: "Lernen", evolve: "Zucht", replay: "Replay", stats: "Zahlen", dev: "Technik" },
  language: "Sprache",
  intro: { machine: "Poker-Automat", insertCoin: "MÜNZE EINWERFEN", coin: "Münze einwerfen", hint: "Klick auf die Münze oder zieh sie in den Schlitz", credit: "KREDIT 01", opening: "TISCH ÖFFNET…", skip: "Weiter »" },
  handNames: { "high-card": "Höchste Karte", pair: "Paar", "two-pair": "Zwei Paare", "three-of-a-kind": "Drilling", straight: "Straße", flush: "Flush", "full-house": "Full House", "four-of-a-kind": "Vierling", "straight-flush": "Straight Flush" },
  seatWin: "Gewinnchance",
  helper: {
    open: "Poker-Helfer öffnen", close: "Poker-Helfer schliessen", title: "Poker-Helfer", joker: "JOKER",
    yourCards: "Deine Karten", board: "Tisch", rightNow: "Jetzt hast du", winChance: "Gewinnchance",
    vsOpponents: (n: number) => n === 1 ? "gegen 1 verdeckte Hand" : `gegen ${n} verdeckte Hände`,
    split: (pct: string) => `davon ${pct} aus geteilten Pots`,
    byRiver: "Deine beste Hand am River", computing: "Rechne…",
    noCards: "Du hast noch keine Karten. Teile eine neue Hand aus.", folded: "Du hast diese Hand weggelegt.", handOver: "Die Hand ist vorbei. Teile eine neue aus.",
    potOdds: (call: string, pot: string, need: string) => `Um ${call} in einen Pot von ${pot} zu zahlen, musst du ${need} der Fälle gewinnen.`,
    goodCall: "Deine Chance ist höher: Mitgehen lohnt sich auf Dauer.",
    badCall: "Deine Chance ist tiefer: Aussteigen ist auf Dauer billiger.",
    freeCheck: "Schieben kostet nichts: Du siehst die nächste Karte gratis.",
    note: (n: string) => `Schätzung aus ${n} simulierten Runden. Der Helfer sieht nie die Karten der anderen.`,
    tableTip: "Tipp: Schalte «Alle Karten zeigen» (Tab Technik) ein, dann siehst du die Chance jedes Platzes am Tisch."
  },
  live: "LIVE", replayMode: "REPLAY", you: "DU", seat: "PLATZ",
  pokerTable: "Pokertisch", communityCards: "Gemeinsame Karten", noCommunity: "Noch keine gemeinsamen Karten",
  pot: "Pot", hiddenCard: "Verdeckte Karte",
  yourActions: "Deine Züge", handComplete: "Hand fertig", currentPlayer: "Am Zug:", yourTurn: " · du bist dran",
  streetsAuto: "Die Karten werden automatisch aufgedeckt.", replayPaused: "Replay ist beim geladenen Stand pausiert.",
  resumeLive: "Weiterspielen", newHand: "Neue Hand", resetHand: "Hand neu starten",
  result: "Ergebnis", winner: "Gewinner:", none: "keiner", payouts: "Auszahlung:",
  decisionExplanation: "Erklärung des Zugs",
  templateNote: "Nur eine Vorlage-Erklärung. Sie ändert das Spiel nicht.",
  sidePanel: "Seitenmenü", modes: "Bereiche",
  menuCollapseLabel: "Menü zuklappen", menuOpenLabel: "Menü öffnen", menuCollapse: "Zuklappen »", menuOpen: "« Menü",
  settings: "Einstellungen", players: "Spieler", opponent: "Gegner", playVsComputer: "Gegen den Computer spielen",
  passAndPlay: "Du spielst alle Plätze selbst. Man sieht nur die Karten von dem, der gerade dran ist.",
  howTo: "So geht's",
  howToSteps: (b) => [
    <>Wenn du dran bist, klickst du unter dem Tisch auf einen Knopf: {b("Fold")} = aufgeben, {b("Check")} = abwarten, {b("Call")} = mitgehen, {b("Raise")} = erhöhen.</>,
    <>Am Ende gewinnt, wer die besten 5 Karten hat. Oder wer als Letzter noch dabei ist.</>,
    <>Mit {b("Neue Hand")} gibt es neue Karten.</>
  ],
  tinkerers: "Für Tüftler", seedLabel: "Startzahl der Hand (Seed)",
  seedError: "Bitte eine ganze Zahl eingeben. Die gleiche Zahl gibt immer die gleichen Karten.",
  showAllCards: "Alle Karten zeigen", explainBots: "Züge der Bots erklären",
  speedTest: "Tempo-Test: 10'000 Hände",
  speedResult: (hands, deals, ms, perSecond) =>
    `${hands} Hände (${deals} Austeilungen, je zweimal) in ${ms} ms. Das sind ${perSecond} Hände pro Sekunde.`,
  targetMet: "Ziel erreicht", targetMissed: "Ziel nicht erreicht", handsPerSecond: "Hände pro Sekunde",
  speedStartFailed: (detail) => `Tempo-Test konnte nicht starten: ${detail}`,
  speedFailed: (detail) => `Tempo-Test fehlgeschlagen: ${detail}`,
  unreadable: "Antwort nicht lesbar", unknownError: "Unbekannter Fehler", backgroundError: "Hintergrund-Fehler",
  saveLoad: "Speichern / Laden", saveLoadNote: "Speichere diese Hand als Text. Oder füge so einen Text ein, um eine Hand zurückzuholen.",
  save: "Speichern", load: "Laden", invalidText: (detail) => `Text ungültig: ${detail}`,
  payout: "Auszahlung", pots: "Töpfe", potN: (n) => `Topf ${n}`, winnings: "Gewinne",
  rawHistory: "Spielverlauf (Rohdaten)", noMoves: "Noch keine Züge.",
  botLabels: { "check-call": "Mitgeher", random: "Zufall", conservative: "Vorsichtig", aggressive: "Angriffig", probability: "Rechner", champion: "Champion" },
  botDescriptions: {
    "check-call": "Gibt nie auf und erhöht nie. Wartet ab, wenn es geht, sonst geht er mit.",
    random: "Wählt jeden erlaubten Zug rein zufällig.",
    conservative: "Gibt schwache Karten auf, wenn jemand setzt. Sonst wartet er ab oder geht mit.",
    aggressive: "Erhöht, sobald seine Karten mindestens mittelgut sind.",
    probability: "Erhöht mit starken Karten, geht mit mittleren mit, gibt schwache auf und blufft in 12 % der Fälle.",
    champion: "Der stärkste Bot hier: über viele Generationen gezüchtet und danach mit Karten getestet, die er nie gesehen hat."
  },
  difficulty: "Schwierigkeit",
  levels: { beginner: "Anfänger", easy: "Leicht", medium: "Mittel", hard: "Schwer", expert: "Experte", champion: "Champion" },
  customOpponent: "Eigener Gegner: wähle eine Stufe oder behalte deine Wahl unten.",
  evolvedLabel: (id) => `Gezüchtet ${id}`,
  evolvedDescription: (genome) => `Gezüchteter Bot: ${genome}.`,
  genome: (call, raise, bluff) => `geht mit ab ${call} · erhöht ab ${raise} · blufft ${bluff} %`,
  botsTitle: "Die Computer-Gegner", botsPickNote: "Deinen Gegner am Tisch wählst du im Tab «Spiel».",
  compareTitle: "Zwei Bots vergleichen",
  compareNote: "Jede Runde wird zweimal gespielt, mit getauschten Plätzen. So zählt Kartenglück fast nicht.",
  rounds: "Runden", startNumber: "Startzahl", startCompare: "Vergleich starten", cancel: "Abbrechen",
  runningBackground: "Läuft im Hintergrund …", isBetter: (label) => `${label} ist besser.`,
  noClearWinner: "Kein klarer Sieger. Probier es mit mehr Runden.",
  matchupSummary: (rounds, hands, seed, ties) => `${rounds} Runden · ${hands} Hände · Startzahl ${seed} · unentschieden ${ties}`,
  matchupMean: (label, mean, low, high) =>
    `${label} gewinnt pro Runde im Schnitt ${mean} Chips (ziemlich sicher zwischen ${low} und ${high}).`,
  colBot: "Bot", colChips: "Chips", colWon: "Gewonnen",
  learnTitle: "Schau einem Bot beim Lernen zu",
  learnIntro: "Hier lernt ein Bot ein Mini-Poker mit nur 3 Karten (J, Q, K). Das hat nichts mit dem Tisch links zu tun. Zwei Arten zu lernen: CFR schaut zurück und merkt sich, was es besser hätte machen sollen. Q-Learning lernt durch Belohnung: gewinnen ist gut, verlieren ist schlecht.",
  trainingRounds: "Übungsrunden", testGames: "Testspiele", train: "Trainieren", trainingBackground: "Trainiert im Hintergrund …",
  kuhnHistory: { "": "ist zuerst dran", c: "nach einem Check", b: "Gegner hat gesetzt", cb: "erst Check, dann setzt der Gegner" },
  curveTitle: "Lernkurve (CFR)",
  curveNote: "Die Zahl zeigt, wie viel ein perfekter Gegner gegen den Bot gewinnen könnte. Je kleiner, desto besser. 0 heisst: nicht zu schlagen.",
  expectedValue: (value, theory) => `Erwarteter Gewinn für den ersten Spieler: ${value} (laut Theorie: ${theory}).`,
  testTitle: "Test gegen einen vorsichtigen Gegner",
  testSummary: (games, seed, testSeed) => `${games} Spiele als erster Spieler · Startzahl Übung ${seed} · Startzahl Test ${testSeed}`,
  colChipsPerGame: "Chips pro Spiel", colWonShort: "Gew.", colLostShort: "Verl.", untrained: "Ungeübt",
  testNote: "Einen bestimmten Gegner zu schlagen heisst noch nicht, unschlagbar zu sein. Dafür zählt die Lernkurve oben.",
  learnedTitle: "Was CFR gelernt hat", colCard: "Karte", colSituation: "Situation", colBetCall: "Setzen / Mitgehen",
  betWord: "setzen", callWord: "mitgehen",
  evolveTitle: "Bots züchten",
  evolveIntro: "Wie in der Natur: Alle Bots spielen gegeneinander. Die besten überleben, die anderen fliegen raus. Jeder Überlebende bekommt Kinder, die ein bisschen anders spielen. Am Schluss wird der Champion mit neuen Karten getestet, damit es fair ist.",
  generations: "Generationen", survivors: "Überlebende", childrenPerBot: "Kinder pro Bot", roundsPerDuel: "Runden pro Duell",
  mutation: "Veränderung", startEvolve: "Zucht starten", tournamentsBackground: "Turniere laufen im Hintergrund …",
  bornIn: (generation, parent) => `geboren in Generation ${generation}${parent ? `, Elternteil ${parent}` : ""}`,
  championSeed: (seed) => `Startzahl ${seed}. Gleiche Einstellungen ergeben immer den gleichen Champion.`,
  playChampion: "Gegen den Champion spielen",
  colUncertainty: "± Unsicherheit", colResult: "Ergebnis", stays: "BLEIBT", out: "RAUS",
  newChildren: (list) => `Neue Kinder: ${list}`, childOf: (child, parent) => `${child} (von ${parent})`,
  replayTitle: "Diese Hand nochmal anschauen",
  replayNote: "Geh Schritt für Schritt durch die Hand. Das ist nur zum Anschauen. Das laufende Spiel ändert sich dabei nicht.",
  controls: "Steuerung", toStart: "Zum Anfang", stepBack: "Einen Schritt zurück", play: "Abspielen", pause: "Pause",
  stepForward: "Einen Schritt vor", toEnd: "Zum Ende", speed: "Tempo",
  stepOf: (position, last) => `Schritt ${position} von ${last}`,
  streetDealt: (street) => `${street} wurde aufgedeckt`, potPaid: "Pot wurde ausbezahlt", handStarted: "Hand hat begonnen",
  savedHandBanner: (opponent) => `Du siehst eine gespeicherte Hand gegen ${opponent}.`,
  backToLive: "Zurück zur laufenden Hand",
  coach: {
    title: "Coach",
    toggle: "Coach-Modus: meine Hände auswerten",
    hint: "Nach jeder Hand gegen den Computer sagt dir der Coach, welche Entscheidungen gut waren und welche Chips gekostet haben.",
    thinking: "Der Coach rechnet …",
    notAvailable: "Der Coach wertet Hände aus, die du von der ersten Aktion an gegen den Computer spielst.",
    mistakes: (n, total, chips) => `${n} Fehler bei ${total} ${total === 1 ? "Entscheidung" : "Entscheidungen"}, im Schnitt etwa ${chips} Chips verloren.`,
    noDecisions: "Du hattest in dieser Hand keine Entscheidung zu treffen.",
    clean: (total) => `Keine Fehler bei ${total} ${total === 1 ? "Entscheidung" : "Entscheidungen"}. Gut gespielt.`,
    line: (street, action, text) => `${street} · ${action}: ${text}`,
    goodCheck: "Gut. Check kostet nichts.",
    goodFold: (eq, need) => `Guter Fold. Du gewinnst etwa ${eq}, der Call hätte ${need} gebraucht.`,
    goodCall: (eq, need) => `Guter Call. Du gewinnst etwa ${eq} und der Call brauchte ${need}.`,
    goodRaise: (eq) => `Gutes Raise. Deine Hand gewinnt etwa ${eq}.`,
    close: (eq, need) => `Knapp. Du gewinnst etwa ${eq}, ein Call brauchte ${need}. Beides ist in Ordnung.`,
    mistakeFold: (eq, need, loss) => `Fehler. Du hast mit etwa ${eq} zum Gewinnen gefoldet, aber der Call brauchte nur ${need}. Das kostet im Schnitt etwa ${loss} Chips.`,
    mistakeCall: (eq, need, loss) => `Fehler. Du hast mit etwa ${eq} zum Gewinnen gecallt, aber der Call brauchte ${need}. Das kostet im Schnitt etwa ${loss} Chips.`,
    freeFold: (eq, loss) => `Fehler. Du hast gefoldet, obwohl Check gratis war. Deine Hand gewinnt etwa ${eq}, das verschenkt etwa ${loss} Chips.`,
    bluff: (eq) => `Bluff. Du hast mit nur etwa ${eq} zum Gewinnen erhöht. Das ist ab und zu in Ordnung.`,
    note: "Die Chancen zählen zufällige verdeckte Hände. Sie sind eine Schätzung und nicht das, was dein Gegner wirklich hält."
  },
  stats: {
    title: "Deine Zahlen",
    note: "Gezählt aus den Händen, die du gegen den Computer fertig gespielt hast. Sie werden nur in diesem Browser gespeichert und nirgends hingeschickt.",
    empty: "Noch keine fertigen Hände. Spiel eine Hand gegen den Computer, dann erscheint sie hier.",
    played: "Gespielte Hände", won: "Gewonnene Hände", net: "Chips gesamt", perHand: "Chips pro Hand",
    mixTitle: "Was du tust", habitsTitle: "Deine Gewohnheiten",
    vpip: "Spielt vor dem Flop mit", pfr: "Erhöht vor dem Flop", foldToBet: "Gibt auf, wenn gesetzt wird", aggression: "Erhöhungen pro Call", noData: "noch keine Daten",
    opponentsTitle: "Gegen jeden Gegner", colOpponent: "Gegner", colHands: "Hände", colWon: "Gewonnen", colChips: "Chips",
    recentTitle: "Letzte Hände", watch: "Ansehen",
    handLine: (date, opponent, net) => `${date} · gegen ${opponent} · ${net}`,
    skipped: (n) => n === 1 ? "1 gespeicherte Hand konnte nicht gelesen werden und wurde ausgelassen." : `${n} gespeicherte Hände konnten nicht gelesen werden und wurden ausgelassen.`,
    blocked: "Dein Browser hat das Speichern nicht erlaubt. Deine Zahlen bleiben nur, bis du die Seite schliesst oder neu lädst.",
    mistakesTotal: (n, total, chips) => `${n} Fehler bei ${total} ${total === 1 ? "Entscheidung" : "Entscheidungen"}, insgesamt etwa ${chips} Chips verloren.`,
    coachTitle: "Das hat der Coach gefunden",
    analyzing: (n) => `Der Coach rechnet noch ${n} ${n === 1 ? "Hand" : "Hände"}.`,
    bluffRate: "Erhöhungen, die Bluffs waren", worstTitle: "Grösste Fehler",
    mistakeLine: (street, action, eq, need, loss) => `${street} · ${action}: du hattest etwa ${eq}, der Call brauchte ${need} (etwa ${loss} Chips verloren)`,
    freeFoldLine: (street, loss) => `${street} · fold: Check war gratis (etwa ${loss} Chips verloren)`,
    clear: "Gespeicherte Hände löschen",
    clearAsk: (n) => `${n === 1 ? "Die gespeicherte Hand" : `Alle ${n} gespeicherten Hände`} aus diesem Browser löschen? Das lässt sich nicht rückgängig machen.`,
    clearYes: "Ja, löschen", clearNo: "Abbrechen"
  },
  review: {
    title: "Entscheidung in diesem Schritt",
    none: "Dieser Schritt ist keine Entscheidung eines Spielers. Geh zu einer Aktion oder wähle unten eine aus, um die Chancen dahinter zu sehen.",
    listTitle: "Alle Entscheidungen in dieser Hand",
    bot: "Bot", human: "Spieler",
    headline: (id, kind, action, street) => `${id} (${kind}) wählte ${action} auf dem ${street}.`,
    chips: (text, n) => `${text} ${n === 1 ? "Chip" : "Chips"}`,
    pot: (chips) => `Pot vor dem Zug: ${chips}.`,
    freeCheck: "Nichts zu bezahlen: Check war gratis.",
    toCall: (call, need) => `Ein Call kostete ${call} und musste in ${need} der Fälle gewinnen, damit er sich lohnte.`,
    equity: (win, n) => `Mit den eigenen Karten gewann die Hand etwa ${win} der simulierten Austeilungen gegen ${n === 1 ? "1 zufällige Hand" : `${n} zufällige Hände`}.`,
    computing: "Rechne…",
    note: "Die Zahlen stammen aus der aufgezeichneten Hand und aus simulierten Austeilungen, nur mit den eigenen Karten dieses Spielers und dem Brett in diesem Moment. Sie zeigen die Chancen hinter dem Zug, nicht die Überlegung des Bots."
  }
};

const fr: Dict = {
  ...en,
  tabs: { play: "Jeu", bots: "Bots", learn: "Apprendre", evolve: "Élevage", replay: "Replay", stats: "Stats", dev: "Technique" },
  language: "Langue",
  intro: { machine: "Machine de poker", insertCoin: "INSÉREZ PIÈCE", coin: "Insérer la pièce", hint: "Cliquez sur la pièce ou glissez-la dans la fente", credit: "CRÉDIT 01", opening: "OUVERTURE…", skip: "Passer »" },
  handNames: { "high-card": "Carte haute", pair: "Paire", "two-pair": "Deux paires", "three-of-a-kind": "Brelan", straight: "Quinte", flush: "Couleur", "full-house": "Full", "four-of-a-kind": "Carré", "straight-flush": "Quinte flush" },
  seatWin: "chance de gagner",
  helper: {
    open: "Ouvrir l'aide au poker", close: "Fermer l'aide au poker", title: "Aide au poker", joker: "JOKER",
    yourCards: "Vos cartes", board: "Tableau", rightNow: "Pour l'instant vous avez", winChance: "Chance de gagner",
    vsOpponents: (n: number) => n === 1 ? "contre 1 main cachée" : `contre ${n} mains cachées`,
    split: (pct: string) => `dont ${pct} de pots partagés`,
    byRiver: "Votre meilleure main à la river", computing: "Calcul…",
    noCards: "Pas encore de cartes. Distribuez une nouvelle main.", folded: "Vous vous êtes couché.", handOver: "La main est terminée. Distribuez-en une nouvelle.",
    potOdds: (call: string, pot: string, need: string) => `Pour payer ${call} dans un pot de ${pot}, il faut gagner ${need} des fois.`,
    goodCall: "Votre chance est plus élevée : payer rapporte à long terme.",
    badCall: "Votre chance est plus faible : se coucher coûte moins à long terme.",
    freeCheck: "Checker est gratuit : vous voyez la carte suivante pour rien.",
    note: (n: string) => `Estimation sur ${n} donnes simulées. L'aide ne voit jamais les cartes des autres.`,
    tableTip: "Astuce : activez « Montrer toutes les cartes » (onglet Technique) pour voir la chance de chaque place."
  },
  live: "LIVE", replayMode: "REPLAY", you: "TOI", seat: "PLACE",
  pokerTable: "Table de poker", communityCards: "Cartes communes", noCommunity: "Pas encore de cartes communes",
  pot: "Pot", hiddenCard: "Carte cachée",
  yourActions: "Tes coups", handComplete: "Main terminée", currentPlayer: "Au tour de :", yourTurn: " · à toi",
  streetsAuto: "Les cartes sont dévoilées automatiquement.", replayPaused: "Le replay est en pause à l'état chargé.",
  resumeLive: "Reprendre la partie", newHand: "Nouvelle main", resetHand: "Recommencer la main",
  result: "Résultat", winner: "Gagnant :", none: "aucun", payouts: "Gains :",
  decisionExplanation: "Explication du coup",
  templateNote: "Simple explication modèle ; elle ne change pas la partie.",
  sidePanel: "Menu latéral", modes: "Modes",
  menuCollapseLabel: "Replier le menu", menuOpenLabel: "Ouvrir le menu", menuCollapse: "Replier »", menuOpen: "« Menu",
  settings: "Réglages", players: "Joueurs", opponent: "Adversaire", playVsComputer: "Jouer contre l'ordinateur",
  passAndPlay: "Tu joues toutes les places toi-même. On ne voit que les cartes de celui qui joue.",
  howTo: "Comment jouer",
  howToSteps: (b) => [
    <>Quand c'est ton tour, clique sur un bouton sous la table : {b("Fold")} = abandonner, {b("Check")} = attendre, {b("Call")} = suivre, {b("Raise")} = relancer.</>,
    <>À la fin, les 5 meilleures cartes gagnent. Ou le dernier joueur encore en jeu.</>,
    <>{b("Nouvelle main")} distribue de nouvelles cartes.</>
  ],
  tinkerers: "Pour les bricoleurs", seedLabel: "Nombre de départ de la main (seed)",
  seedError: "Entre un nombre entier. Le même nombre donne toujours les mêmes cartes.",
  showAllCards: "Montrer toutes les cartes", explainBots: "Expliquer les coups des bots",
  speedTest: "Test de vitesse : 10 000 mains",
  speedResult: (hands, deals, ms, perSecond) =>
    `${hands} mains (${deals} donnes, chacune jouée deux fois) en ${ms} ms. Soit ${perSecond} mains par seconde.`,
  targetMet: "Objectif atteint", targetMissed: "Objectif manqué", handsPerSecond: "mains par seconde",
  speedStartFailed: (detail) => `Le test de vitesse n'a pas pu démarrer : ${detail}`,
  speedFailed: (detail) => `Échec du test de vitesse : ${detail}`,
  unreadable: "réponse illisible", unknownError: "Erreur inconnue", backgroundError: "Erreur en arrière-plan",
  saveLoad: "Sauver / Charger", saveLoadNote: "Sauvegarde cette main en texte. Ou colle un tel texte pour récupérer une main.",
  save: "Sauver", load: "Charger", invalidText: (detail) => `Texte invalide : ${detail}`,
  payout: "Paiement", pots: "Pots", potN: (n) => `Pot ${n}`, winnings: "Gains",
  rawHistory: "Historique (données brutes)", noMoves: "Aucun coup pour l'instant.",
  botLabels: { "check-call": "Suiveur", random: "Hasard", conservative: "Prudent", aggressive: "Agressif", probability: "Calculateur", champion: "Champion" },
  botDescriptions: {
    "check-call": "N'abandonne jamais et ne relance jamais. Attend si possible, sinon suit.",
    random: "Choisit un coup permis au hasard.",
    conservative: "Abandonne les cartes faibles quand quelqu'un mise. Sinon attend ou suit.",
    aggressive: "Relance dès que ses cartes sont au moins moyennes.",
    probability: "Relance avec de fortes cartes, suit avec les moyennes, abandonne les faibles et bluffe dans 12 % des cas.",
    champion: "Le bot le plus fort ici : élevé sur de nombreuses générations, puis testé sur des donnes qu'il n'avait jamais vues."
  },
  difficulty: "Difficulté",
  levels: { beginner: "Débutant", easy: "Facile", medium: "Moyen", hard: "Difficile", expert: "Expert", champion: "Champion" },
  customOpponent: "Adversaire personnalisé : choisis un niveau ou garde ton choix plus bas.",
  evolvedLabel: (id) => `Élevé ${id}`,
  evolvedDescription: (genome) => `Bot élevé : ${genome}.`,
  genome: (call, raise, bluff) => `suit dès ${call} · relance dès ${raise} · bluffe ${bluff} %`,
  botsTitle: "Les adversaires ordinateur", botsPickNote: "Tu choisis ton adversaire à la table dans l'onglet «Jeu».",
  compareTitle: "Comparer deux bots",
  compareNote: "Chaque manche est jouée deux fois, avec les places échangées. Ainsi la chance aux cartes compte à peine.",
  rounds: "Manches", startNumber: "Seed", startCompare: "Lancer la comparaison", cancel: "Annuler",
  runningBackground: "En cours en arrière-plan …", isBetter: (label) => `${label} est meilleur.`,
  noClearWinner: "Pas de vainqueur clair. Essaie avec plus de manches.",
  matchupSummary: (rounds, hands, seed, ties) => `${rounds} manches · ${hands} mains · seed ${seed} · ${ties} égalités`,
  matchupMean: (label, mean, low, high) =>
    `${label} gagne en moyenne ${mean} jetons par manche (très probablement entre ${low} et ${high}).`,
  colBot: "Bot", colChips: "Jetons", colWon: "Gagnées",
  learnTitle: "Regarde un bot apprendre",
  learnIntro: "Ici un bot apprend un mini-poker avec seulement 3 cartes (J, Q, K). Cela n'a rien à voir avec la table à gauche. Deux façons d'apprendre : CFR regarde en arrière et retient ce qu'il aurait dû mieux faire. Le Q-learning apprend par récompense : gagner c'est bien, perdre c'est mal.",
  trainingRounds: "Manches d'entraînement", testGames: "Parties de test", train: "Entraîner", trainingBackground: "Entraînement en arrière-plan …",
  kuhnHistory: { "": "joue en premier", c: "après un check", b: "l'adversaire a misé", cb: "check, puis l'adversaire mise" },
  curveTitle: "Courbe d'apprentissage (CFR)",
  curveNote: "Le nombre montre combien un adversaire parfait pourrait gagner contre le bot. Plus c'est petit, mieux c'est. 0 veut dire imbattable.",
  expectedValue: (value, theory) => `Gain attendu pour le premier joueur : ${value} (en théorie : ${theory}).`,
  testTitle: "Test contre un adversaire prudent",
  testSummary: (games, seed, testSeed) => `${games} parties en premier joueur · seed entraînement ${seed} · seed test ${testSeed}`,
  colChipsPerGame: "Jetons par partie", colWonShort: "Gag.", colLostShort: "Perd.", untrained: "Non entraîné",
  testNote: "Battre un adversaire précis ne veut pas dire être imbattable. Pour ça, c'est la courbe ci-dessus qui compte.",
  learnedTitle: "Ce que CFR a appris", colCard: "Carte", colSituation: "Situation", colBetCall: "Miser / Suivre",
  betWord: "miser", callWord: "suivre",
  evolveTitle: "Élever des bots",
  evolveIntro: "Comme dans la nature : tous les bots jouent les uns contre les autres. Les meilleurs survivent, les autres sont éliminés. Chaque survivant a des enfants qui jouent un peu différemment. À la fin, le champion est testé avec de nouvelles cartes, pour que ce soit juste.",
  generations: "Générations", survivors: "Survivants", childrenPerBot: "Enfants par bot", roundsPerDuel: "Manches par duel",
  mutation: "Mutation", startEvolve: "Lancer l'élevage", tournamentsBackground: "Tournois en arrière-plan …",
  bornIn: (generation, parent) => `né à la génération ${generation}${parent ? `, parent ${parent}` : ""}`,
  championSeed: (seed) => `Seed ${seed}. Les mêmes réglages donnent toujours le même champion.`,
  playChampion: "Jouer contre le champion", generation: (n) => `Génération ${n}`,
  colUncertainty: "± Incertitude", colResult: "Résultat", stays: "RESTE", out: "ÉLIMINÉ",
  newChildren: (list) => `Nouveaux enfants : ${list}`, childOf: (child, parent) => `${child} (de ${parent})`,
  replayTitle: "Revoir cette main",
  replayNote: "Parcours la main pas à pas. C'est seulement pour regarder. La partie en cours ne change pas.",
  controls: "Commandes", toStart: "Au début", stepBack: "Un pas en arrière", play: "Lire", pause: "Pause",
  stepForward: "Un pas en avant", toEnd: "À la fin", speed: "Vitesse",
  stepOf: (position, last) => `Étape ${position} sur ${last}`,
  streetDealt: (street) => `${street} a été dévoilé`, potPaid: "Le pot a été payé", handStarted: "La main a commencé",
  savedHandBanner: (opponent) => `Tu regardes une main enregistrée contre ${opponent}.`,
  backToLive: "Retour à la main en cours",
  coach: {
    title: "Coach",
    toggle: "Mode coach : analyser mes mains",
    hint: "Après chaque main contre l'ordinateur, le coach te dit quelles décisions étaient bonnes et lesquelles ont coûté des jetons.",
    thinking: "Le coach calcule …",
    notAvailable: "Le coach analyse les mains que tu joues contre l'ordinateur dès le premier coup.",
    mistakes: (n, total, chips) => `${n} ${n === 1 ? "erreur" : "erreurs"} sur ${total} ${total === 1 ? "décision" : "décisions"}, environ ${chips} jetons perdus en moyenne.`,
    noDecisions: "Tu n'as eu aucune décision à prendre dans cette main.",
    clean: (total) => `Aucune erreur sur ${total} ${total === 1 ? "décision" : "décisions"}. Bien joué.`,
    line: (street, action, text) => `${street} · ${action} : ${text}`,
    goodCheck: "Bien. Checker ne coûte rien.",
    goodFold: (eq, need) => `Bon fold. Tu gagnes environ ${eq} et le call demandait ${need}.`,
    goodCall: (eq, need) => `Bon call. Tu gagnes environ ${eq} et le call demandait ${need}.`,
    goodRaise: (eq) => `Bonne relance. Ta main gagne environ ${eq}.`,
    close: (eq, need) => `Serré. Tu gagnes environ ${eq} et un call demandait ${need} : les deux choix se valent.`,
    mistakeFold: (eq, need, loss) => `Erreur. Tu as foldé avec environ ${eq} de gagner, alors que le call demandait seulement ${need}. Cela coûte environ ${loss} jetons en moyenne.`,
    mistakeCall: (eq, need, loss) => `Erreur. Tu as callé avec environ ${eq} de gagner, alors que le call demandait ${need}. Cela coûte environ ${loss} jetons en moyenne.`,
    freeFold: (eq, loss) => `Erreur. Tu as foldé alors que checker était gratuit. Ta main gagne environ ${eq}, soit environ ${loss} jetons offerts.`,
    bluff: (eq) => `Bluff. Tu as relancé avec seulement environ ${eq} de gagner. C'est bien de temps en temps.`,
    note: "Les chances comptent des mains cachées au hasard : c'est une estimation, pas ce que ton adversaire a vraiment."
  },
  stats: {
    title: "Tes chiffres",
    note: "Comptés à partir des mains que tu as terminées contre l'ordinateur. Elles sont enregistrées seulement dans ce navigateur et ne sont jamais envoyées ailleurs.",
    empty: "Aucune main terminée pour l'instant. Joue une main contre l'ordinateur et elle apparaîtra ici.",
    played: "Mains jouées", won: "Mains gagnées", net: "Jetons au total", perHand: "Jetons par main",
    mixTitle: "Ce que tu fais", habitsTitle: "Tes habitudes",
    vpip: "Joue avant le flop", pfr: "Relance avant le flop", foldToBet: "Abandonne face à une mise", aggression: "Relances par call", noData: "pas encore de données",
    opponentsTitle: "Contre chaque adversaire", colOpponent: "Adversaire", colHands: "Mains", colWon: "Gagnées", colChips: "Jetons",
    recentTitle: "Dernières mains", watch: "Voir",
    handLine: (date, opponent, net) => `${date} · contre ${opponent} · ${net}`,
    skipped: (n) => n === 1 ? "1 main enregistrée était illisible et a été laissée de côté." : `${n} mains enregistrées étaient illisibles et ont été laissées de côté.`,
    blocked: "Ton navigateur n'a pas permis l'enregistrement : tes chiffres restent seulement jusqu'à la fermeture ou au rechargement de la page.",
    mistakesTotal: (n, total, chips) => `${n} ${n === 1 ? "erreur" : "erreurs"} sur ${total} ${total === 1 ? "décision" : "décisions"}, environ ${chips} jetons perdus au total.`,
    coachTitle: "Ce que le coach a trouvé",
    analyzing: (n) => `Le coach compte encore ${n} ${n === 1 ? "main" : "mains"}.`,
    bluffRate: "Relances qui étaient des bluffs", worstTitle: "Plus grosses erreurs",
    mistakeLine: (street, action, eq, need, loss) => `${street} · ${action} : tu avais environ ${eq}, le call demandait ${need} (environ ${loss} jetons perdus)`,
    freeFoldLine: (street, loss) => `${street} · fold : checker était gratuit (environ ${loss} jetons perdus)`,
    clear: "Effacer les mains enregistrées",
    clearAsk: (n) => `Supprimer ${n === 1 ? "la main enregistrée" : `les ${n} mains enregistrées`} de ce navigateur ? Impossible d'annuler.`,
    clearYes: "Oui, supprimer", clearNo: "Annuler"
  },
  review: {
    title: "Décision à cette étape",
    none: "Cette étape n'est pas une décision d'un joueur. Va sur une action, ou choisis-en une plus bas, pour voir les chances derrière.",
    listTitle: "Toutes les décisions de cette main",
    bot: "bot", human: "joueur",
    headline: (id, kind, action, street) => `${id} (${kind}) a choisi ${action} au ${street}.`,
    chips: (text, n) => `${text} ${n === 1 ? "jeton" : "jetons"}`,
    pot: (chips) => `Pot avant le coup : ${chips}.`,
    freeCheck: "Rien à payer : le check était gratuit.",
    toCall: (call, need) => `Un call coûtait ${call} et devait gagner ${need} du temps pour être rentable.`,
    equity: (win, n) => `Avec ses propres cartes, la main gagnait environ ${win} des donnes simulées contre ${n === 1 ? "1 main aléatoire" : `${n} mains aléatoires`}.`,
    computing: "Calcul…",
    note: "Les chiffres viennent de la main enregistrée et de donnes simulées, avec seulement les cartes de ce joueur et le board à ce moment. Ils montrent les chances derrière le coup, pas le raisonnement du bot."
  }
};

const it: Dict = {
  ...en,
  tabs: { play: "Gioco", bots: "Bot", learn: "Imparare", evolve: "Selezione", replay: "Replay", stats: "Dati", dev: "Tecnica" },
  language: "Lingua",
  intro: { machine: "Macchina da poker", insertCoin: "INSERISCI MONETA", coin: "Inserisci la moneta", hint: "Clicca sulla moneta o trascinala nella fessura", credit: "CREDITO 01", opening: "APERTURA TAVOLO…", skip: "Salta »" },
  handNames: { "high-card": "Carta alta", pair: "Coppia", "two-pair": "Doppia coppia", "three-of-a-kind": "Tris", straight: "Scala", flush: "Colore", "full-house": "Full", "four-of-a-kind": "Poker", "straight-flush": "Scala colore" },
  seatWin: "probabilità di vincere",
  helper: {
    open: "Apri l'aiuto poker", close: "Chiudi l'aiuto poker", title: "Aiuto poker", joker: "JOLLY",
    yourCards: "Le tue carte", board: "Tavolo", rightNow: "Adesso hai", winChance: "Probabilità di vincere",
    vsOpponents: (n: number) => n === 1 ? "contro 1 mano coperta" : `contro ${n} mani coperte`,
    split: (pct: string) => `di cui ${pct} da piatti divisi`,
    byRiver: "La tua mano migliore al river", computing: "Calcolo…",
    noCards: "Non hai ancora carte. Distribuisci una nuova mano.", folded: "Hai lasciato questa mano.", handOver: "La mano è finita. Distribuiscine una nuova.",
    potOdds: (call: string, pot: string, need: string) => `Per pagare ${call} in un piatto di ${pot} devi vincere ${need} delle volte.`,
    goodCall: "La tua probabilità è più alta: pagare conviene a lungo andare.",
    badCall: "La tua probabilità è più bassa: lasciare costa meno a lungo andare.",
    freeCheck: "Il check è gratis: vedi la prossima carta senza pagare.",
    note: (n: string) => `Stima su ${n} mani simulate. L'aiuto non vede mai le carte degli altri.`,
    tableTip: "Consiglio: attiva «Mostra tutte le carte» (scheda Tecnica) per vedere la probabilità di ogni posto."
  },
  live: "LIVE", replayMode: "REPLAY", you: "TU", seat: "POSTO",
  pokerTable: "Tavolo da poker", communityCards: "Carte comuni", noCommunity: "Ancora nessuna carta comune",
  pot: "Piatto", hiddenCard: "Carta coperta",
  yourActions: "Le tue mosse", handComplete: "Mano finita", currentPlayer: "Tocca a:", yourTurn: " · tocca a te",
  streetsAuto: "Le carte vengono scoperte automaticamente.", replayPaused: "Il replay è in pausa allo stato caricato.",
  resumeLive: "Riprendi la partita", newHand: "Nuova mano", resetHand: "Ricomincia la mano",
  result: "Risultato", winner: "Vincitore:", none: "nessuno", payouts: "Vincite:",
  decisionExplanation: "Spiegazione della mossa",
  templateNote: "Solo una spiegazione modello; non cambia la partita.",
  sidePanel: "Menu laterale", modes: "Modalità",
  menuCollapseLabel: "Chiudi il menu", menuOpenLabel: "Apri il menu", menuCollapse: "Chiudi »", menuOpen: "« Menu",
  settings: "Impostazioni", players: "Giocatori", opponent: "Avversario", playVsComputer: "Gioca contro il computer",
  passAndPlay: "Giochi tu tutti i posti. Si vedono solo le carte di chi deve giocare.",
  howTo: "Come si gioca",
  howToSteps: (b) => [
    <>Quando tocca a te, clicca un pulsante sotto il tavolo: {b("Fold")} = lasciare, {b("Check")} = aspettare, {b("Call")} = vedere, {b("Raise")} = rilanciare.</>,
    <>Alla fine vincono le 5 carte migliori. Oppure chi è rimasto per ultimo in gioco.</>,
    <>Con {b("Nuova mano")} arrivano nuove carte.</>
  ],
  tinkerers: "Per smanettoni", seedLabel: "Numero di partenza della mano (seed)",
  seedError: "Inserisci un numero intero. Lo stesso numero dà sempre le stesse carte.",
  showAllCards: "Mostra tutte le carte", explainBots: "Spiega le mosse dei bot",
  speedTest: "Test di velocità: 10'000 mani",
  speedResult: (hands, deals, ms, perSecond) =>
    `${hands} mani (${deals} distribuzioni, ognuna giocata due volte) in ${ms} ms. Sono ${perSecond} mani al secondo.`,
  targetMet: "Obiettivo raggiunto", targetMissed: "Obiettivo mancato", handsPerSecond: "mani al secondo",
  speedStartFailed: (detail) => `Il test di velocità non è partito: ${detail}`,
  speedFailed: (detail) => `Test di velocità fallito: ${detail}`,
  unreadable: "risposta illeggibile", unknownError: "Errore sconosciuto", backgroundError: "Errore in background",
  saveLoad: "Salva / Carica", saveLoadNote: "Salva questa mano come testo. Oppure incolla un testo così per riprendere una mano.",
  save: "Salva", load: "Carica", invalidText: (detail) => `Testo non valido: ${detail}`,
  payout: "Pagamento", pots: "Piatti", potN: (n) => `Piatto ${n}`, winnings: "Vincite",
  rawHistory: "Cronologia (dati grezzi)", noMoves: "Ancora nessuna mossa.",
  botLabels: { "check-call": "Seguace", random: "Caso", conservative: "Prudente", aggressive: "Aggressivo", probability: "Calcolatore", champion: "Campione" },
  botDescriptions: {
    "check-call": "Non lascia mai e non rilancia mai. Aspetta se può, altrimenti vede.",
    random: "Sceglie una mossa permessa del tutto a caso.",
    conservative: "Lascia le carte deboli quando qualcuno punta. Altrimenti aspetta o vede.",
    aggressive: "Rilancia appena le sue carte sono almeno medie.",
    probability: "Rilancia con carte forti, vede con quelle medie, lascia quelle deboli e bluffa nel 12 % dei casi.",
    champion: "Il bot più forte qui: selezionato per molte generazioni e poi provato su mani mai viste."
  },
  difficulty: "Difficoltà",
  levels: { beginner: "Principiante", easy: "Facile", medium: "Medio", hard: "Difficile", expert: "Esperto", champion: "Campione" },
  customOpponent: "Avversario personalizzato: scegli un livello o tieni la tua scelta qui sotto.",
  evolvedLabel: (id) => `Selezionato ${id}`,
  evolvedDescription: (genome) => `Bot selezionato: ${genome}.`,
  genome: (call, raise, bluff) => `vede da ${call} · rilancia da ${raise} · bluffa ${bluff} %`,
  botsTitle: "Gli avversari computer", botsPickNote: "Il tuo avversario al tavolo lo scegli nella scheda «Gioco».",
  compareTitle: "Confronta due bot",
  compareNote: "Ogni round si gioca due volte, con i posti scambiati. Così la fortuna con le carte conta poco.",
  rounds: "Round", startNumber: "Seed", startCompare: "Avvia il confronto", cancel: "Annulla",
  runningBackground: "In corso in background …", isBetter: (label) => `${label} è migliore.`,
  noClearWinner: "Nessun vincitore chiaro. Prova con più round.",
  matchupSummary: (rounds, hands, seed, ties) => `${rounds} round · ${hands} mani · seed ${seed} · ${ties} pareggi`,
  matchupMean: (label, mean, low, high) =>
    `${label} vince in media ${mean} fiches per round (molto probabilmente tra ${low} e ${high}).`,
  colBot: "Bot", colChips: "Fiches", colWon: "Vinte",
  learnTitle: "Guarda un bot che impara",
  learnIntro: "Qui un bot impara un mini-poker con solo 3 carte (J, Q, K). Non ha niente a che fare con il tavolo a sinistra. Due modi di imparare: CFR guarda indietro e ricorda cosa avrebbe dovuto fare meglio. Il Q-learning impara con le ricompense: vincere è bene, perdere è male.",
  trainingRounds: "Round di allenamento", testGames: "Partite di test", train: "Allena", trainingBackground: "Allenamento in background …",
  kuhnHistory: { "": "gioca per primo", c: "dopo un check", b: "l'avversario ha puntato", cb: "check, poi l'avversario punta" },
  curveTitle: "Curva di apprendimento (CFR)",
  curveNote: "Il numero mostra quanto un avversario perfetto potrebbe vincere contro il bot. Più è piccolo, meglio è. 0 vuol dire imbattibile.",
  expectedValue: (value, theory) => `Vincita attesa per il primo giocatore: ${value} (in teoria: ${theory}).`,
  testTitle: "Test contro un avversario prudente",
  testSummary: (games, seed, testSeed) => `${games} partite come primo giocatore · seed allenamento ${seed} · seed test ${testSeed}`,
  colChipsPerGame: "Fiches per partita", colWonShort: "Vinte", colLostShort: "Perse", untrained: "Non allenato",
  testNote: "Battere un avversario preciso non vuol dire essere imbattibile. Per questo conta la curva qui sopra.",
  learnedTitle: "Cosa ha imparato CFR", colCard: "Carta", colSituation: "Situazione", colBetCall: "Puntare / Vedere",
  betWord: "puntare", callWord: "vedere",
  evolveTitle: "Allevare bot",
  evolveIntro: "Come in natura: tutti i bot giocano tra loro. I migliori sopravvivono, gli altri sono fuori. Ogni sopravvissuto ha figli che giocano un po' diversamente. Alla fine il campione viene testato con carte nuove, perché sia giusto.",
  generations: "Generazioni", survivors: "Sopravvissuti", childrenPerBot: "Figli per bot", roundsPerDuel: "Round per duello",
  mutation: "Mutazione", startEvolve: "Avvia la selezione", tournamentsBackground: "Tornei in corso in background …",
  champion: (id) => `Campione: ${id}`,
  bornIn: (generation, parent) => `nato nella generazione ${generation}${parent ? `, genitore ${parent}` : ""}`,
  championSeed: (seed) => `Seed ${seed}. Le stesse impostazioni danno sempre lo stesso campione.`,
  playChampion: "Gioca contro il campione", generation: (n) => `Generazione ${n}`,
  colUncertainty: "± Incertezza", colResult: "Risultato", stays: "RESTA", out: "FUORI",
  newChildren: (list) => `Nuovi figli: ${list}`, childOf: (child, parent) => `${child} (da ${parent})`,
  replayTitle: "Rivedi questa mano",
  replayNote: "Scorri la mano passo dopo passo. Serve solo a guardare. La partita in corso non cambia.",
  controls: "Comandi", toStart: "All'inizio", stepBack: "Un passo indietro", play: "Riproduci", pause: "Pausa",
  stepForward: "Un passo avanti", toEnd: "Alla fine", speed: "Velocità",
  stepOf: (position, last) => `Passo ${position} di ${last}`,
  streetDealt: (street) => `${street} è stato scoperto`, potPaid: "Il piatto è stato pagato", handStarted: "La mano è iniziata",
  savedHandBanner: (opponent) => `Stai guardando una mano salvata contro ${opponent}.`,
  backToLive: "Torna alla mano in corso",
  coach: {
    title: "Coach",
    toggle: "Modalità coach: analizza le mie mani",
    hint: "Dopo ogni mano contro il computer, il coach ti dice quali decisioni erano buone e quali sono costate fiches.",
    thinking: "Il coach sta calcolando …",
    notAvailable: "Il coach analizza le mani che giochi contro il computer fin dalla prima mossa.",
    mistakes: (n, total, chips) => `${n} ${n === 1 ? "errore" : "errori"} su ${total} ${total === 1 ? "decisione" : "decisioni"}, circa ${chips} fiches perse in media.`,
    noDecisions: "Non hai avuto decisioni da prendere in questa mano.",
    clean: (total) => `Nessun errore su ${total} ${total === 1 ? "decisione" : "decisioni"}. Ben giocato.`,
    line: (street, action, text) => `${street} · ${action}: ${text}`,
    goodCheck: "Bene. Il check non costa nulla.",
    goodFold: (eq, need) => `Buon fold. Vinci circa ${eq} e il call richiedeva ${need}.`,
    goodCall: (eq, need) => `Buon call. Vinci circa ${eq} e il call richiedeva ${need}.`,
    goodRaise: (eq) => `Buon rilancio. La tua mano vince circa ${eq}.`,
    close: (eq, need) => `Al limite. Vinci circa ${eq} e un call richiedeva ${need}: va bene in entrambi i modi.`,
    mistakeFold: (eq, need, loss) => `Errore. Hai foldato con circa ${eq} di vincere, ma il call richiedeva solo ${need}. Costa circa ${loss} fiches in media.`,
    mistakeCall: (eq, need, loss) => `Errore. Hai callato con circa ${eq} di vincere, ma il call richiedeva ${need}. Costa circa ${loss} fiches in media.`,
    freeFold: (eq, loss) => `Errore. Hai foldato anche se il check era gratis. La tua mano vince circa ${eq}: regali circa ${loss} fiches.`,
    bluff: (eq) => `Bluff. Hai rilanciato con solo circa ${eq} di vincere. Va bene ogni tanto.`,
    note: "Le probabilità contano mani nascoste casuali: sono una stima, non ciò che ha davvero il tuo avversario."
  },
  stats: {
    title: "I tuoi numeri",
    note: "Contati dalle mani che hai finito contro il computer. Sono salvate solo in questo browser e non vengono mai inviate altrove.",
    empty: "Ancora nessuna mano finita. Gioca una mano contro il computer e comparirà qui.",
    played: "Mani giocate", won: "Mani vinte", net: "Fiches in totale", perHand: "Fiches per mano",
    mixTitle: "Cosa fai", habitsTitle: "Le tue abitudini",
    vpip: "Gioca prima del flop", pfr: "Rilancia prima del flop", foldToBet: "Lascia di fronte a una puntata", aggression: "Rilanci per call", noData: "ancora nessun dato",
    opponentsTitle: "Contro ogni avversario", colOpponent: "Avversario", colHands: "Mani", colWon: "Vinte", colChips: "Fiches",
    recentTitle: "Ultime mani", watch: "Guarda",
    handLine: (date, opponent, net) => `${date} · contro ${opponent} · ${net}`,
    skipped: (n) => n === 1 ? "1 mano salvata non si poteva leggere ed è stata esclusa." : `${n} mani salvate non si potevano leggere e sono state escluse.`,
    blocked: "Il tuo browser non ha permesso di salvare, quindi i tuoi numeri restano solo finché non chiudi o ricarichi la pagina.",
    mistakesTotal: (n, total, chips) => `${n} ${n === 1 ? "errore" : "errori"} su ${total} ${total === 1 ? "decisione" : "decisioni"}, circa ${chips} fiches perse in totale.`,
    coachTitle: "Cosa ha trovato il coach",
    analyzing: (n) => `Il coach sta ancora contando ${n} ${n === 1 ? "mano" : "mani"}.`,
    bluffRate: "Rilanci che erano bluff", worstTitle: "Errori più grandi",
    mistakeLine: (street, action, eq, need, loss) => `${street} · ${action}: avevi circa ${eq}, il call richiedeva ${need} (circa ${loss} fiches perse)`,
    freeFoldLine: (street, loss) => `${street} · fold: il check era gratis (circa ${loss} fiches perse)`,
    clear: "Cancella le mani salvate",
    clearAsk: (n) => `Eliminare ${n === 1 ? "la mano salvata" : `tutte le ${n} mani salvate`} da questo browser? Non si può annullare.`,
    clearYes: "Sì, elimina", clearNo: "Annulla"
  },
  review: {
    title: "Decisione in questo passo",
    none: "Questo passo non è una decisione di un giocatore. Vai a un'azione, o scegline una qui sotto, per vedere le probabilità.",
    listTitle: "Tutte le decisioni di questa mano",
    bot: "bot", human: "giocatore",
    headline: (id, kind, action, street) => `${id} (${kind}) ha scelto ${action} al ${street}.`,
    chips: (text, n) => `${text} ${n === 1 ? "fiche" : "fiches"}`,
    pot: (chips) => `Piatto prima della mossa: ${chips}.`,
    freeCheck: "Niente da pagare: il check era gratis.",
    toCall: (call, need) => `Un call costava ${call} e doveva vincere ${need} delle volte per andare in pari.`,
    equity: (win, n) => `Con le sue carte la mano vinceva circa ${win} delle distribuzioni simulate contro ${n === 1 ? "1 mano casuale" : `${n} mani casuali`}.`,
    computing: "Calcolo…",
    note: "I numeri vengono dalla mano registrata e da distribuzioni simulate, con le sole carte di questo giocatore e il board in quel momento. Mostrano le probabilità dietro la mossa, non il ragionamento del bot."
  }
};

export const DICTS: Record<Lang, Dict> = { en, de, fr, it };

export type I18n = Dict & {
  lang: Lang;
  /** Number formatting in the chosen language. */
  num: (value: number, digits?: number) => string;
  /** Short date and time in the chosen language. */
  date: (milliseconds: number) => string;
  botLabel: (id: string) => string;
  botDescription: (id: string) => string;
  describeGenome: (genome: HeuristicGenome) => string;
};

export function makeI18n(lang: Lang): I18n {
  const dict = DICTS[lang];
  const locale = LOCALES[lang];
  const num = (value: number, digits?: number) => digits === undefined
    ? value.toLocaleString(locale)
    : value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const date = (milliseconds: number) => new Date(milliseconds).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" });
  const describeGenome = (genome: HeuristicGenome) =>
    dict.genome(genome.callThreshold.toFixed(2), genome.raiseThreshold.toFixed(2), (genome.bluffFrequency * 100).toFixed(0));
  return {
    ...dict,
    lang,
    num,
    date,
    describeGenome,
    // Evolved bots are named after their id; built-in bots have translated names.
    botLabel: (id) => dict.botLabels[id] ?? dict.evolvedLabel(id),
    botDescription: (id) => dict.botDescriptions[id] ?? id
  };
}

/** First supported language from the browser settings, English otherwise. */
export function detectLang(languages: readonly string[]): Lang {
  for (const tag of languages) {
    const base = tag.toLowerCase().split("-")[0] as Lang;
    if (LANGS.includes(base)) return base;
  }
  return "en";
}

const STORAGE_KEY = "ai-poker-lang";

export function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && (LANGS as readonly string[]).includes(saved)) return saved as Lang;
  } catch {
    // Storage can be blocked (private mode); fall back to the browser language.
  }
  return typeof navigator === "undefined" ? "en" : detectLang(navigator.languages ?? [navigator.language]);
}

export function saveLang(lang: Lang): void {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // Not saved; the choice still applies for this visit.
  }
}

const I18nContext = createContext<I18n>(makeI18n("en"));
export const I18nProvider = I18nContext.Provider;
export const useI18n = () => useContext(I18nContext);
