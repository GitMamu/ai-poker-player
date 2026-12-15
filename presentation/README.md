# ai-poker-player-slides — presentation (17.12.2026)

`ai-poker-player-slides.html` is the whole presentation in one file: the 3D Basel city and its slides.
No server, no internet, nothing to install.

**To open it:** download `ai-poker-player-slides.html` (on GitHub: open the file, then the download
button "Download raw file"), and double-click it. It opens in any current browser (Chrome, Edge,
Firefox, Safari).

**Controls:** click a building, or press → to start. ← / → step through the slides,
F toggles fullscreen.

**Rebuilding it:** the city and the deck live on the `city-3d` branch. There, from `apps/web`:

```sh
npm run present:export
```

This builds the deck and writes it here again.
