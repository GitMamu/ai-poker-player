# Presentation

The city as a slide deck: the map is the home screen, each building a chapter. Click a building
(or press →) and the camera flies there and its slides open out of it.

- `npm run present --workspace @ai-poker/web`: run it at http://localhost:5173
- `npm run present:build --workspace @ai-poker/web`: build `present/dist/index.html`, one file
  that opens from the disk without a server. Copy the `slides/` folder with it if you use pictures.
- Slides and stations: `src/stations.ts`. Pictures: `public/slides/`.

Keys: → / Space / clicker = next, ← = back, Esc = back to the map, 1–9 = jump to a station,
F = fullscreen. Drag to move the map, scroll to zoom.
