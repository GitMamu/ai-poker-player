import { isBotLoaded, registerBot } from "./bots.js";
import { requestBotIds, runLab, type LabRequest, type LabResponse } from "./lab.js";
import { loadNetworkBot, NETWORK_ID } from "./networkBot.js";

function handle(request: LabRequest): void {
  let response: LabResponse;
  try {
    // A run that takes a while reports each step as it finishes, ahead of the final answer.
    response = { ok: true, result: runLab(request, (progress) => self.postMessage({ ok: true, progress } satisfies LabResponse)) };
  } catch (error) {
    response = { ok: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
  self.postMessage(response);
}

self.onmessage = (message: MessageEvent<LabRequest>) => {
  // The neural net's weights are a separate file: a run that needs them loads them first. Each run has a fresh
  // worker, so each such run reads the file again; the browser downloads it once and then serves it from its cache.
  if (requestBotIds(message.data).includes(NETWORK_ID) && !isBotLoaded(NETWORK_ID)) {
    loadNetworkBot().then((bot) => {
      registerBot(bot);
      handle(message.data);
    }, (error: unknown) => {
      self.postMessage({ ok: false, error: `Could not load the neural net: ${error instanceof Error ? error.message : "Unknown error"}` } satisfies LabResponse);
    });
    return;
  }
  handle(message.data);
};
