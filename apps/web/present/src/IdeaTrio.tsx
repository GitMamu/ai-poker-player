import gameTable from "./images/game-table.jpg";
import type { Lang } from "./stations.js";

const T = {
  game: { de: "Ein Pokerspiel im Browser gegen acht KI-Gegner, jeder erklärt seine Züge", en: "A poker game in the browser against eight AI opponents, each explains its moves" },
  ladder: { de: "Jede Stufe ist eine andere Art, wie eine KI entscheidet", en: "Each level is a different way for an AI to decide" },
  loop: { de: "Nur was nachweislich besser ist, wird übernommen", en: "Only what is proven better is kept" },
  levels: [
    { de: "Anfänger", en: "Beginner" }, { de: "Leicht", en: "Easy" }, { de: "Mittel", en: "Medium" }, { de: "Schwer", en: "Hard" },
    { de: "Experte", en: "Expert" }, { de: "Champion", en: "Champion" }, { de: "Master", en: "Master" }, { de: "Grandmaster", en: "Grandmaster" }
  ],
  kinds: [
    { de: "Regeln", en: "Rules", color: "#c9cde0" },
    { de: "Evolution", en: "Evolution", color: "#7fc4ff" },
    { de: "Vorausdenken", en: "Thinking ahead", color: "#ffd166" },
    { de: "Gelernt", en: "Learned", color: "#3fbf6f" }
  ],
  build: { de: "Bot bauen", en: "Build a bot" },
  test: { de: "Fair testen", en: "Test fairly" },
  better: { de: "Besser?", en: "Better?" },
  yes: { de: "ja", en: "yes" },
  no: { de: "nein", en: "no" },
  keep: { de: "Übernehmen", en: "Keep it" },
  learn: { de: "Lernen, warum", en: "Learn why" }
};

/** The eight levels as rising steps, coloured by how each one decides. */
function Ladder({ lang }: { lang: Lang }) {
  const kindOf = [0, 0, 0, 0, 0, 1, 2, 3];
  const w = 31, step = 16, base = 196;
  return (
    <svg viewBox="0 0 270 240" className="trio-pic" aria-hidden="true">
      {T.levels.map((l, i) => {
        const h = 62 + i * step, x = 6 + i * (w + 2);
        const k = T.kinds[kindOf[i]!]!;
        return (
          <g key={i}>
            <rect x={x} y={base - h} width={w} height={h} rx="4" fill={k.color} />
            <text x={x + w / 2} y={base - h - 5} textAnchor="middle" fontSize="12" fontWeight="800" fill="#12162a">{i + 1}</text>
            <text transform={`translate(${x + w / 2 + 4} ${base - 8}) rotate(-90)`} fontSize="10.5" fontWeight="600" fill="#12162a">{l[lang]}</text>
          </g>
        );
      })}
      {T.kinds.map((k, i) => (
        <g key={k.en} transform={`translate(${6 + (i % 2) * 132} ${210 + Math.floor(i / 2) * 16})`}>
          <rect width="12" height="10" rx="2" fill={k.color} />
          <text x="17" y="9" fontSize="11" fill="#2b3048">{k[lang]}</text>
        </g>
      ))}
    </svg>
  );
}

/** Build, test fairly, keep it only if it is better, otherwise find out why and build again. */
function Loop({ lang }: { lang: Lang }) {
  const box = (x: number, y: number, w: number, label: string, fill: string, ink = "#12162a") => (
    <g>
      <rect x={x - w / 2} y={y - 17} width={w} height="34" rx="9" fill={fill} />
      <text x={x} y={y + 5} textAnchor="middle" fontSize="13" fontWeight="700" fill={ink}>{label}</text>
    </g>
  );
  const arrow = (d: string) => <path d={d} fill="none" stroke="#4a5070" strokeWidth="2.2" markerEnd="url(#trio-arrow)" />;
  return (
    <svg viewBox="0 0 270 240" className="trio-pic" aria-hidden="true">
      <defs>
        <marker id="trio-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0,0 L10,5 L0,10 z" fill="#4a5070" />
        </marker>
      </defs>
      {arrow("M135 47 L135 77")}
      {arrow("M135 111 L135 135")}
      {arrow("M175 152 L210 152 L210 185")}
      {arrow("M95 152 L66 152 L66 185")}
      {arrow("M40 219 L40 232 L5 232 L5 30 L80 30")}
      {box(135, 30, 106, T.build[lang], "#eef0f6")}
      {box(135, 94, 106, T.test[lang], "#eef0f6")}
      <polygon points="135,133 177,152 135,171 93,152" fill="#ffd166" />
      <text x="135" y="157" textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#12162a">{T.better[lang]}</text>
      <text x="192" y="146" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1f8a4c">{T.yes[lang]}</text>
      <text x="78" y="146" textAnchor="middle" fontSize="11" fontWeight="700" fill="#b23a3a">{T.no[lang]}</text>
      {box(210, 202, 100, T.keep[lang], "#3fbf6f", "#fff")}
      {box(66, 202, 104, T.learn[lang], "#f3d6d6")}
    </svg>
  );
}

/** The idea in three pictures: the game, the ladder of opponents, and the rule for what gets kept. */
export function IdeaTrio({ lang }: { lang: Lang }) {
  return (
    <div className="trio">
      <figure>
        <div className="trio-frame shot"><img src={gameTable} alt="" /></div>
        <figcaption>{T.game[lang]}</figcaption>
      </figure>
      <figure>
        <div className="trio-frame"><Ladder lang={lang} /></div>
        <figcaption>{T.ladder[lang]}</figcaption>
      </figure>
      <figure>
        <div className="trio-frame"><Loop lang={lang} /></div>
        <figcaption>{T.loop[lang]}</figcaption>
      </figure>
    </div>
  );
}
