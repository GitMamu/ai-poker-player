import type { Lang } from "./stations.js";

const T = {
  data: { de: "Trainingsdaten", en: "Training data" },
  dataSub: { de: "9'595 Züge des Grandmasters", en: "9,595 Grandmaster moves" },
  model: { de: "Sprachmodell 🔒", en: "Language model 🔒" },
  modelSub: { de: "1.7 Mrd. Parameter", en: "1.7 billion parameters" },
  adapter: { de: "Poker-Adapter (LoRA): nur das wird trainiert", en: "Poker adapter (LoRA): only this is trained" },
  base: { de: "Grundmodell: eingefroren, bleibt unverändert", en: "Base model: frozen, stays unchanged" },
  out: { de: "«Raise: Ich habe ein starkes Paar und der Gegner zögert.»", en: "\"Raise: I have a strong pair and my opponent hesitates.\"" },
  outLabel: { de: "Zug + Erklärung", en: "Move + explanation" }
};

/**
 * The LoRA idea as a picture: a big frozen model whose every layer carries a small coloured
 * poker-adapter clip; only the clips learn from the Grandmaster's moves, and together they play
 * and explain.
 */
export function LoraDiagram({ lang }: { lang: Lang }) {
  const layers = [0, 1, 2, 3, 4, 5];
  const accent = "var(--accent, #ffcf7a)";
  return (
    <svg viewBox="0 0 700 340" className="diagram" role="img" aria-label={`${T.model[lang]}, ${T.adapter[lang]}`}>
      <defs>
        <marker id="lora-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L10,5 L0,10 z" fill="#4a5070" />
        </marker>
      </defs>

      {/* Training data: a small stack of cards. */}
      {[0, 1, 2].map((i) => (
        <rect key={i} x={42 + i * 8} y={104 - i * 8} width="70" height="94" rx="9" fill="#fff" stroke="#c9cde0" strokeWidth="2" />
      ))}
      <text x="93" y="150" textAnchor="middle" fontSize="40" fill="#d0243a">♠</text>
      <text x="85" y="232" textAnchor="middle" fontSize="16" fontWeight="700" fill="#161a2c">{T.data[lang]}</text>
      <text x="85" y="252" textAnchor="middle" fontSize="12.5" fill="#565d78">{T.dataSub[lang]}</text>
      <line x1="140" y1="150" x2="196" y2="150" stroke="#4a5070" strokeWidth="3" markerEnd="url(#lora-arrow)" />

      {/* The big frozen model; the coloured clip on every layer is the adapter. */}
      <rect x="200" y="30" width="260" height="250" rx="16" fill="#eef0f6" stroke="#b9bfd6" strokeWidth="2" />
      <text x="330" y="62" textAnchor="middle" fontSize="18" fontWeight="800" fill="#161a2c">{T.model[lang]}</text>
      <text x="330" y="83" textAnchor="middle" fontSize="13" fill="#565d78">{T.modelSub[lang]}</text>
      {layers.map((i) => (
        <g key={i}>
          <rect x="220" y={100 + i * 28} width="180" height="18" rx="4" fill="#c9cde0" />
          <rect x="406" y={100 + i * 28} width="34" height="18" rx="4" fill={accent} stroke="#12162a" strokeOpacity=".25" />
        </g>
      ))}

      {/* Out comes a move with its reason. */}
      <line x1="462" y1="155" x2="500" y2="155" stroke="#4a5070" strokeWidth="3" markerEnd="url(#lora-arrow)" />
      <rect x="504" y="92" width="180" height="126" rx="14" fill="#161a2c" />
      <foreignObject x="518" y="104" width="154" height="104">
        <div style={{ color: "#fff", fontSize: 15, lineHeight: 1.35, fontFamily: "inherit" }}>{T.out[lang]}</div>
      </foreignObject>
      <text x="594" y="242" textAnchor="middle" fontSize="15" fontWeight="700" fill="#161a2c">{T.outLabel[lang]}</text>

      {/* Legend. */}
      <rect x="200" y="298" width="22" height="13" rx="3" fill={accent} stroke="#12162a" strokeOpacity=".25" />
      <text x="230" y="309" fontSize="14" fontWeight="700" fill="#161a2c">{T.adapter[lang]}</text>
      <rect x="200" y="320" width="22" height="13" rx="3" fill="#c9cde0" />
      <text x="230" y="331" fontSize="14" fill="#565d78">{T.base[lang]}</text>
    </svg>
  );
}
