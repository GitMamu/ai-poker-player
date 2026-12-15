import * as THREE from "three";

/**
 * Painted textures for a clean, comic-book Basel at night, drawn on canvases at start-up.
 * Flat colours, crisp ink lines and a little halftone: the look of an inked and coloured panel,
 * not of a photograph. Every painter uses a seeded random generator, so the city looks the same
 * on every visit, and results are cached by key.
 */

export const INK = "#17131f";

export const PALETTE = {
  ink: INK,
  night: "#141a30",
  asphalt: "#3b4052",
  pavement: "#9a9daa",
  kerb: "#c4c6cd",
  plaza: "#c9c1b2",
  grass: "#55834c",
  soil: "#6b4a36",
  window: "#ffcf7a",
  windowDark: "#2c3757",
  shutter: "#3d6e4c",
  sandstone: "#c9a98a",
  tile: "#b9553b",
  casinoRed: "#e8283a",
  fhmm: "#2b2c33",
  tram: "#2f8f4e",
  cream: "#f1e6c8",
  planter: "#cf2f2a",
  foliage: "#4f8a45"
} as const;

/** Soft plaster colours of the old town: they read as colour even under a blue night light. */
export const PLASTER = ["#e2b66c", "#a9c1d6", "#d6977a", "#bfcb9c", "#efdcb2", "#d3a7b0", "#c8b8e0"] as const;
/** Light renders of the newer blocks. */
export const RENDER = ["#e6e4df", "#d4d8dd", "#e9e0d0"] as const;
/** Plain city blocks: muted renders, a little colour without competing with the old town. */
export const CITY = ["#b9b2c9", "#c9b59a", "#9fb4ba", "#d6c7a8", "#aeb7a0", "#c4a9a0"] as const;

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cache = new Map<string, THREE.Texture>();

function canvasTexture(key: string, width: number, height: number, paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(4, Math.round(width));
  canvas.height = Math.max(4, Math.round(height));
  paint(canvas.getContext("2d")!, canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  cache.set(key, texture);
  return texture;
}

/** A cached texture shares its image but needs its own repeat, so callers get a light clone. */
function repeated(texture: THREE.Texture, repeat: readonly [number, number]) {
  const t = texture.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.needsUpdate = true;
  return t;
}

/** Ink: a crisp dark line, the backbone of the comic look. */
function ink(ctx: CanvasRenderingContext2D, width: number) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
}

/** Halftone dots fading in over a band: the printed shading of a comic panel. */
function halftone(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, step = 7, from = 0, to = 1) {
  ctx.fillStyle = color;
  for (let row = 0, py = y; py < y + h; row++, py += step) {
    const t = from + (to - from) * ((py - y) / h);
    const r = step * 0.48 * Math.sqrt(Math.max(0, t));
    if (r < 0.4) continue;
    for (let px = x + (row % 2 ? step / 2 : 0); px < x + w; px += step) {
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function flat(color: string, key: string, repeat: readonly [number, number], paint?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  return repeated(canvasTexture(key, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = color; ctx.fillRect(0, 0, w, h);
    paint?.(ctx, w, h);
  }), repeat);
}

/* ---------- Ground ---------- */

export function asphalt(repeat: readonly [number, number]) {
  return flat(PALETTE.asphalt, "asphalt", repeat, (ctx, w, h) => {
    const random = rng(3);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = random() > 0.5 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.08)";
      ctx.fillRect(random() * w, random() * h, 2, 2);
    }
  });
}

/** Square paving slabs, inked at the joints. */
export function paving(repeat: readonly [number, number], color: string = PALETTE.pavement) {
  return flat(color, `paving:${color}`, repeat, (ctx, w, h) => {
    const random = rng(5);
    const n = 4, s = w / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      ctx.fillStyle = `rgba(${random() > 0.5 ? "255,255,255" : "0,0,0"},${0.03 + random() * 0.04})`;
      ctx.fillRect(x * s, y * s, s, s);
    }
    ctx.strokeStyle = "rgba(23,19,31,.45)"; ctx.lineWidth = 2;
    for (let i = 0; i <= n; i++) {
      ctx.beginPath(); ctx.moveTo(i * s, 0); ctx.lineTo(i * s, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * s); ctx.lineTo(w, i * s); ctx.stroke();
    }
  });
}

