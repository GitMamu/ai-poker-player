// Copies the built deck into the repo as presentation/ai-poker-player-slides.html: one file with
// everything inside it, which opens straight from the disk (double-click, no server needed).
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "..", "..", "presentation");
mkdirSync(out, { recursive: true });
copyFileSync(join(here, "dist", "index.html"), join(out, "ai-poker-player-slides.html"));
// Slide pictures, once there are any, travel next to the page.
const slides = join(here, "dist", "slides");
if (existsSync(slides) && readdirSync(slides, { recursive: true }).some((f) => !String(f).endsWith(".gitkeep")))
  cpSync(slides, join(out, "slides"), { recursive: true });
console.log("presentation/ai-poker-player-slides.html written");
