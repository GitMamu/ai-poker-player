import { CASINO, DREISPITZ, FHMM, FHMM_HEIGHT, KLYBECK, NOVARTIS, RATHAUS, ROCHE, STUECKI, UNI } from "../../src/world/layout.js";

/**
 * THE PRESENTATION'S CONTENT, in German and English. The DE / EN switch (or the L key) picks which
 * one shows; German is the default.
 *
 * Each station is a place on the map. Click its building (or press → on the map) and the camera
 * flies there, then its slides open out of the building. Order here = order of the talk.
 *
 * A slide can be:
 *   { title, subtitle }                     a title slide
 *   { title, bullets: [...] }               a bullet slide
 *   { title, text }                         a paragraph
 *   { title, bullets/text, image }          text left, picture right
 *   { image: "slides/fhmm/1.png", full: true }   a whole slide exported from PowerPoint/Keynote
 *
 * Every text is written as t("Deutsch", "English").
 */

export type Lang = "de" | "en";
export type Text = { de: string; en: string };
export const t = (de: string, en: string): Text => ({ de, en });

export const DECK = {
  title: "ai-poker-player-slides",
  subtitle: "17.12.2026",
  hint: t("Gebäude anklicken oder → drücken", "Click a building, or press → to start"),
  back: t("Zurück zur Karte", "Back to map"),
  fullscreen: t("F Vollbild · L Sprache", "F fullscreen · L language")
};

export type Slide = {
  title?: Text;
  subtitle?: Text;
  text?: Text;
  bullets?: Text[];
  image?: string;
  /** The image is the whole slide (an exported pptx slide). */
  full?: boolean;
};

/** A ground rectangle and its tallest height: what the camera frames, and where a click counts. */
export type Frame = { minX: number; maxX: number; minZ: number; maxZ: number; height: number };

export type Station = {
  id: string;
  /** The short name on the pin over the building (a place name, the same in both languages). */
  label: string;
  color: string;
  frame: Frame;
  slides: Slide[];
};