export function grass(repeat: readonly [number, number]) {
  return flat(PALETTE.grass, "grass", repeat, (ctx, w, h) => {
    const random = rng(8);
    ctx.strokeStyle = "rgba(23,40,20,.35)"; ctx.lineWidth = 2;
    for (let i = 0; i < 70; i++) {
      const x = random() * w, y = random() * h;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 3, y - 7); ctx.moveTo(x + 4, y); ctx.lineTo(x + 8, y - 5); ctx.stroke();
    }
  });
}

/** The cut side of the diorama: layers of soil and stone, inked like a cross-section. */
export function strata(repeat: readonly [number, number]) {
  return repeated(canvasTexture("strata", 512, 128, (ctx, w, h) => {
    const bands = ["#7a8a52", "#6b4a36", "#5a3e2e", "#7d6a5a", "#4a352a"];
    const edges = [0, 0.12, 0.42, 0.66, 0.84, 1];
    bands.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, edges[i]! * h);
      for (let x = 0; x <= w; x += 32) ctx.lineTo(x, edges[i]! * h + (i ? Math.sin(x * 0.05 + i) * 3 : 0));
      ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
      if (i) { ink(ctx, 2); ctx.beginPath(); for (let x = 0; x <= w; x += 32) ctx.lineTo(x, edges[i]! * h + Math.sin(x * 0.05 + i) * 3); ctx.stroke(); }
    });
    const random = rng(12);
    ctx.fillStyle = "rgba(23,19,31,.35)";
    for (let i = 0; i < 40; i++) { ctx.beginPath(); ctx.ellipse(random() * w, h * (0.5 + random() * 0.45), 3 + random() * 6, 2 + random() * 3, 0, 0, Math.PI * 2); ctx.fill(); }
  }), repeat);
}

/** Red clay roof tiles in scalloped rows. */
export function roofTiles(repeat: readonly [number, number]) {
  return flat(PALETTE.tile, "tiles", repeat, (ctx, w, h) => {
    const rows = 8, cols = 8, rh = h / rows, cw = w / cols;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      halftone(ctx, 0, y + rh * 0.55, w, rh * 0.45, "rgba(90,30,20,.45)", 6, 0, 1);
      ink(ctx, 2);
      for (let c = 0; c <= cols; c++) {
        const x = c * cw + (r % 2 ? cw / 2 : 0);
        ctx.beginPath(); ctx.arc(x, y + rh, cw / 2, Math.PI, 0, false); ctx.stroke();
      }
    }
  });
}

/* ---------- Facades ---------- */

export type PaintedFacade = { map: THREE.Texture; emissive: THREE.Texture };

const PX = 40; // canvas pixels per metre on facades

/** Paints a facade twice: the colour map, and an emissive map where only the lit windows shine. */
function facadeTexture(key: string, widthM: number, heightM: number,
  paint: (ctx: CanvasRenderingContext2D, glow: CanvasRenderingContext2D, w: number, h: number, m: number) => void): PaintedFacade {
  const hit = cache.get(key);
  if (hit) return { map: hit, emissive: cache.get(`${key}:glow`)! };
  const scale = Math.min(PX, 2048 / Math.max(widthM, heightM));
  const w = Math.max(16, Math.round(widthM * scale)), h = Math.max(16, Math.round(heightM * scale));
  const [a, b] = [document.createElement("canvas"), document.createElement("canvas")];
  a.width = b.width = w; a.height = b.height = h;
  const ctx = a.getContext("2d")!, glow = b.getContext("2d")!;
  glow.fillStyle = "#000"; glow.fillRect(0, 0, w, h);
  paint(ctx, glow, w, h, scale);
  const make = (canvas: HTMLCanvasElement, k: string) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    cache.set(k, t);
    return t;
  };
  return { map: make(a, key), emissive: make(b, `${key}:glow`) };
}

/** Warm interior: a lit window with a hint of a room (a curtain, some furniture). */
function litWindow(ctx: CanvasRenderingContext2D, glow: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, random: () => number) {
  const curtain = random() > 0.5, furniture = random() > 0.6;
  for (const c of [ctx, glow]) {
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, "#ffe3a3"); g.addColorStop(1, "#ffb453");
    c.fillStyle = g; c.fillRect(x, y, w, h);
    c.fillStyle = "rgba(150,70,30,.35)";
    if (curtain) c.fillRect(x, y, w * 0.22, h);
    if (furniture) c.fillRect(x + w * 0.55, y + h * 0.55, w * 0.3, h * 0.45);
  }
}

