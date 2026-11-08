import { useCallback, useEffect, useRef, useState } from "react";
import type { LabRequest, LabResponse, LabResult } from "./lab.js";

export type LabJobState =
  | Readonly<{ status: "idle" }>
  | Readonly<{ status: "running" }>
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
    setState({ status: "running" });
    worker.onmessage = (message: MessageEvent<LabResponse>) => {
      if (workerRef.current !== worker) return;
      const response = message.data;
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
