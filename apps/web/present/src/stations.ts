import { CASINO, DREISPITZ, FHMM, FHMM_HEIGHT, KLYBECK, NOVARTIS, ROCHE, STUECKI, UNI } from "../../src/world/layout.js";

/**
 * THE PRESENTATION'S CONTENT. Edit this file when the pptx is ready.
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
 * Pictures go in apps/web/present/public/slides/… and are written here without "public/".
 * To use the finished pptx as is: File → Export → PNG (every slide), drop the images into
 * public/slides/<station>/ and list them as full image slides.
 */

export const DECK = {
  title: "Presentation title",
  subtitle: "Subtitle · your name · date",
  hint: "Click a building, or press → to start"
};

export type Slide = {
  title?: string;
  subtitle?: string;
  text?: string;
  bullets?: string[];
  image?: string;
  /** The image is the whole slide (an exported pptx slide). */
  full?: boolean;
};

/** A ground rectangle and its tallest height: what the camera frames, and where a click counts. */
export type Frame = { minX: number; maxX: number; minZ: number; maxZ: number; height: number };

export type Station = {
  id: string;
  /** The short name on the pin over the building. */
  label: string;
  color: string;
  frame: Frame;
  slides: Slide[];
};

/** Placeholder slides until the pptx is done. */
const placeholder = (topic: string): Slide[] => [
  { title: topic, subtitle: "Chapter introduction" },
  { title: "Key points", bullets: ["First point", "Second point", "Third point"] },
  { title: "Details", text: "A paragraph of text for this part of the talk. Replace it in present/src/stations.ts." }
];

export const STATIONS: Station[] = [
  {
    id: "fhmm",
    label: "FHNW · Dreispitz",
    color: "#7fd1ff",
    frame: { minX: FHMM.plaza.minX, maxX: DREISPITZ.helsinki.maxX, minZ: DREISPITZ.rail.tracks[0], maxZ: DREISPITZ.platz.maxZ, height: FHMM_HEIGHT },
    slides: placeholder("Introduction")
  },
  {
    id: "casino",
    label: "AI Casino",
    color: "#ff7a8a",
    frame: { ...CASINO.forecourt, height: CASINO.height },
    slides: placeholder("The idea")
  },
  {
    id: "roche",
    label: "Roche Towers",
    color: "#6fe0d0",
    frame: { ...ROCHE.area, height: 80 },
    slides: placeholder("Research")
  },
  {
    id: "stuecki",
    label: "Stücki Park",
    color: "#ffcf7a",
    frame: { ...STUECKI.campus, height: 26 },
    slides: placeholder("Development")
  },
  {
    id: "klybeck",
    label: "kHaus · Klybeck",
    color: "#9be38f",
    frame: { minX: KLYBECK.quay.minX - 14, maxX: KLYBECK.quay.maxX, minZ: KLYBECK.quay.minZ, maxZ: KLYBECK.quay.maxZ, height: KLYBECK.khaus.height },
    slides: placeholder("Results")
  },
  {
    id: "novartis",
    label: "Novartis Campus",
    color: "#c9a2ff",
    frame: { ...NOVARTIS.area, height: NOVARTIS.tower.height },
    slides: placeholder("Outlook")
  },
  {
    id: "uni",
    label: "Universität Basel",
    color: "#ff9a6a",
    frame: { ...UNI.area, height: UNI.biozentrum.height },
    slides: placeholder("Conclusion")
  }
];