function darkWindow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = PALETTE.windowDark; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "rgba(160,190,255,.22)";
  ctx.beginPath(); ctx.moveTo(x, y + h * 0.7); ctx.lineTo(x + w * 0.7, y); ctx.lineTo(x + w, y); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
}

export type FacadeOptions = { shop?: boolean; side?: boolean; plain?: boolean };

/**
 * An old-town house front: plaster, sandstone window surrounds, green shutters, and at street level
 * either a shop window or an arched door on a stone plinth.
 */
export function oldTownFacade(seed: number, color: string, widthM: number, heightM: number, floors: number, opts: FacadeOptions = {}) {
  return facadeTexture(`old:${seed}:${color}:${widthM}:${heightM}:${floors}:${opts.shop}:${opts.side}`, widthM, heightM, (ctx, glow, w, h, m) => {
    const random = rng(seed);
    ctx.fillStyle = color; ctx.fillRect(0, 0, w, h);
    halftone(ctx, 0, 0, w, m * 1.4, "rgba(40,30,60,.28)", 7, 1, 0);
    const floorH = h / floors;
    const bays = opts.side ? Math.max(1, Math.round(widthM / 5)) : Math.max(2, Math.round(widthM / 2.7));
    const bayW = w / bays;
    for (let f = 0; f < floors; f++) {
      const top = h - (f + 1) * floorH;
      if (f === 0) {
        ctx.fillStyle = PALETTE.sandstone; ctx.fillRect(0, top + floorH * 0.12, w, floorH * 0.88);
        ink(ctx, 3); ctx.beginPath(); ctx.moveTo(0, top + floorH * 0.12); ctx.lineTo(w, top + floorH * 0.12); ctx.stroke();
        if (opts.side) continue;
        if (opts.shop) {
          const sw = Math.min(w - m * 1.6, m * 6.5), sx = (w - sw) / 2, sy = top + floorH * 0.3, sh = floorH * 0.66;
          litWindow(ctx, glow, sx, sy, sw * 0.68, sh, random);
          ctx.fillStyle = "#5a3a2a"; ctx.fillRect(sx + sw * 0.74, sy, sw * 0.26, sh);
          for (const g of [ctx, glow]) { g.fillStyle = "#ffbf6a"; g.fillRect(sx + sw * 0.78, sy + sh * 0.1, sw * 0.18, sh * 0.35); }
          ink(ctx, 3); ctx.strokeRect(sx, sy, sw * 0.68, sh); ctx.strokeRect(sx + sw * 0.74, sy, sw * 0.26, sh);
        } else {
          const dw = m * 1.3, dx = w / 2 - dw / 2, dy = top + floorH * 0.3, dh = floorH * 0.7;
          ctx.fillStyle = "#6a3f2c"; ctx.beginPath(); ctx.moveTo(dx, dy + dh); ctx.lineTo(dx, dy + dw / 2); ctx.arc(dx + dw / 2, dy + dw / 2, dw / 2, Math.PI, 0); ctx.lineTo(dx + dw, dy + dh); ctx.closePath(); ctx.fill();
          ink(ctx, 3); ctx.stroke();
          for (let b = 0; b < bays; b++) {
            const cx = (b + 0.5) * bayW;
            if (Math.abs(cx - w / 2) < m * 1.4) continue;
            const ww = m * 0.9, wh = floorH * 0.4, wx = cx - ww / 2, wy = top + floorH * 0.36;
            if (random() > 0.6) litWindow(ctx, glow, wx, wy, ww, wh, random); else darkWindow(ctx, wx, wy, ww, wh);
            ink(ctx, 3); ctx.strokeRect(wx, wy, ww, wh);
          }
        }
        continue;
      }
      ctx.fillStyle = "rgba(255,255,255,.22)"; ctx.fillRect(0, top + floorH - m * 0.18, w, m * 0.18);
      ink(ctx, 2); ctx.beginPath(); ctx.moveTo(0, top + floorH); ctx.lineTo(w, top + floorH); ctx.stroke();
      for (let b = 0; b < bays; b++) {
        if (opts.side && random() > 0.45) continue;
        const cx = (b + 0.5) * bayW, ww = m * 1.05, wh = floorH * 0.55, wx = cx - ww / 2, wy = top + floorH * 0.22;
        ctx.fillStyle = PALETTE.sandstone; ctx.fillRect(wx - m * 0.16, wy - m * 0.16, ww + m * 0.32, wh + m * 0.32);
        ink(ctx, 2.5); ctx.strokeRect(wx - m * 0.16, wy - m * 0.16, ww + m * 0.32, wh + m * 0.32);
        if (random() > 0.55) litWindow(ctx, glow, wx, wy, ww, wh, random); else darkWindow(ctx, wx, wy, ww, wh);
        ink(ctx, 2); ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh); ctx.moveTo(wx, wy + wh * 0.38); ctx.lineTo(wx + ww, wy + wh * 0.38); ctx.stroke();
        ink(ctx, 3); ctx.strokeRect(wx, wy, ww, wh);
        if (!opts.side) for (const sx of [wx - m * 0.16 - ww * 0.48, wx + ww + m * 0.16]) {
          ctx.fillStyle = PALETTE.shutter; ctx.fillRect(sx, wy, ww * 0.48, wh);
          ctx.strokeStyle = "rgba(20,40,25,.6)"; ctx.lineWidth = 1.5;
          for (let ly = wy + 5; ly < wy + wh; ly += 5) { ctx.beginPath(); ctx.moveTo(sx + 2, ly); ctx.lineTo(sx + ww * 0.48 - 2, ly); ctx.stroke(); }
          ink(ctx, 2.5); ctx.strokeRect(sx, wy, ww * 0.48, wh);
        }
      }
    }
    halftone(ctx, 0, h - m * 1.2, w, m * 1.2, "rgba(40,30,60,.3)", 7, 0, 1);
    ink(ctx, 5); ctx.strokeRect(0, 0, w, h);
  });
}

