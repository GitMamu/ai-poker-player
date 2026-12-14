import { SPEED_TEST_MODELS, findModel } from "./models";
import { describeSeat, speedTestPosition } from "./prompt";
import { summarise, TARGET_MS, type MoveTiming, type Summary } from "./stats";
import type { SpeedTestMessage, SpeedTestRequest } from "./speedTest.worker";
import "./speedTest.css";

// The speed test page (roadmap 5.2): pick a model, load it in this browser, and time one poker move.
// A developer tool, in English only, reached at /speed-test.html and not linked from the game.
const RUNS = 3;
const MAX_NEW_TOKENS = 48;

type Report = {
  date: string;
  model: string;
  repo: string;
  dtype: string;
  device: Record<string, unknown>;
  loadMs?: number;
  downloaded?: boolean;
  warmup?: MoveTiming;
  moves: MoveTiming[];
  summary?: Summary;
  error?: string;
};

const root = document.getElementById("speed-test")!;
root.innerHTML = `
  <h1>Language model speed test</h1>
  <p>Loads a small language model in this browser and times one poker move. The target is a move in under
  ${TARGET_MS / 1000} seconds (roadmap 5.2 and 5.3). The model is not trained on poker yet, so only the speed counts,
  not how good the move is.</p>
  <p id="gpu" class="note">Checking WebGPU…</p>
  <label>Model <select id="model">${SPEED_TEST_MODELS.map((model) =>
    `<option value="${model.id}">${model.label}: ${model.sizeGb.toFixed(2)} GB, ${model.role}</option>`).join("")}
  </select></label>
  <p class="note">The first run downloads the model file from Hugging Face; later runs load it from the browser's cache.</p>
  <button id="start" type="button" disabled>Start</button>
  <progress id="bar" max="1" value="0" hidden></progress>
  <p id="status" role="status"></p>
  <div id="result"></div>
  <details><summary>The question the model gets</summary><pre id="question"></pre></details>
`;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
$("question").textContent = describeSeat(speedTestPosition());

async function deviceInfo(): Promise<Record<string, unknown>> {
  type Adapter = { info?: Record<string, string>; features: { has(name: string): boolean } };
  const nav = navigator as Navigator & { gpu?: { requestAdapter(): Promise<Adapter | null> }; deviceMemory?: number };
  const adapter = nav.gpu ? await nav.gpu.requestAdapter().catch(() => null) : null;
  return {
    userAgent: navigator.userAgent,
    cpuThreads: navigator.hardwareConcurrency,
    memoryGb: nav.deviceMemory,
    webgpu: Boolean(adapter),
    // Every model is loaded as q4f16, which needs 16-bit float shaders.
    shaderF16: adapter ? adapter.features.has("shader-f16") : false,
    gpu: adapter?.info ? { vendor: adapter.info.vendor, architecture: adapter.info.architecture, description: adapter.info.description } : null
  };
}

let device: Record<string, unknown> = {};
void deviceInfo().then((info) => {
  device = info;
  const gpu = info.gpu as Record<string, string> | null;
  const name = gpu?.vendor ? ` (${gpu.vendor} ${gpu.architecture ?? ""})` : "";
  $("gpu").textContent = !info.webgpu
    ? "WebGPU is not available in this browser, so the test cannot run. Try a recent Chrome or Edge."
    : !info.shaderF16
      ? `WebGPU works here${name}, but this GPU has no 16-bit float shaders (shader-f16), which the 4-bit models need, so the test cannot run.`
      : `WebGPU works here${name}.`;
  ($("start") as HTMLButtonElement).disabled = !(info.webgpu && info.shaderF16);
});

const ms = (value: number) => `${(value / 1000).toFixed(2)} s`;

