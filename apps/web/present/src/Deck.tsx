import type { CSSProperties } from "react";
import { ChessPoker } from "./ChessPoker.js";
import { FourWays } from "./FourWays.js";
import { IdeaTrio } from "./IdeaTrio.js";
import { LoraDiagram } from "./LoraDiagram.js";
import { DECK, type Lang, type Slide, type Station } from "./stations.js";

/** One slide, laid out by what it holds. */
function SlideView({ slide, station, n, lang }: { slide: Slide; station: Station; n: number; lang: Lang }) {
  if (slide.image && slide.full) {
    return <div className="slide full"><img src={slide.image} alt={slide.title?.[lang] ?? ""} /></div>;
  }
  const isTitle = !slide.bullets && !slide.text && !slide.image && !slide.chart && !slide.diagram;
  const body = (
    <>
      {slide.text && <p className="text">{slide.text[lang]}</p>}
      {slide.bullets && <ul>{slide.bullets.map((b, i) => <li key={i}>{b[lang]}</li>)}</ul>}
    </>
  );
  if (isTitle) {
    return (
      <div className={`slide title${slide.qr ? " with-qr" : ""}`}>
        <div className="kicker"><span className="num">{n}</span>{station.label}</div>
        <h1>{slide.title?.[lang]}</h1>
        {slide.subtitle && <p className="subtitle">{slide.subtitle[lang]}</p>}
        {slide.qr && <img className="qr" src={slide.qr} alt="QR: ai-poker-player.vercel.app" />}
      </div>
    );
  }
  // Chess against poker: two pictures side by side, the conclusion underneath.
  if (slide.diagram === "chessPoker") {
    return (
      <div className="slide content compare">
        <div className="kicker"><span className="num">{n}</span>{station.label}</div>
        {slide.title && <h2>{slide.title[lang]}</h2>}
        <ChessPoker lang={lang} />
        {slide.text && <p className="takeaway">{slide.text[lang]}</p>}
      </div>
    );
  }
  // Pictures that fill the slide under the title.
  if (slide.diagram === "idea" || slide.diagram === "fourWays") {
    return (
      <div className="slide content compare">
        <div className="kicker"><span className="num">{n}</span>{station.label}</div>
        {slide.title && <h2>{slide.title[lang]}</h2>}
        {slide.diagram === "idea" ? <IdeaTrio lang={lang} /> : <FourWays lang={lang} />}
      </div>
    );
  }
  // A chart or a diagram: the picture large, the explanation beside it.
  if (slide.chart || slide.diagram) {
    return (
      <div className={`slide content wide${slide.diagram ? ` with-${slide.diagram}` : ""}${slide.textWide ? " text-wide" : ""}`}>
        <div className="kicker"><span className="num">{n}</span>{station.label}</div>
        {slide.title && <h2>{slide.title[lang]}</h2>}
        <div className="wide-row">
          <div className="figure">
            {slide.chart ? <img src={slide.chart} alt={slide.title?.[lang] ?? ""} /> : <LoraDiagram lang={lang} />}
          </div>
          <div className="aside">{body}</div>
        </div>
      </div>
    );
  }
  return (
    <div className={`slide content${slide.image ? " split" : ""}`}>
      <div className="col">
        <div className="kicker"><span className="num">{n}</span>{station.label}</div>
        {slide.title && <h2>{slide.title[lang]}</h2>}
        {slide.subtitle && <p className="subtitle">{slide.subtitle[lang]}</p>}
        {body}
      </div>
      {slide.image && <div className="pic"><img src={slide.image} alt="" /></div>}
    </div>
  );
}

/**
 * The slides of one station. They open out of the building's pin as a growing circle and close
 * back into it; the city stays behind them, blurred, swaying slowly.
 */
export function Deck({ station, n, index, dir, origin, closing, onNext, onBack, lang }: {
  lang: Lang; station: Station; n: number; index: number; dir: 1 | -1; origin: { x: number; y: number }; closing: boolean;
  onNext: () => void; onBack: () => void;
}) {
  // The circle grows until it reaches the screen corner farthest from the pin.
  const r = Math.hypot(Math.max(origin.x, innerWidth - origin.x), Math.max(origin.y, innerHeight - origin.y)) + 2;
  const style = { "--ox": `${origin.x}px`, "--oy": `${origin.y}px`, "--r": `${r}px`, "--accent": station.color } as CSSProperties;
  const slide = station.slides[index]!;
  return (
    <div className={`deck${closing ? " closing" : ""}`} style={style} role="dialog" aria-label={station.label}>
      <div className="deck-top">
        <span className="chip"><b>{n}</b>{station.label}</span>
        <button className="back" onClick={onBack}>{DECK.back[lang]} <kbd>Esc</kbd></button>
      </div>
      <div className="stage" onClick={onNext}>
        <div key={index} className={`card ${dir > 0 ? "from-right" : "from-left"}`}>
          <SlideView slide={slide} station={station} n={n} lang={lang} />
        </div>
      </div>
      <div className="deck-bottom">
        <div className="dots">{station.slides.map((_, i) => <span key={i} className={i === index ? "on" : ""} />)}</div>
        <span className="count">{index + 1} / {station.slides.length}</span>
      </div>
    </div>
  );
}