/** A newer block: light render, a tidy grid of tall windows, a glazed shop at street level. */
export function modernFacade(seed: number, color: string, widthM: number, heightM: number, floors: number, opts: FacadeOptions = {}) {
  return facadeTexture(`modern:${seed}:${color}:${widthM}:${heightM}:${floors}:${opts.shop}:${opts.side}`, widthM, heightM, (ctx, glow, w, h, m) => {
    const random = rng(seed);
    ctx.fillStyle = color; ctx.fillRect(0, 0, w, h);
    const floorH = h / floors;
    const bays = Math.max(2, Math.round(widthM / (opts.side ? 3.6 : 2.4)));
    const bayW = w / bays;
    for (let f = 0; f < floors; f++) {
      const top = h - (f + 1) * floorH;
      ink(ctx, 2); ctx.beginPath(); ctx.moveTo(0, top + floorH); ctx.lineTo(w, top + floorH); ctx.stroke();
      if (f === 0 && !opts.side) {
        ctx.fillStyle = "#4a4d58"; ctx.fillRect(0, top + floorH * 0.1, w, floorH * 0.9);
        const gx = m * 0.5, gy = top + floorH * 0.18, gw = w - m, gh = floorH * 0.82;
        if (opts.shop) litWindow(ctx, glow, gx, gy, gw, gh, random); else darkWindow(ctx, gx, gy, gw, gh);
        ink(ctx, 2); for (let x = gx + m * 2; x < gx + gw; x += m * 2) { ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x, gy + gh); ctx.stroke(); }
        ink(ctx, 3); ctx.strokeRect(gx, gy, gw, gh);
        continue;
      }
      for (let b = 0; b < bays; b++) {
        if (opts.side && random() > 0.6) continue;
        const cx = (b + 0.5) * bayW, ww = Math.min(bayW * 0.62, m * 1.5), wh = floorH * 0.7, wx = cx - ww / 2, wy = top + floorH * 0.14;
        if (random() > 0.58) litWindow(ctx, glow, wx, wy, ww, wh, random); else darkWindow(ctx, wx, wy, ww, wh);
        ink(ctx, 2.5); ctx.strokeRect(wx, wy, ww, wh);
      }
    }
    halftone(ctx, 0, h - m * 1.2, w, m * 1.2, "rgba(40,30,60,.22)", 7, 0, 1);
    ink(ctx, 5); ctx.strokeRect(0, 0, w, h);
  });
}