function render(report: Report) {
  const rows = [report.warmup, ...report.moves].filter(Boolean).map((move, index) => `
    <tr><td>${index === 0 ? "Warm-up" : `Move ${index}`}</td><td>${ms(move!.totalMs)}</td><td>${move!.firstTokenMs === null ? "none" : ms(move!.firstTokenMs)}</td>
    <td>${move!.tokens}</td><td>${move!.legal ? "yes" : "no"}</td><td class="answer">${escape(move!.answer)}</td></tr>`).join("");
  const summary = report.summary ? `
    <p class="verdict ${report.summary.passes ? "pass" : "fail"}">${report.summary.passes ? "Passes" : "Too slow"}:
    median move ${ms(report.summary.medianMs)} against a target of ${ms(TARGET_MS)}
    (${report.summary.tokensPerSecond.toFixed(1)} tokens per second after the first word, ${report.summary.legalAnswers} of ${report.summary.runs} answers were a legal move).</p>` : "";
  const load = report.loadMs !== undefined
    ? `<p>Loaded in ${ms(report.loadMs)} (${report.downloaded ? "downloaded now" : "from the browser's cache"}).</p>` : "";
  const error = report.error ? `<p class="verdict fail">${escape(report.error)}</p>` : "";
  $("result").innerHTML = `${load}${error}${summary}
    ${rows ? `<table><thead><tr><th></th><th>Whole move</th><th>First word</th><th>Tokens</th><th>Legal</th><th>Answer</th></tr></thead><tbody>${rows}</tbody></table>` : ""}
    ${report.summary || report.error ? `<button id="copy" type="button">Copy results (JSON)</button>` : ""}`;
  document.getElementById("copy")?.addEventListener("click", () => {
    void navigator.clipboard.writeText(JSON.stringify(report, null, 2)).then(() => { $("status").textContent = "Results copied."; });
  });
}

function escape(text: string) {
  return text.replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]!);
}

$("start").addEventListener("click", () => {
  const model = findModel(($("model") as HTMLSelectElement).value)!;
  const start = $("start") as HTMLButtonElement;
  const bar = $("bar") as HTMLProgressElement;
  const report: Report = { date: new Date().toISOString(), model: model.label, repo: model.repo, dtype: model.dtype, device, moves: [] };
  start.disabled = true;
  bar.hidden = false;
  bar.removeAttribute("value");
  $("status").textContent = `Loading ${model.label}…`;
  render(report);
  const worker = new Worker(new URL("./speedTest.worker.ts", import.meta.url), { type: "module" });
  const finish = () => { worker.terminate(); start.disabled = false; bar.hidden = true; };
  worker.onmessage = (event: MessageEvent<SpeedTestMessage>) => {
    const message = event.data;
    if (message.type === "progress") {
      // A NaN total means a file arrived without its size: show the bytes so far, with a moving bar.
      const known = Number.isFinite(message.total) && message.total > 0;
      if (known) {
        bar.max = message.total;
        bar.value = message.loaded;
      } else bar.removeAttribute("value");
      $("status").textContent = known
        ? `Downloading: ${(message.loaded / 1e9).toFixed(2)} of ${(message.total / 1e9).toFixed(2)} GB`
        : `Downloading: ${(message.loaded / 1e9).toFixed(2)} GB`;
    } else if (message.type === "loaded") {
      report.loadMs = message.loadMs;
      report.downloaded = message.downloaded;
      bar.removeAttribute("value");
      $("status").textContent = "Answering (the first answer is a warm-up)…";
    } else if (message.type === "move") {
      if (message.warmup) report.warmup = message.timing;
      else report.moves.push(message.timing);
      $("status").textContent = message.index < RUNS ? `Answering: move ${message.index + 1} of ${RUNS}…` : "";
    } else if (message.type === "done") {
      report.summary = summarise(report.moves);
      $("status").textContent = "Done.";
      finish();
    } else if (message.type === "error") {
      report.error = message.stage === "load" ? `The model did not load: ${message.message}` : `The model failed while answering: ${message.message}`;
      $("status").textContent = "";
      finish();
    }
    render(report);
  };
  worker.onerror = (event) => {
    report.error = `The test stopped: ${event.message}`;
    finish();
    render(report);
  };
  const request: SpeedTestRequest = { type: "run", modelId: model.id, runs: RUNS, maxNewTokens: MAX_NEW_TOKENS };
  worker.postMessage(request);
});
