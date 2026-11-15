import { useEffect, useRef, useState } from "react";
import type { HelperInput, HelperResult, SeatOddsInput } from "./odds.js";
import type { OddsRequest, OddsResponse } from "./odds.worker.js";

type Job = Readonly<{ kind: "seats"; input: SeatOddsInput }> | Readonly<{ kind: "helper"; input: HelperInput }>;
type ResultOf<J> = J extends { kind: "seats" } ? number[] : HelperResult;

/**
 * Runs one odds job in a background worker whenever `job` changes (compared as JSON).
 * Pass null to stay idle; the worker is only created once a job is requested.
 * Returns the latest finished result for the current job, or null while it is computing.
 */
export function useOdds<J extends Job>(job: J | null): ResultOf<J> | null {
  const workerRef = useRef<Worker | null>(null);
  const idRef = useRef(0);
  const [done, setDone] = useState<{ key: string; result: unknown } | null>(null);
  const jobKey = job ? JSON.stringify(job) : null;

  useEffect(() => () => { workerRef.current?.terminate(); workerRef.current = null; }, []);

  useEffect(() => {
    if (!jobKey || typeof Worker === "undefined") return;
    if (!workerRef.current) {
      try {
        workerRef.current = new Worker(new URL("./odds.worker.ts", import.meta.url), { type: "module" });
      } catch {
        return;
      }
    }
    const worker = workerRef.current;
    const id = ++idRef.current;
    worker.onmessage = (message: MessageEvent<OddsResponse>) => {
      if (message.data.id !== idRef.current || message.data.kind === "error") return;
      setDone({ key: jobKey, result: message.data.result });
    };
    worker.postMessage({ id, ...(JSON.parse(jobKey) as Job) } as OddsRequest);
  }, [jobKey]);

  return done && done.key === jobKey ? (done.result as ResultOf<J>) : null;
}
