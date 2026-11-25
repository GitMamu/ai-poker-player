import { useEffect, useRef, useState } from "react";
import type { HelperInput, HelperResult, SeatOddsInput } from "./odds.js";
import type { OddsRequest, OddsResponse } from "./odds.worker.js";

type Job =
  | Readonly<{ kind: "seats"; input: SeatOddsInput }>
  | Readonly<{ kind: "helper"; input: HelperInput }>
  | Readonly<{ kind: "batch"; input: readonly HelperInput[] }>;
type ResultOf<J> = J extends { kind: "seats" | "batch" } ? number[] : HelperResult;

type Done = Readonly<{ key: string; result?: unknown; failed?: boolean }>;

/**
 * Runs one odds job in a background worker whenever `job` changes (compared as JSON).
 * Pass null to stay idle; the worker is only created once a job is requested.
 * `result` is the latest finished result for the current job, or null while it is computing.
 * `failed` is true when this job cannot be answered by a worker: workers are missing or blocked,
 * the worker could not start, or it reported an error. Callers that must have an answer can then
 * work it out on the page instead.
 */
export function useOddsState<J extends Job>(job: J | null): Readonly<{ result: ResultOf<J> | null; failed: boolean }> {
  const workerRef = useRef<Worker | null>(null);
  const idRef = useRef(0);
  const keyRef = useRef<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const jobKey = job ? JSON.stringify(job) : null;

  useEffect(() => () => { workerRef.current?.terminate(); workerRef.current = null; }, []);

  useEffect(() => {
    keyRef.current = jobKey;
    if (!jobKey) return;
    if (typeof Worker === "undefined") {
      setDone({ key: jobKey, failed: true });
      return;
    }
    if (!workerRef.current) {
      try {
        const created = new Worker(new URL("./odds.worker.ts", import.meta.url), { type: "module" });
        created.onerror = () => {
          // The worker cannot run (for example its file could not load). Drop it; the next job tries again.
          created.terminate();
          if (workerRef.current === created) workerRef.current = null;
          if (keyRef.current) setDone({ key: keyRef.current, failed: true });
        };
        workerRef.current = created;
      } catch {
        setDone({ key: jobKey, failed: true });
        return;
      }
    }
    const worker = workerRef.current;
    const id = ++idRef.current;
    worker.onmessage = (message: MessageEvent<OddsResponse>) => {
      if (message.data.id !== idRef.current) return;
      if (message.data.kind === "error") {
        setDone({ key: jobKey, failed: true });
        return;
      }
      setDone({ key: jobKey, result: message.data.result });
    };
    worker.postMessage({ id, ...(JSON.parse(jobKey) as Job) } as OddsRequest);
  }, [jobKey]);

  if (done && done.key === jobKey) {
    return { result: done.failed ? null : (done.result as ResultOf<J>), failed: Boolean(done.failed) };
  }
  return { result: null, failed: false };
}

/** Same as useOddsState, for callers that only need the result. */
export function useOdds<J extends Job>(job: J | null): ResultOf<J> | null {
  return useOddsState(job).result;
}
