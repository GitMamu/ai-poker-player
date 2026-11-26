import { runLab, type LabRequest, type LabResponse } from "./lab.js";

self.onmessage = (message: MessageEvent<LabRequest>) => {
  let response: LabResponse;
  try {
    // A run that takes a while reports each step as it finishes, ahead of the final answer.
    response = { ok: true, result: runLab(message.data, (progress) => self.postMessage({ ok: true, progress } satisfies LabResponse)) };
  } catch (error) {
    response = { ok: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
  self.postMessage(response);
};
