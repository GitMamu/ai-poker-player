import { useCallback, useEffect, useRef, useState } from "react";
import type { LabProgress, LabRequest, LabResponse, LabResult } from "./lab.js";

export type LabJobState =
  | Readonly<{ status: "idle" }>
  /** `progress` holds what a long run has reported so far, oldest first; most runs report nothing. */
  | Readonly<{ status: "running"; progress: readonly LabProgress[] }>
  | Readonly<{ status: "done"; result: LabResult }>
  | Readonly<{ status: "error"; message: string }>;

/** Runs one lab request at a time in a Web Worker; a new run or cancel terminates the previous one. */
export function useLabJob() {
  const workerRef = useRef<Worker | null>(null);
  const [state, setState] = useState<LabJobState>({ status: "idle" });

  const stop = useCallback(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
  }, []);

  const cancel = useCallback(() => {
    stop();
    setState({ status: "idle" });
  }, [stop]);

  const run = useCallback((request: LabRequest) => {
    stop();
    let worker: Worker;
    try {
      worker = new Worker(new URL("./lab.worker.ts", import.meta.url), { type: "module" });
    } catch (error) {
      setState({ status: "error", message: `Run failed to start: ${error instanceof Error ? error.message : "Unknown error"}` });
      return;
    }
    workerRef.current = worker;
    setState({ status: "running", progress: [] });
    worker.onmessage = (message: MessageEvent<LabResponse>) => {
      if (workerRef.current !== worker) return;
      const response = message.data;
      if (response.ok && "progress" in response) {
        // The run is still going: keep what it reported, and keep the worker.
        setState((current) => (current.status === "running" ? { status: "running", progress: [...current.progress, response.progress] } : current));
        return;
      }
      setState(response.ok ? { status: "done", result: response.result } : { status: "error", message: response.error });
      stop();
    };
    worker.onerror = (error) => {
      if (workerRef.current !== worker) return;
      setState({ status: "error", message: `Run failed: ${error.message || "Worker error"}` });
      stop();
    };
    worker.onmessageerror = () => {
      if (workerRef.current !== worker) return;
      setState({ status: "error", message: "Run failed: could not read the worker response" });
      stop();
    };
    try {
      worker.postMessage(request);
    } catch (error) {
      setState({ status: "error", message: `Run failed to start: ${error instanceof Error ? error.message : "Unknown error"}` });
      stop();
    }
  }, [stop]);

  useEffect(() => stop, [stop]);

  return { state, run, cancel };
}
