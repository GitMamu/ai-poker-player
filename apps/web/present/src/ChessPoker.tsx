import type { Lang } from "./stations.js";

const T = {
  chess: { de: "Schach", en: "Chess" },
  poker: { de: "Poker", en: "Poker" },
  chessPoints: [
    { de: "Die KI sieht das ganze Brett", en: "The AI sees the whole board" },
    { de: "Sie berechnet Züge im Voraus", en: "It calculates moves in advance" }
  ],
  pokerPoints: [
    { de: "Die KI sieht deine Karten nicht: eine Blackbox", en: "The AI can't see your cards: a black box" },
    { de: "Glück spielt mit", en: "Luck plays a part" },
    { de: "Bluffen funktioniert", en: "Bluffing works" }
  ]
};

/** A small chessboard: every piece in plain sight, dashed arrows for the moves the AI calculates ahead. */
function Chess() {
  const cell = 26, ox = 46, oy = 8;
  const pieces: [number, number, string, string][] = [
    [0, 4, "♚", "#161a2c"], [1, 3, "♟", "#161a2c"], [1, 5, "♟", "#161a2c"], [2, 2, "♞", "#161a2c"],
    [5, 5, "♞", "#fff"], [6, 4, "♟", "#fff"], [7, 4, "♚", "#fff"], [6, 1, "♜", "#fff"]
  ];
  const at = (r: number, c: number) => ({ x: ox + c * cell + cell / 2, y: oy + r * cell + cell / 2 });
  const arrows: [[number, number], [number, number]][] = [[[5, 5], [3, 4]], [[3, 4], [1, 3]], [[6, 1], [2, 1]]];
  return (
    <svg viewBox="0 0 300 224" className="cp-pic" aria-hidden="true">
      <defs>
        <marker id="cp-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M0,0 L10,5 L0,10 z" fill="#2f7de1" />
        </marker>
      </defs>
      {Array.from({ length: 64 }, (_, i) => {
        const r = Math.floor(i / 8), c = i % 8;
        return <rect key={i} x={ox + c * cell} y={oy + r * cell} width={cell} height={cell} fill={(r + c) % 2 ? "#b9c0d8" : "#eef0f6"} />;
      })}
      <rect x={ox} y={oy} width={cell * 8} height={cell * 8} fill="none" stroke="#8a91ad" strokeWidth="2" />
      {pieces.map(([r, c, p, col], i) => (
        <text key={i} x={at(r, c).x} y={at(r, c).y + 8} textAnchor="middle" fontSize="22" fill={col} stroke="#161a2c" strokeWidth={col === "#fff" ? 1.2 : 0} paintOrder="stroke">{p}</text>
      ))}
      {arrows.map(([a, b], i) => {
        const p = at(a[0], a[1]), q = at(b[0], b[1]);
        return <line key={i} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="#2f7de1" strokeWidth="3" strokeDasharray="5 4" markerEnd="url(#cp-arrow)" opacity=".85" />;
      })}
    </svg>
  );
}

/** A poker table: your two cards face up, the opponent's two face down with a question mark, a die and a mask. */
function Poker() {
  const card = (x: number, y: number, rot: number, up: { rank: string; suit: string; red: boolean } | null) => (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <rect x="-22" y="-31" width="44" height="62" rx="6" fill={up ? "#fff" : "#2b3a8c"} stroke={up ? "#c9cde0" : "#1b2560"} strokeWidth="2" />
      {up ? (
        <>
          <text x="0" y="-6" textAnchor="middle" fontSize="18" fontWeight="800" fill={up.red ? "#d0243a" : "#161a2c"}>{up.rank}</text>
          <text x="0" y="18" textAnchor="middle" fontSize="20" fill={up.red ? "#d0243a" : "#161a2c"}>{up.suit}</text>
        </>
      ) : (
        <>
          <rect x="-16" y="-25" width="32" height="50" rx="3" fill="none" stroke="#8b9be0" strokeWidth="1.5" />
          <text x="0" y="9" textAnchor="middle" fontSize="24" fontWeight="800" fill="#fff">?</text>
        </>
      )}
    </g>
  );
  return (
    <svg viewBox="0 0 300 224" className="cp-pic" aria-hidden="true">
      <ellipse cx="150" cy="112" rx="140" ry="100" fill="#7a4a2a" />
      <ellipse cx="150" cy="112" rx="128" ry="89" fill="#1f7a4d" />
      {/* The opponent's hand: a black box. */}
      {card(128, 62, -6, null)}
      {card(170, 62, 6, null)}
      {/* Your hand. */}
      {card(128, 160, -6, { rank: "A", suit: "♠", red: false })}
      {card(170, 160, 6, { rank: "K", suit: "♥", red: true })}
      {/* Luck and bluff. */}
      <text x="58" y="126" textAnchor="middle" fontSize="38">🎲</text>
      <text x="242" y="128" textAnchor="middle" fontSize="44">🎭</text>
    </svg>
  );
}

/** Chess against poker, side by side: why an AI can't just calculate the answer in poker. */
export function ChessPoker({ lang }: { lang: Lang }) {
  return (
    <div className="cp">
      <div className="cp-side">
        <h3>♟ {T.chess[lang]}</h3>
        <Chess />
        <ul>{T.chessPoints.map((p, i) => <li key={i}>{p[lang]}</li>)}</ul>
      </div>
      <div className="cp-vs">vs</div>
      <div className="cp-side">
        <h3><span style={{ color: "#d0243a" }}>♥</span> {T.poker[lang]}</h3>
        <Poker />
        <ul>{T.pokerPoints.map((p, i) => <li key={i}>{p[lang]}</li>)}</ul>
      </div>
    </div>
  );
}