export const STATIONS: Station[] = [
  {
    id: "fhmm",
    label: "FHNW",
    color: "#7fd1ff",
    frame: { minX: FHMM.plaza.minX, maxX: DREISPITZ.helsinki.maxX, minZ: DREISPITZ.rail.tracks[0], maxZ: DREISPITZ.platz.maxZ, height: FHMM_HEIGHT },
    slides: [
      {
        title: t("Wie entscheidet eine KI, wenn sie nicht alles sieht?", "How does an AI decide when it can't see everything?"),
        subtitle: t("AI Poker Player · 17.12.2026", "AI Poker Player · 17.12.2026")
      },
      {
        title: t("Wer hat schon einmal Poker gespielt?", "Who here has played poker?"),
        bullets: [
          t("Im Schach sieht der Computer das ganze Brett.", "In chess, the computer sees the whole board."),
          t("Im Poker sieht er deine Karten nicht, Glück spielt mit, und Bluffen funktioniert.", "In poker it can't see your cards, luck plays a part, and bluffing works."),
          t("Die richtige Antwort lässt sich nicht einfach ausrechnen: Die KI muss mit Unsicherheit umgehen.", "It can't just calculate the right answer: the AI has to deal with not knowing.")
        ]
      },
      {
        title: t("Inhalt", "Contents"),
        bullets: [
          t("1 · Einleitung   2 · Die Idee   3 · Recherche   4 · Entwicklung", "1 · Introduction   2 · The idea   3 · Research   4 · Development"),
          t("5 · Resultate   6 · Business Case   7 · Ausblick   8 · Lessons Learned", "5 · Results   6 · Business case   7 · Outlook   8 · Lessons learned")
        ]
      },
      {
        title: t("Probiert es selbst aus", "Try it yourself"),
        text: t(
          "ai-poker-player.vercel.app: im Browser, auf dem Handy oder Laptop, ohne Installation und ohne Konto.",
          "ai-poker-player.vercel.app: in the browser, on a phone or laptop, with no install and no account."
        )
      }
    ]
  },
  {
    id: "casino",
    label: "AI Casino",
    color: "#ff7a8a",
    frame: { ...CASINO.forecourt, height: CASINO.height },
    slides: [
      { title: t("Die Idee", "The idea"), subtitle: t("Von jeder Art KI eine bauen und sie fair gegeneinander spielen lassen", "Build one of each kind of AI and let them play each other fairly") },
      {
        title: t("Was wir bauen wollten", "What we set out to build"),
        bullets: [
          t("Ein Pokerspiel im Browser gegen KI-Gegner", "A poker game in the browser against AI opponents"),
          t("Jede Schwierigkeitsstufe ist eine andere Art, wie eine KI entscheidet", "Each difficulty level is a different way for an AI to decide"),
          t("Jeder Bot erklärt seine Züge", "Every bot explains its moves"),
          t("Ein neuer Bot zählt nur, wenn er nachweislich besser ist", "A new bot only counts if it is proven better")
        ]
      },
      {
        title: t("Warum gerade Poker?", "Why poker?"),
        bullets: [
          t("Versteckte Information: Man sieht die Karten der anderen nicht", "Hidden information: you can't see the other players' cards"),
          t("Zufall: Auch ein schlechter Spieler gewinnt manchmal", "Luck: even a bad player wins sometimes"),
          t("Ein Gegenüber, das bluffen und sich anpassen kann", "An opponent who can bluff and adapt"),
          t("Genau wie viele echte Entscheidungen in Wirtschaft und Alltag", "Just like many real decisions in business and everyday life")
        ]
      },
      {
        title: t("Der Business Case", "The business case"),
        bullets: [
          t("Wir bauen nicht nur einen Pokerbot, sondern eine Methode: trainieren, fair testen, nur Besseres übernehmen, Entscheidungen erklären", "We are not just building a poker bot but a method: train, test fairly, keep only what is better, explain every decision"),
          t("Poker ist unser sicheres Testlabor: klare Regeln, messbare Resultate, kein echtes Geld", "Poker is our safe test lab: clear rules, measurable results, no real money"),
          t("Die gleiche Methode lässt sich auf andere Bereiche übertragen (Kapitel 6)", "The same method carries over to other domains (chapter 6)")
        ]
      }
    ]
  },
  {
    id: "roche",
    label: "Roche Towers",
    color: "#6fe0d0",
    frame: { ...ROCHE.area, height: 80 },
    slides: [
      { title: t("Recherche", "Research"), subtitle: t("Vier Arten, wie eine KI entscheiden kann", "Four ways an AI can decide") },
      {
        title: t("Vier Ansätze", "Four approaches"),
        bullets: [
          t("Feste Regeln: von Menschen geschrieben, z. B. «spiele nur gute Karten»", "Fixed rules: written by people, e.g. \"only play good cards\""),
          t("Evolution: viele Bots spielen gegeneinander, die besten überleben und werden weitergezüchtet", "Evolution: many bots play each other, the best survive and are bred further"),
          t("Vorausdenken: die Hand vor jedem Zug rund 200-mal im Kopf durchspielen", "Thinking ahead: play the hand out about 200 times in its head before each move"),
          t("Lernen aus Erfahrung: ein neuronales Netz, das aus Millionen Händen lernt", "Learning from experience: a neural network that learns from millions of hands")
        ]
      },
      {
        title: t("Dazu: ein Sprachmodell", "Plus: a language model"),
        text: t(
          "Ein kleines Sprachmodell, ähnlich wie ChatGPT, aber klein genug für den Browser. Es spielt mit, redet am Tisch und erklärt seine Züge in ganzen Sätzen.",
          "A small language model, like ChatGPT but small enough to run in the browser. It plays, talks at the table and explains its moves in full sentences."
        )
      },
      {
        title: t("Das Problem: Glück", "The problem: luck"),
        text: t(
          "Ein schlechter Bot kann ein paar Hände durch Glück gewinnen. Deshalb spielen bei uns alle Bots dieselben Karten mit getauschten Plätzen, und wir geben an, wie sicher ein Resultat ist. «Besser» heisst bei uns wirklich besser, nicht glücklicher.",
          "A bad bot can win a few hands by luck. So all our bots play the same cards with the seats swapped, and we state how sure each result is. \"Better\" means really better, not luckier."
        )
      }
    ]
  },
  {
    id: "stuecki",
    label: "Stücki Park",
    color: "#ffcf7a",
    frame: { ...STUECKI.campus, height: 26 },
    slides: [
      { title: t("Entwicklung", "Development"), subtitle: t("Was wir gebaut haben", "What we built") },
      {
        title: t("Das Spiel", "The game"),
        bullets: [
          t("Texas Hold'em für 2 bis 8 Spieler, direkt im Browser, ohne Server", "Texas Hold'em for 2 to 8 players, right in the browser, no server"),
          t("Hände nachspielen, Statistiken, ein Coach und vier Sprachen", "Hand replays, statistics, a coach and four languages"),
          t("Bot-Arena: bis zu 12 Bots spielen gegeneinander auf denselben Karten", "Bot arena: up to 12 bots play each other on the same cards"),
          t("Live-Evolution: Bots Generation für Generation züchten und zuschauen", "Live evolution: breed bots generation by generation and watch")
        ]
      },
      {
        title: t("Acht Gegner, acht Stufen", "Eight opponents, eight levels"),
        bullets: [
          t("Anfänger bis Experte: feste Regeln, von zufällig bis rechnend", "Beginner to Expert: fixed rules, from random to calculating"),
          t("Champion: der beste Bot aus der Evolution", "Champion: the best bot bred by evolution"),
          t("Master: der Denker, spielt jede Hand im Kopf durch", "Master: the Thinker, plays every hand out in its head"),
          t("Grandmaster: unser trainiertes neuronales Netz", "Grandmaster: our trained neural network")
        ]
      },
      {
        title: t("So haben wir das Modell trainiert", "How we trained the model"),
        bullets: [
          t("1 · Nachahmen: das Netz kopiert die Züge des Denkers", "1 · Imitation: the network copies the Thinker's moves"),
          t("2 · Selbstspiel: es spielt gegen sich selbst und andere Bots und lernt aus Sieg und Niederlage", "2 · Self-play: it plays itself and other bots and learns from winning and losing"),
          t("3 · Evolution: sechs Kopien im Turnier, nur die beste überlebt", "3 · Evolution: six copies in a tournament, only the best survives"),
          t("4 · Liga: Gegner, deren einzige Aufgabe es ist, Schwächen zu finden", "4 · League: opponents whose only job is to find its weaknesses")
        ]
      },
      {
        title: t("Das Sprachmodell trainieren", "Training the language model"),
        bullets: [
          t("Es lernte aus 9'595 Zügen unseres besten Netzes, des Grandmasters", "It learned from 9,595 moves of our best network, the Grandmaster"),
          t("Danach spielte es tausende Hände gegen sich selbst und andere Bots", "Then it played thousands of hands against itself and other bots"),
          t("Es läuft auf dem eigenen Gerät: Die Daten verlassen den Browser nicht", "It runs on your own device: the data never leaves the browser")
        ]
      }
    ]
  },
  {
    id: "klybeck",
    label: "kHaus",
    color: "#9be38f",
    frame: { minX: KLYBECK.quay.minX - 14, maxX: KLYBECK.quay.maxX, minZ: KLYBECK.quay.minZ, maxZ: KLYBECK.quay.maxZ, height: KLYBECK.khaus.height },
    slides: [
      { title: t("Resultate", "Results"), subtitle: t("Jede Stufe schlägt die darunter, gemessen auf denselben Karten", "Each level beats the one below it, measured on the same cards") },
      {
        title: t("Die KI wird immer stärker", "The AI keeps getting stronger"),
        bullets: [
          t("Selbstspiel-Netz schlägt den Denker: +0.30 Chips pro Hand", "Self-play network beats the Thinker: +0.30 chips per hand"),
          t("Evolutions-Netz schlägt das Selbstspiel-Netz: +0.18", "Evolved network beats the self-play network: +0.18"),
          t("Liga-Netz schlägt das Evolutions-Netz: +0.15, Grandmaster seit 10.12.", "League network beats the evolved network: +0.15, Grandmaster since Dec 10"),
          t("Jeder Test: 2'000 neue Hände, die das Modell nie gesehen hat", "Every test: 2,000 fresh hands the model has never seen")
        ]
      },
      {
        title: t("Was nicht funktioniert hat", "What didn't work"),
        bullets: [
          t("Nur Nachahmen reicht nicht: Die Kopie verlor gegen ihr Vorbild (−0.26) und kam nicht ins Spiel", "Copying alone isn't enough: the copy lost to its model (−0.26) and was not shipped"),
          t("Ein erstes Liga-Netz war nicht besser als der Denker, also nicht übernommen", "A first league network was no better than the Thinker, so it was not shipped"),
          t("Belohnungstraining machte das Sprachmodell schlechter und wurde abgeschaltet", "Reward training made the language model worse and was switched off"),
          t("4 Läufe, 15 Zyklen: Eine Version bestand auf 400 Händen, aber nicht auf 1'200 neuen", "4 runs, 15 cycles: one version passed on 400 hands but not on 1,200 fresh ones")
        ]
      },
      {
        title: t("Wie viele Daten braucht das Modell?", "How much data does the model need?"),
        bullets: [
          t("Die ersten 250 Beispiele bringen den grössten Sprung: die häufigen, einfachen Situationen", "The first 250 examples bring the biggest jump: the common, simple spots"),
          t("Danach geht es langsam: Der Rest sind seltene, schwierige Situationen", "Then it climbs slowly: the rest are rare, hard spots"),
          t("Mit allen 9'595 kommt es nahe an seinen Lehrer, aber nicht darüber: Wer kopiert, kann nicht besser werden als das Original", "With all 9,595 it gets close to its teacher but not past it: a copy can't beat the original")
        ]
      }
    ]
  },
  {
    id: "rathaus",
    label: "Rathaus",
    color: "#ff5f57",
    frame: { minX: RATHAUS.minX - 6, maxX: RATHAUS.maxX, minZ: RATHAUS.minZ, maxZ: RATHAUS.maxZ, height: RATHAUS.height + 12 },
    slides: [
      { title: t("Business Case", "Business case"), subtitle: t("Gleiche Methode, andere Bereiche", "Same method, other domains") },
      {
        title: t("Was übertragbar ist", "What carries over"),
        bullets: [
          t("Trainieren durch Selbstspiel und gezielte Gegenspieler", "Training through self-play and targeted opponents"),
          t("Fair testen, bevor etwas live geht", "Testing fairly before anything goes live"),
          t("Nur übernehmen, was nachweislich besser ist", "Keeping only what is proven better"),
          t("Jede Entscheidung verständlich erklären", "Explaining every decision in plain words")
        ]
      },
      {
        title: t("Wo das passt", "Where it fits"),
        bullets: [
          t("Verhandlungs- und Verkaufstraining: ein KI-Gegenüber mit Schwierigkeitsstufen", "Negotiation and sales training: an AI counterpart with difficulty levels"),
          t("Cybersecurity: Angreifer-KI gegen Verteidiger-KI, wie unsere Schwächen-Finder", "Cybersecurity: attacker AI against defender AI, like our weakness finders"),
          t("Einkauf und Finanzen: Gebote und Auktionen unter Unsicherheit", "Procurement and finance: bids and auctions under uncertainty"),
          t("Games und E-Learning: Gegner und Coaches, die sich anpassen und erklären", "Games and e-learning: opponents and coaches that adapt and explain")
        ]
      },
      {
        title: t("Warum das wertvoll ist", "Why it is valuable"),
        bullets: [
          t("Läuft auf dem Gerät: keine Serverkosten, Daten bleiben privat", "Runs on the device: no server costs, data stays private"),
          t("Kleines Modell statt teurer Gross-KI", "A small model instead of an expensive large AI"),
          t("Erklärbare Entscheidungen schaffen Vertrauen", "Explainable decisions build trust"),
          t("Messbar besser statt gefühlt besser", "Measurably better, not just feeling better")
        ]
      }
    ]
  },
  {
    id: "novartis",
    label: "Novartis Campus",
    color: "#c9a2ff",
    frame: { ...NOVARTIS.area, height: NOVARTIS.tower.height },
    slides: [
      { title: t("Ausblick", "Outlook"), subtitle: t("Was als Nächstes kommt", "What comes next") },
      {
        title: t("Nächste Schritte", "Next steps"),
        bullets: [
          t("Online spielen: Räume, Zuschauer, Turniere und eine Rangliste", "Online play: rooms, spectators, tournaments and a leaderboard"),
          t("Ein Sprachmodell, das stärker ist als der Grandmaster: Es lernt von einem Lehrer, der länger nachdenkt", "A language model stronger than the Grandmaster: it learns from a teacher that thinks longer"),
          t("Das Modell öffentlich machen, damit andere darauf aufbauen können", "Publishing the model so others can build on it"),
          t("Die Methode an einem zweiten Bereich ausprobieren", "Trying the method on a second domain")
        ]
      }
    ]
  },
  {
    id: "uni",
    label: "Universität Basel",
    color: "#ff9a6a",
    frame: { ...UNI.area, height: UNI.biozentrum.height },
    slides: [
      { title: t("Lessons Learned", "Lessons learned"), subtitle: t("Was wir mitnehmen", "What we take away") },
      {
        title: t("Was wir gelernt haben", "What we learned"),
        bullets: [
          t("Glück täuscht: Nur faire, wiederholte Tests zählen", "Luck lies: only fair, repeated tests count"),
          t("Fehlschläge sind Daten: Jeder abgelehnte Bot hat uns etwas gezeigt", "Failures are data: every rejected bot taught us something"),
          t("Kopieren hat eine Grenze: Der Schüler wird nicht besser als der Lehrer", "Copying has a limit: the student doesn't beat the teacher"),
          t("Mehr Training ist nicht automatisch besser", "More training is not automatically better")
        ]
      },
      {
        title: t("Live-Demo", "Live demo"),
        text: t("ai-poker-player.vercel.app: Spielt gegen den Grandmaster!", "ai-poker-player.vercel.app: play against the Grandmaster!")
      },
      { title: t("Danke! Fragen?", "Thank you! Questions?"), subtitle: t("AI Poker Player · 17.12.2026", "AI Poker Player · 17.12.2026") },
      {
        title: t("Backup: unter der Haube", "Backup: under the hood"),
        bullets: [
          t("Web-App: TypeScript und React, läuft ganz im Browser, veröffentlicht auf Vercel", "Web app: TypeScript and React, runs entirely in the browser, hosted on Vercel"),
          t("Training: Python und PyTorch, Netze als kleine Gewichtsdateien im Spiel", "Training: Python and PyTorch, networks shipped as small weight files"),
          t("Sprachmodell: LFM3-1.7B, mit LoRA feinabgestimmt, 4-Bit im Browser", "Language model: LFM3-1.7B, fine-tuned with LoRA, 4-bit in the browser"),
          t("Jede Beförderung: 2'000 neue Hände, Plätze getauscht, 95%-Vertrauensbereich", "Every promotion: 2,000 fresh hands, seats swapped, 95% confidence range")
        ]
      }
    ]
  }
];