/**
 * FHMM: anthracite slatted bands alternating with ribbon windows behind fine fins, a fully glazed
 * ground floor, and on the crown the white "fh|mm" mark near the right-hand corner.
 * `door` is where the entrance sits, as a fraction of the width.
 */
export function fhmmFacade(key: string, widthM: number, storeys: readonly number[], opts: { glazedGround?: boolean; crown?: boolean; logo?: boolean; door?: number } = {}) {
  const heightM = storeys.reduce((a, b) => a + b, 0);
  return facadeTexture(`fhmm:${key}`, widthM, heightM, (ctx, glow, w, h, m) => {
    const random = rng(Math.round(widthM * 31 + heightM));
    ctx.fillStyle = PALETTE.fhmm; ctx.fillRect(0, 0, w, h);
    const slats = (y: number, hh: number) => {
      ctx.fillStyle = "#373943"; ctx.fillRect(0, y, w, hh);
      ctx.strokeStyle = "rgba(10,10,16,.55)"; ctx.lineWidth = 1.5;
      for (let x = 3; x < w; x += 6) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + hh); ctx.stroke(); }
      ink(ctx, 2.5); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.moveTo(0, y + hh); ctx.lineTo(w, y + hh); ctx.stroke();
    };
    let y = h;
    storeys.forEach((sh, i) => {
      const top = y - sh * m;
      const crown = opts.crown && i === storeys.length - 1;
      if (crown) {
        slats(top, sh * m);
      } else if (i === 0 && opts.glazedGround) {
        const gy = top + m * 0.5, gh = sh * m - m * 0.5;
        for (const c of [ctx, glow]) { c.fillStyle = "#ffd894"; c.fillRect(0, gy, w, gh); }
        ctx.fillStyle = "rgba(120,80,40,.35)";
        for (let x = 0; x < w; x += m * 3) if (random() > 0.5) ctx.fillRect(x + m * 0.4, gy + gh * 0.55, m * 1.6, gh * 0.45);
        slats(top, m * 0.5);
        ink(ctx, 2); for (let x = 0; x < w; x += m * 1.5) { ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x, gy + gh); ctx.stroke(); }
        if (opts.door !== undefined) {
          const dx = opts.door * w;
          ctx.fillStyle = "#1f2330"; ctx.fillRect(dx - m * 1.4, gy + gh * 0.15, m * 2.8, gh * 0.85);
          ctx.fillStyle = "#ffe7b0"; ctx.fillRect(dx - m * 1.25, gy + gh * 0.2, m * 1.15, gh * 0.8); ctx.fillRect(dx + m * 0.1, gy + gh * 0.2, m * 1.15, gh * 0.8);
          ink(ctx, 3); ctx.strokeRect(dx - m * 1.4, gy + gh * 0.15, m * 2.8, gh * 0.85);
        }
      } else {
        const band = sh * m * 0.36;
        slats(top + sh * m - band, band);
        const wy = top, wh = sh * m - band;
        ctx.fillStyle = PALETTE.windowDark; ctx.fillRect(0, wy, w, wh);
        for (let x = 0; x < w; x += m * 2.4) {
          if (random() > 0.6) {
            const run = m * 2.4 * (1 + Math.floor(random() * 3));
            ctx.fillStyle = "#f6c66f"; ctx.fillRect(x, wy + 2, Math.min(run, w - x), wh - 4);
            glow.fillStyle = "#e0a24a"; glow.fillRect(x, wy + 2, Math.min(run, w - x), wh - 4);
            x += run - m * 2.4;
          }
        }
        ctx.fillStyle = "rgba(20,20,30,.75)";
        for (let x = 0; x < w; x += m * 0.6) ctx.fillRect(x, wy, 2, wh);
      }
      y = top;
    });
    if (opts.logo) {
      const sh = storeys[storeys.length - 1]! * m;
      const font = `700 ${Math.round(sh * 0.55)}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
      for (const c of [ctx, glow]) {
        c.fillStyle = "#ffffff"; c.font = font; c.textBaseline = "middle"; c.textAlign = "right";
        c.fillText("fh|mm", w - m * 1.6, sh * 0.52);
      }
    }
    ink(ctx, 5); ctx.strokeRect(0, 0, w, h);
  });
}

/**
 * AI CASINO: a grid of large red glass panels, lit from within, with dark mullions and a few small
 * square windows. The emissive map repeats the red, so the facade glows. `door` as a fraction of the width.
 */
export function casinoFacade(key: string, widthM: number, heightM: number, opts: { red: boolean; door?: number }) {
  return facadeTexture(`casino:${key}`, widthM, heightM, (ctx, glow, w, h, m) => {
    const random = rng(Math.round(widthM * 17 + heightM));
    const cols = Math.round(widthM / 1.6), rows = Math.round(heightM / 1.75);
    const cw = w / cols, rh = h / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = c * cw, y = r * rh;
      if (opts.red) {
        const v = 0.8 + random() * 0.2 - (r / rows) * 0.12;
        ctx.fillStyle = `rgb(${Math.round(232 * v)},${Math.round(40 * v)},${Math.round(58 * v)})`; ctx.fillRect(x, y, cw, rh);
        glow.fillStyle = `rgb(${Math.round(190 * v)},${Math.round(18 * v)},${Math.round(34 * v)})`; glow.fillRect(x, y, cw, rh);
        ctx.fillStyle = "rgba(255,190,190,.16)";
        ctx.beginPath(); ctx.moveTo(x + cw * 0.1, y + rh * 0.8); ctx.lineTo(x + cw * 0.5, y + rh * 0.1); ctx.lineTo(x + cw * 0.62, y + rh * 0.1); ctx.lineTo(x + cw * 0.22, y + rh * 0.8); ctx.closePath(); ctx.fill();
      } else {
        ctx.fillStyle = random() > 0.5 ? "#26324a" : "#2c3956"; ctx.fillRect(x, y, cw, rh);
        ctx.fillStyle = "rgba(150,180,255,.12)"; ctx.fillRect(x, y, cw * 0.4, rh);
      }
    }
    for (let i = 0; i < 3; i++) {
      const c = 2 + Math.floor(random() * (cols - 4)), r = 1 + Math.floor(random() * 3);
      for (const g of [ctx, glow]) { g.fillStyle = "#ffd58a"; g.fillRect(c * cw + cw * 0.2, r * rh + rh * 0.2, cw * 0.6, rh * 0.6); }
    }
    ctx.strokeStyle = opts.red ? "#4a0a14" : INK; ctx.lineWidth = 3;
    for (let c = 0; c <= cols; c++) { ctx.beginPath(); ctx.moveTo(c * cw, 0); ctx.lineTo(c * cw, h); ctx.stroke(); }
    for (let r = 0; r <= rows; r++) { ctx.beginPath(); ctx.moveTo(0, r * rh); ctx.lineTo(w, r * rh); ctx.stroke(); }
    if (opts.door !== undefined) {
      const dx = opts.door * w, dw = m * 4.4, dh = m * 3.6;
      for (const g of [ctx, glow]) { g.fillStyle = "#ffe0a8"; g.fillRect(dx - dw / 2, h - dh, dw, dh); }
      ink(ctx, 4); ctx.strokeRect(dx - dw / 2, h - dh, dw, dh);
      ctx.beginPath(); ctx.moveTo(dx, h - dh); ctx.lineTo(dx, h); ctx.stroke();
    }
    ink(ctx, 5); ctx.strokeRect(0, 0, w, h);
  });
}

/** The LED band's running text: dot-matrix letters on black, made to scroll. */
export function ledBand(text: string) {
  return canvasTexture(`led:${text}`, 2048, 64, (ctx, w, h) => {
    ctx.fillStyle = "#0d0a10"; ctx.fillRect(0, 0, w, h);
    const g = document.createElement("canvas"); g.width = w; g.height = h;
    const gx = g.getContext("2d")!;
    gx.fillStyle = "#fff"; gx.font = `800 ${h * 0.72}px "Helvetica Neue", Arial, sans-serif`; gx.textBaseline = "middle";
    const unit = gx.measureText(text).width + 60;
    for (let x = 0; x < w; x += unit) gx.fillText(text, x, h * 0.54);
    const data = gx.getImageData(0, 0, w, h).data;
    for (let y = 3; y < h; y += 6) for (let x = 3; x < w; x += 6) {
      const on = data[(y * w + x) * 4 + 3]! > 100;
      ctx.fillStyle = on ? "#ffe9c2" : "#2a1418";
      ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill();
    }
  });
}

/** The casino's mark: a red block with a white spade, and "AI Casino" in white script beside it. */
export function casinoLogo() {
  return canvasTexture("casino-logo", 1024, 320, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const s = h * 0.7, x = 20, y = (h - s) / 2;
    ctx.fillStyle = "#e8283a"; ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 10; ctx.strokeRect(x + 5, y + 5, s - 10, s - 10);
    ctx.fillStyle = "#fff";
    const cx = x + s / 2, cy = y + s * 0.47, r = s * 0.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 1.5);
    ctx.bezierCurveTo(cx + r * 1.7, cy - r * 0.2, cx + r * 1.2, cy + r * 1.1, cx, cy + r * 0.45);
    ctx.bezierCurveTo(cx - r * 1.2, cy + r * 1.1, cx - r * 1.7, cy - r * 0.2, cx, cy - r * 1.5);
    ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx, cy + r * 0.2); ctx.lineTo(cx + r * 0.55, cy + r * 1.55); ctx.lineTo(cx - r * 0.55, cy + r * 1.55); ctx.closePath(); ctx.fill();
    ctx.font = `italic 700 ${h * 0.42}px "Snell Roundhand", "Brush Script MT", "Segoe Script", cursive`;
    ctx.textBaseline = "middle";
    ctx.fillText("AI Casino", x + s + 40, h * 0.42);
    ctx.font = `700 ${h * 0.13}px "Helvetica Neue", Arial, sans-serif`;
    ctx.fillText("B A S E L", x + s + 150, h * 0.8);
  });
}

/** A shop sign: lettering on a painted board, inked round the edge. */
export function signBoard(text: string, bg: string, fg: string, opts: { width?: number; height?: number } = {}) {
  const width = opts.width ?? 512, height = opts.height ?? 96;
  return canvasTexture(`sign:${text}:${bg}:${fg}:${width}x${height}`, width, height, (ctx, w, h) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = fg;
    let size = h * 0.56;
    ctx.font = `700 ${size}px "Helvetica Neue", Arial, sans-serif`;
    while (ctx.measureText(text).width > w * 0.86 && size > 10) { size -= 2; ctx.font = `700 ${size}px "Helvetica Neue", Arial, sans-serif`; }
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(text, w / 2, h * 0.54);
    ink(ctx, 8); ctx.strokeRect(4, 4, w - 8, h - 8);
  });
}

/** Awning stripes. */
export function awning(a: string, b: string) {
  return canvasTexture(`awning:${a}:${b}`, 256, 64, (ctx, w, h) => {
    const n = 8;
    for (let i = 0; i < n; i++) { ctx.fillStyle = i % 2 ? b : a; ctx.fillRect((i * w) / n, 0, w / n, h); }
    ink(ctx, 4); ctx.strokeRect(2, 2, w - 4, h - 4);
  });
}

/** Soft round glow: the light pools under the lamps. */
export function softDisc(color: string) {
  return canvasTexture(`disc:${color}`, 128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}

/** Art-deco wall panels for the casino hall: burgundy with gold fans and pinstripes. */
export function decoWall() {
  return canvasTexture("deco-wall", 512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#5e1424"; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#e0b04f"; ctx.lineWidth = 4;
    ctx.strokeRect(30, 40, w - 60, h - 80);
    ctx.lineWidth = 2; ctx.strokeRect(44, 54, w - 88, h - 108);
    ctx.save(); ctx.translate(w / 2, 54);
    for (let i = 0; i <= 12; i++) { const a = Math.PI * (i / 12); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 120, Math.sin(a) * 120); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0, 0, 120, 0, Math.PI); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = "#2a0a12"; ctx.fillRect(0, h - 40, w, 40);
    ctx.fillStyle = "#e0b04f"; ctx.fillRect(0, h - 42, w, 4);
  });
}

export function loadImage(url: string, repeat?: readonly [number, number]) {
  const hit = cache.get(url);
  if (hit) return repeat ? repeated(hit, repeat) : hit;
  const texture = new THREE.TextureLoader().load(url);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  cache.set(url, texture);
  return repeat ? repeated(texture, repeat) : texture;
}

/* ---------- The Rhine ---------- */

/** Sandstone blocks in courses: quay walls and bridge masonry. */
export function ashlar(repeat: readonly [number, number], color: string = PALETTE.sandstone) {
  return flat(color, `ashlar:${color}`, repeat, (ctx, w, h) => {
    const random = rng(21);
    const rows = 6, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = r % 2 ? -w / 8 : 0;
      while (x < w) {
        const bw = w / 4 + (random() - 0.5) * w / 10;
        ctx.fillStyle = `rgba(${random() > 0.5 ? "255,240,220" : "60,30,20"},${0.05 + random() * 0.07})`;
        ctx.fillRect(x, r * rh, bw, rh);
        ink(ctx, 2); ctx.beginPath(); ctx.moveTo(x, r * rh); ctx.lineTo(x, (r + 1) * rh); ctx.stroke();
        x += bw;
      }
      ink(ctx, 2); ctx.beginPath(); ctx.moveTo(0, r * rh); ctx.lineTo(w, r * rh); ctx.stroke();
    }
  });
}

/** River water: deep blue with drawn ripple strokes. */
export function riverWater(repeat: readonly [number, number]) {
  return flat("#2c5f9e", "river", repeat, (ctx, w, h) => {
    const random = rng(33);
    ctx.lineCap = "round";
    for (let i = 0; i < 26; i++) {
      const x = random() * w, y = random() * h, l = 20 + random() * 40;
      ctx.strokeStyle = random() > 0.4 ? "rgba(160,210,255,.45)" : "rgba(15,30,70,.5)";
      ctx.lineWidth = 2 + random() * 2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + l / 2, y - 4, x + l, y); ctx.stroke();
    }
  });
}

/**
 * The side of the Mittlere Brücke: sandstone with round arches springing from the water,
 * their insides in deep shadow. `waterFromTop` is where the river meets the wall, in metres.
 */
export function bridgeSide(widthM: number, heightM: number, arches: number, waterFromTop: number) {
  return canvasTexture(`bridge:${widthM}:${heightM}:${arches}:${waterFromTop}`, widthM * 40, heightM * 40, (ctx, w, h) => {
    const m = w / widthM;
    ctx.fillStyle = PALETTE.sandstone; ctx.fillRect(0, 0, w, h);
    const random = rng(44);
    for (let y = 0; y < h; y += m * 0.5) for (let x = (y / (m * 0.5)) % 2 ? -m * 0.6 : 0; x < w; x += m * 1.2) {
      ctx.fillStyle = `rgba(${random() > 0.5 ? "255,240,220" : "60,30,20"},${0.04 + random() * 0.06})`;
      ctx.fillRect(x, y, m * 1.2, m * 0.5);
    }
    const water = waterFromTop * m, span = w / arches;
    for (let i = 0; i < arches; i++) {
      const cx = (i + 0.5) * span, rx = span * 0.38, ry = water - m * 0.45;
      ctx.fillStyle = "#151a30";
      ctx.beginPath(); ctx.ellipse(cx, water, rx, ry, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
      // Voussoirs round the arch.
      ink(ctx, 4); ctx.beginPath(); ctx.ellipse(cx, water, rx, ry, 0, Math.PI, 0); ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(cx, water, rx + m * 0.35, ry + m * 0.3, 0, Math.PI, 0); ctx.stroke();
      for (let k = 1; k < 9; k++) {
        const a = Math.PI + (k / 9) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * rx, water + Math.sin(a) * ry);
        ctx.lineTo(cx + Math.cos(a) * (rx + m * 0.35), water + Math.sin(a) * (ry + m * 0.3));
        ctx.stroke();
      }
    }
    ctx.fillStyle = "#2c5f9e"; ctx.fillRect(0, water, w, h - water);
    ink(ctx, 3); ctx.beginPath(); ctx.moveTo(0, m * 0.25); ctx.lineTo(w, m * 0.25); ctx.stroke();
    ink(ctx, 5); ctx.strokeRect(0, 0, w, h);
  });
}
