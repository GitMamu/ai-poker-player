import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

/**
 * The presentation: the city as a slide deck, built on its own from present/ (the poker app is
 * not part of it). `npm run present` serves it; `npm run present:build` writes present/dist/,
 * an index.html that opens straight from the disk, with the slide images next to it.
 */
export default defineConfig({
  root: fileURLToPath(new URL("./present", import.meta.url)),
  base: "./",
  plugins: [react()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    // Everything (code, styles, the fonts) goes into the page itself, so it runs from file://.
    assetsInlineLimit: () => true,
    cssCodeSplit: false,
    modulePreload: false,
    chunkSizeWarningLimit: 4000,
    rollupOptions: { output: { inlineDynamicImports: true } }
  }
});
