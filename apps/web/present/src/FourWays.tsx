import type { Lang } from "./stations.js";

/** The four ways an AI can decide, as four cards in the ladder's colours (slide 3). */
const CARDS = [
  {
    color: "#c9cde0",
    title: { de: "Feste Regeln", en: "Fixed rules" },
    text: { de: "Von Menschen geschrieben, z. B. «spiele nur gute Karten»", en: "Written by people, e.g. \"only play good cards\"" },
    levels: { de: "Stufen 1 bis 5", en: "Levels 1 to 5" }
  },
  {
    color: "#7fc4ff",
    title: { de: "Evolution", en: "Evolution" },
    text: { de: "Viele Bots spielen gegeneinander, die besten werden weitergezüchtet", en: "Many bots play each other, the best are bred further" },
    levels: { de: "Stufe 6: Champion", en: "Level 6: Champion" }
  },
  {
    color: "#ffd166",
    title: { de: "Vorausdenken", en: "Thinking ahead" },
    text: { de: "Die Hand vor jedem Zug rund 200-mal im Kopf durchspielen", en: "Play the hand out about 200 times before each move" },
    levels: { de: "Stufe 7: Master", en: "Level 7: Master" }
  },
  {
    color: "#3fbf6f",
    title: { de: "Lernen aus Erfahrung", en: "Learning from experience" },
    text: { de: "Neuronale Netze und ein Sprachmodell, das seine Züge erklärt", en: "Neural networks and a language model that explains its moves" },
    levels: { de: "Stufe 8: Grandmaster", en: "Level 8: Grandmaster" }
  }
];

export function FourWays({ lang }: { lang: Lang }) {
  return (
    <div className="four">
      {CARDS.map((c, i) => (
        <div key={i} className="four-card" style={{ borderTopColor: c.color }}>
          <div className="four-num" style={{ background: c.color }}>{i + 1}</div>
          <h3>{c.title[lang]}</h3>
          <p>{c.text[lang]}</p>
          <div className="four-levels">{c.levels[lang]}</div>
        </div>
      ))}
    </div>
  );
}
