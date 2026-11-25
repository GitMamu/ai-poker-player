import { useEffect, useRef, useState } from "react";
import { useI18n } from "./i18n.js";

/** The link to the hand shown in the Replay tab, with a button to copy it. `url` is null when the hand cannot be shared. */
export function SharePanel({ url }: Readonly<{ url: string | null }>) {
  const t = useI18n();
  const s = t.share;
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setFailed(false);
      setCopied(true);
    } catch {
      // The browser does not allow it here (for example on a plain http page): select the link and say so.
      box.current?.focus();
      box.current?.select();
      setFailed(true);
    }
  };
  return (
    <section className="panel-section" aria-label={s.title}>
      <h2>{s.title}</h2>
      {url === null ? <p className="note">{s.unavailable}</p> : (
        <>
          <label className="field">
            <span>{s.link}</span>
            <input ref={box} type="text" readOnly value={url} onFocus={(event) => event.currentTarget.select()} />
          </label>
          <button type="button" className="secondary" onClick={copy}>{copied ? s.copied : s.copy}</button>
          {failed && <p role="status">{s.copyFailed}</p>}
        </>
      )}
      <p className="note">{s.note}</p>
    </section>
  );
}
