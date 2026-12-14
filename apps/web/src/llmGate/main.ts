import { LLM_GATE_OPPONENTS, LLM_GATE_SEED, type GateCheck, type GateOpponentReport } from "../llm/gate";
import { SPEED_TEST_MODELS } from "../speedTest/models";
import "../speedTest/speedTest.css";
import type { GateMessage, GateRequest } from "./llmGate.worker";

// The language-model gate page (roadmap 5, step 5). A developer tool, in English only, reached at /llm-gate.html.
const models = SPEED_TEST_MODELS.filter((model) => model.runtime === "onnxruntime");
const root = document.getElementById("speed-test")!; // shares the speed test's styles
root.innerHTML = `
  <h1>Language-model gate</h1>
  <p>The model plays heads-up in the game's engine on recorded deals, every deal from both seats, against each
  opponent. Its teacher, the neural net league-v2, plays the same deals, so the two can be compared hand for hand.
  It passes with at least 99% legal answers and no opponent against whom it does clearly worse than its teacher.</p>
  <label>Model <select id="model">${models.map((model) => `<option value="${model.id}">${model.label}</option>`).join("")}</select></label>
  <label>Deals per opponent <input id="deals" type="number" min="2" value="50" /></label>
  <button id="start" type="button">Start</button>
  <progress id="bar" max="1" value="0" hidden></progress>
  <p id="status" role="status"></p>
  <div id="result"></div>
  <button id="copy" type="button" hidden>Copy results (JSON)</button>
`;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const range = ([mean, low, high]: readonly number[]) => `${mean!.toFixed(3)} (${low!.toFixed(3)} to ${high!.toFixed(3)})`;
const percent = (part: number, whole: number) => `${whole ? ((100 * part) / whole).toFixed(1) : "0"}%`;

let record: Record<string, unknown> = {};

function render(reports: readonly GateOpponentReport[], checks?: readonly GateCheck[], passed?: boolean) {
  const rows = reports.map((report) => `<tr><td>${report.opponent}</td><td>${report.hands}</td><td>${report.decisions}</td>
    <td>${percent(report.decisions - report.illegal, report.decisions)}</td><td>${percent(report.sameAsTeacher, report.decisions)}</td>
    <td>${range(report.model)}</td><td>${range(report.teacher)}</td><td>${range(report.gain)}</td></tr>`).join("");
  $("result").innerHTML = `
    ${passed === undefined ? "" : `<p><strong>${passed ? "Passes" : "Does not pass"}.</strong></p>`}
    <table><thead><tr><th>Opponent</th><th>Hands</th><th>Decisions</th><th>Legal</th><th>Same move as teacher</th>
    <th>Model, chips per hand</th><th>Teacher, chips per hand</th><th>Model minus teacher</th></tr></thead><tbody>${rows}</tbody></table>
    ${checks ? `<ul>${checks.map((check) => `<li>${check.passed ? "✓" : "✗"} ${check.rule}</li>`).join("")}</ul>` : ""}`;
}

$("start").addEventListener("click", () => {
  const modelId = $<HTMLSelectElement>("model").value;
  const deals = Math.max(2, Math.floor(Number($<HTMLInputElement>("deals").value) || 50));
  const request: GateRequest = { type: "run", modelId, deals, seed: LLM_GATE_SEED, opponents: [...LLM_GATE_OPPONENTS] };
  const reports: GateOpponentReport[] = [];
  record = { date: new Date().toISOString(), model: modelId, deals, seed: LLM_GATE_SEED, opponents: request.opponents, reports };
  $<HTMLButtonElement>("start").disabled = true;
  const bar = $<HTMLProgressElement>("bar");
  bar.hidden = false;
  $("status").textContent = "Loading the model…";
  const worker = new Worker(new URL("./llmGate.worker.ts", import.meta.url), { type: "module" });
  const finish = () => { worker.terminate(); $<HTMLButtonElement>("start").disabled = false; bar.hidden = true; $("copy").hidden = false; };
  worker.onmessage = (event: MessageEvent<GateMessage>) => {
    const message = event.data;
    if (message.type === "progress") {
      const known = Number.isFinite(message.total) && message.total > 0;
      if (known) { bar.max = message.total; bar.value = message.loaded; } else bar.removeAttribute("value");
      $("status").textContent = `Downloading: ${(message.loaded / 1e9).toFixed(2)} GB`;
    } else if (message.type === "loaded") {
      record.loadMs = message.loadMs;
      $("status").textContent = "Playing…";
    } else if (message.type === "hand") {
      bar.max = message.total;
      bar.value = message.done;
      $("status").textContent = `Against ${message.opponent}: hand ${message.done} of ${message.total}, ${(message.msPerDecision / 1000).toFixed(2)} s a decision`;
    } else if (message.type === "opponent") {
      reports.push(message.report);
      render(reports);
    } else if (message.type === "done") {
      Object.assign(record, { checks: message.checks, passed: message.passed, minutes: message.minutes });
      render(reports, message.checks, message.passed);
      $("status").textContent = `Done in ${message.minutes.toFixed(1)} minutes.`;
      finish();
    } else {
      record.error = message.message;
      $("status").textContent = `Stopped: ${message.message}`;
      finish();
    }
  };
  // A worker that cannot start (a missing file after a new deploy) never posts a message, so stop on its errors too.
  const failed = (text: string) => { record.error = text; $("status").textContent = `Stopped: ${text}`; finish(); };
  worker.onerror = (event) => { event.preventDefault(); failed(event.message || "the gate worker did not start"); };
  worker.onmessageerror = () => failed("a message from the gate worker could not be read");
  worker.postMessage(request);
});

$("copy").addEventListener("click", () => void navigator.clipboard.writeText(JSON.stringify(record, null, 2)));
(window as unknown as { gateRecord: () => unknown }).gateRecord = () => record;
