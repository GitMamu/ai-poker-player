import { StrictMode, useState } from "react";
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

createRoot(document.getElementById("root")!).render(
  <StrictMode><Root /></StrictMode>
);
