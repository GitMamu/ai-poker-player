import { CHARTS } from "./charts/index.js";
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
  /** An analysis chart (from charts/index.ts), shown large with the bullets beside it. */
  chart?: string;
  /** A drawn diagram, shown like a chart. */
  diagram?: "lora";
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

/** About 22 slides for a 10-minute talk: roughly half a minute each. */
export const STATIONS: Station[] = [
  {
    id: "fhmm",
    label: "FHNW",
    color: "#7fd1ff",
    frame: { minX: FHMM.plaza.minX, maxX: DREISPITZ.helsinki.maxX, minZ: DREISPITZ.rail.tracks[0], maxZ: DREISPITZ.platz.maxZ, height: FHMM_HEIGHT },
    slides: [
      // No names here: we introduce ourselves out loud.
      {
        title: t("Wie entscheidet eine KI, wenn sie nicht alles sieht?", "How does an AI decide when it can't see everything?"),
        subtitle: t("AI Poker Player · 17.12.2026", "AI Poker Player · 17.12.2026")
      },
      {
        title: t("Wer hat schon einmal Poker gespielt?", "Who here has played poker?"),
        bullets: [
          t("Im Schach sieht der Computer das ganze Brett.", "In chess, the computer sees the whole board."),
          t("Im Poker sieht er deine Karten nicht, Glück spielt mit, und Bluffen funktioniert.", "In poker it can't see your cards, luck plays a part, and bluffing works."),
          t("Die richtige Antwort lässt sich nicht ausrechnen: Die KI muss mit Unsicherheit umgehen.", "It can't just calculate the answer: the AI has to deal with not knowing.")
        ]
      },
      {
        title: t("Inhalt", "Contents"),
        bullets: [
          t("1 · Einleitung   2 · Die Idee   3 · Recherche   4 · Entwicklung", "1 · Introduction   2 · The idea   3 · Research   4 · Development"),
          t("5 · Resultate   6 · Business Case   7 · Ausblick   8 · Lessons Learned", "5 · Results   6 · Business case   7 · Outlook   8 · Lessons learned")
        ]
      }
    ]
  },
  {
    id: "casino",
    label: "AI Casino",
    color: "#ff7a8a",
    frame: { ...CASINO.forecourt, height: CASINO.height },
    slides: [
      {
        title: t("Die Idee", "The idea"),
        bullets: [
          t("Ein Pokerspiel im Browser gegen acht KI-Gegner", "A poker game in the browser against eight AI opponents"),
          t("Jede Stufe ist eine andere Art, wie eine KI entscheidet", "Each level is a different way for an AI to decide"),
          t("Alle spielen fair gegeneinander: Nur was nachweislich besser ist, wird übernommen", "They all play each other fairly: only what is proven better is kept"),
          t("Jeder Bot erklärt seine Züge", "Every bot explains its moves")
        ]
      },
      {
        title: t("Der Business Case", "The business case"),
        bullets: [
          t("Viele echte Entscheidungen sind wie Poker: unvollständige Information, Risiko, ein Gegenüber", "Many real decisions are like poker: incomplete information, risk, a counterpart"),
          t("Wir bauen nicht nur einen Pokerbot, sondern eine Methode: trainieren, fair testen, nur Besseres übernehmen, erklären", "We are not just building a poker bot but a method: train, test fairly, keep only what is better, explain"),
          t("Poker ist unser sicheres Testlabor; die Methode passt auch auf andere Bereiche (Kapitel 6)", "Poker is our safe test lab; the method fits other domains too (chapter 6)")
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
      {
        title: t("Vier Arten, wie eine KI entscheidet", "Four ways an AI can decide"),
        bullets: [
          t("Feste Regeln: von Menschen geschrieben, z. B. «spiele nur gute Karten»", "Fixed rules: written by people, e.g. \"only play good cards\""),
          t("Evolution: viele Bots spielen gegeneinander, die besten werden weitergezüchtet", "Evolution: many bots play each other, the best are bred further"),
          t("Vorausdenken: die Hand vor jedem Zug rund 200-mal im Kopf durchspielen", "Thinking ahead: play the hand out about 200 times before each move"),
          t("Lernen aus Erfahrung: neuronale Netze und ein Sprachmodell, das seine Züge erklärt", "Learning from experience: neural networks and a language model that explains its moves")
        ]
      },
      {
        title: t("Das Problem: Glück", "The problem: luck"),
        text: t(
          "Ein schlechter Bot kann ein paar Hände durch Glück gewinnen. Darum spielen bei uns alle Bots dieselben Karten mit getauschten Plätzen, auf tausenden Händen, und wir geben an, wie sicher ein Resultat ist. «Besser» heisst wirklich besser, nicht glücklicher.",
          "A bad bot can win a few hands by luck. So all our bots play the same cards with the seats swapped, over thousands of hands, and we state how sure each result is. \"Better\" means really better, not luckier."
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
      {
        title: t("Was wir gebaut haben", "What we built"),
        bullets: [
          t("Texas Hold'em für 2 bis 8 Spieler, ganz im Browser, ohne Server", "Texas Hold'em for 2 to 8 players, entirely in the browser, no server"),
          t("Acht Stufen: Anfänger bis Experte (Regeln), Champion (Evolution), Master (Vorausdenken), Grandmaster (trainiertes Netz)", "Eight levels: Beginner to Expert (rules), Champion (evolution), Master (thinking ahead), Grandmaster (trained network)"),
          t("Bot-Arena, Live-Evolution, Coach und Hände nachspielen", "Bot arena, live evolution, a coach and hand replays")
        ]
      },
      {
        title: t("So haben wir das Netz trainiert", "How we trained the network"),
        bullets: [
          t("1 · Nachahmen: Es kopiert die Züge des Denkers", "1 · Imitation: it copies the Thinker's moves"),
          t("2 · Selbstspiel: Es spielt gegen sich selbst und lernt aus Sieg und Niederlage", "2 · Self-play: it plays itself and learns from winning and losing"),
          t("3 · Evolution: sechs Kopien im Turnier, nur die beste überlebt", "3 · Evolution: six copies in a tournament, only the best survives"),
          t("4 · Liga: Gegner, deren einzige Aufgabe es ist, seine Schwächen zu finden", "4 · League: opponents whose only job is to find its weaknesses")
        ]
      },
      {
        title: t("Das Sprachmodell: unser Poker-Adapter", "The language model: our poker adapter"),
        diagram: "lora",
        bullets: [
          t("Statt das ganze Modell neu zu trainieren, setzen wir einen kleinen Adapter auf: die LoRA-Methode", "Instead of retraining the whole model, we attach a small adapter: the LoRA method"),
          t("Das Grundmodell bleibt eingefroren, nur der Adapter lernt aus 9'595 Zügen des Grandmasters", "The base model stays frozen; only the adapter learns from 9,595 Grandmaster moves"),
          t("Schnell und günstig: trainiert auf einer einzigen Gaming-Grafikkarte", "Fast and cheap: trained on a single gaming graphics card"),
          t("Austauschbar: heute Poker, morgen ein anderer Adapter", "Swappable: poker today, another adapter tomorrow")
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
      {
        title: t("Die KI wird immer stärker", "The AI keeps getting stronger"),
        chart: CHARTS.networks,
        bullets: [
          t("Jede Zeile: ein neues Netz gegen den Champion seiner Zeit, 2'000 neue Hände", "Each row: a new network against the champion of its day, 2,000 fresh hands"),
          t("Befördert nur, wenn es sicher besser ist: Selbstspiel, Evolution, dann Liga", "Promoted only if surely better: self-play, then evolution, then league"),
          t("Nur Kopieren und zwei automatische Versuche fielen durch", "Copying alone and two automatic attempts failed")
        ]
      },
      {
        title: t("Wie viele Daten braucht das Sprachmodell?", "How much data does the language model need?"),
        chart: CHARTS.learningCurve,
        bullets: [
          t("Die ersten 250 Beispiele bringen den grössten Sprung: die häufigen, einfachen Situationen", "The first 250 examples bring the biggest jump: the common, simple spots"),
          t("Danach geht es langsam: seltene, schwierige Situationen", "Then it climbs slowly: rare, hard spots"),
          t("Mit allen 9'595 nahe am Lehrer, aber nicht darüber: Eine Kopie schlägt das Original nicht", "With all 9,595 close to the teacher, not past it: a copy doesn't beat the original")
        ]
      },
      {
        title: t("Glück täuscht: der Beweis", "Luck lies: the proof"),
        chart: CHARTS.pooledGain,
        bullets: [
          t("Das Sprachmodell trainierte im Selbstspiel weiter, jede Version gegen den Champion", "The language model kept training by self-play, each version against the champion"),
          t("Eine Version bestand auf 400 Händen …", "One version passed on 400 hands …"),
          t("… aber nicht auf 1'200 neuen. Es war Glück, darum bleibt die bisherige Version im Spiel", "… but not on 1,200 fresh ones. It was luck, so the previous version stays in the game")
        ]
      },
      {
        title: t("Was nicht funktioniert hat", "What didn't work"),
        chart: CHARTS.grpo,
        bullets: [
          t("Belohnungstraining (GRPO): Das Modell bekommt Punkte für gute Züge", "Reward training (GRPO): the model gets points for good moves"),
          t("Die Belohnung hätte steigen sollen, sie fiel in beiden Läufen", "The reward should have risen; it fell in both runs"),
          t("Darum abgeschaltet: Mehr Training ist nicht automatisch besser", "So we switched it off: more training is not automatically better")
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
      {
        title: t("Business Case: wo die Methode passt", "Business case: where the method fits"),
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
          t("Ein neuer Bereich braucht nur einen neuen Adapter, nicht ein neues Modell", "A new domain needs only a new adapter, not a new model"),
          t("Läuft auf dem Gerät: keine Serverkosten, Daten bleiben privat", "Runs on the device: no server costs, data stays private"),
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
      {
        title: t("Ausblick", "Outlook"),
        bullets: [
          t("Online spielen: Räume, Turniere und eine Rangliste", "Online play: rooms, tournaments and a leaderboard"),
          t("Ein Sprachmodell stärker als der Grandmaster: Es lernt von einem Lehrer, der länger nachdenkt", "A language model stronger than the Grandmaster: it learns from a teacher that thinks longer"),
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
      {
        title: t("Lessons Learned", "Lessons learned"),
        bullets: [
          t("Glück täuscht: Nur faire, wiederholte Tests zählen", "Luck lies: only fair, repeated tests count"),
          t("Fehlschläge sind Daten: Jeder abgelehnte Bot hat uns etwas gezeigt", "Failures are data: every rejected bot taught us something"),
          t("Kopieren hat eine Grenze: Der Schüler wird nicht besser als der Lehrer", "Copying has a limit: the student doesn't beat the teacher"),
          t("Mehr Training ist nicht automatisch besser", "More training is not automatically better")
        ]
      },
      {
        title: t("Danke! Fragen?", "Thank you! Questions?"),
        subtitle: t("Selbst spielen: ai-poker-player.vercel.app", "Play it yourself: ai-poker-player.vercel.app")
      },
      {
        title: t("Backup: unter der Haube", "Backup: under the hood"),
        bullets: [
          t("Web-App: TypeScript und React, läuft ganz im Browser, veröffentlicht auf Vercel", "Web app: TypeScript and React, runs entirely in the browser, hosted on Vercel"),
          t("Netze: Python und PyTorch, im Spiel als kleine Gewichtsdateien", "Networks: Python and PyTorch, shipped as small weight files"),
          t("Sprachmodell: LFM3-1.7B mit LoRA (Rang 16, auf allen linearen Schichten), trainiert mit Unsloth auf einer RTX 4070 Ti, 4-Bit im Browser", "Language model: LFM3-1.7B with LoRA (rank 16, on every linear layer), trained with Unsloth on an RTX 4070 Ti, 4-bit in the browser"),
          t("Jede Beförderung: 2'000 neue Hände, Plätze getauscht, 95%-Vertrauensbereich", "Every promotion: 2,000 fresh hands, seats swapped, 95% confidence range")
        ]
      }
    ]
  }
];
