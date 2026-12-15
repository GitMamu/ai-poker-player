import { lazy, StrictMode, Suspense, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/press-start-2p/400.css";
import "@fontsource/vt323/400.css";
import { App } from "./App.js";
import { Intro, shouldShowIntro } from "./Intro.js";

function Root() {
  const [intro, setIntro] = useState(shouldShowIntro);
  return (
    <>
      <div inert={intro || undefined}><App /></div>
      {intro && <Intro onDone={() => setIntro(false)} />}
    </>
  );
}

/** ?city opens the 3D street on its own while the world is being built. */
const CityPreview = lazy(() => import("./world/CityScene.js"));
const preview = new URLSearchParams(location.search).has("city");
if (preview) document.body.classList.add("city-preview");

createRoot(document.getElementById("root")!).render(
  <StrictMode>{preview ? <Suspense fallback={null}><CityPreview /></Suspense> : <Root />}</StrictMode>
);
