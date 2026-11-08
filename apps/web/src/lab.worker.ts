import { runLab, type LabRequest, type LabResponse } from "./lab.js";

self.onmessage = (message: MessageEvent<LabRequest>) => {
  let response: LabResponse;
  try {
    response = { ok: true, result: runLab(message.data) };
  } catch (error) {
    response = { ok: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
  self.postMessage(response);
};
