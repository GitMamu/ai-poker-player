// Puts the built script and stylesheet inside present/dist/index.html, so the deck opens from the
// disk (browsers will not load a module script from file://) and can be carried on a USB stick.
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dist = join(dirname(fileURLToPath(import.meta.url)), "dist");
let html = readFileSync(join(dist, "index.html"), "utf8");
const used = [];
html = html.replace(/<link rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/g, (_, file) => {
  used.push(file);
  return `<style>${readFileSync(join(dist, file), "utf8")}</style>`;
});
html = html.replace(/<script type="module"[^>]*src="\.\/([^"]+)"[^>]*><\/script>/g, (_, file) => {
  used.push(file);
  // A "</script" inside the code would end the tag early.
  const js = readFileSync(join(dist, file), "utf8").replace(/<\/script/gi, "<\\/script");
  return `<script type="module">${js}</script>`;
});
// The script needs the page's elements, so it runs at the end of the body.
const moved = html.match(/<script type="module">[\s\S]*?<\/script>/);
// (Function replacements: the code is full of "$" sequences a replacement string would expand.)
if (moved) html = html.replace(moved[0], () => "").replace("</body>", () => `${moved[0]}\n</body>`);
writeFileSync(join(dist, "index.html"), html);
for (const file of used) rmSync(join(dist, file));
rmSync(join(dist, "assets"), { recursive: true, force: true });
console.log(`present/dist/index.html: ${(html.length / 1e6).toFixed(1)} MB, ${used.length} files inlined`);
