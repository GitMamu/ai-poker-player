import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

// Copies the weights of the network the app plays (roadmap 3.5) into the web app, without the training history
// and parity samples the browser does not need. Usage: npm run network:web [-- ml/models/<model>.json]
// apps/web/src/networkBot.test.ts checks that the copy matches its source exactly.
export const WEB_NETWORK_PATH = "apps/web/src/models/network.json";
const source = process.argv[2] ?? "ml/models/selfplay-v1.json";
const model = JSON.parse(readFileSync(source, "utf8"));
const name = source.split("/").pop()!.replace(/\.json$/, "");
mkdirSync("apps/web/src/models", { recursive: true });
writeFileSync(WEB_NETWORK_PATH, JSON.stringify({
  format: model.format, observationVersion: model.observationVersion, source: name, layers: model.layers
}) + "\n");
console.log(`Wrote ${name} to ${WEB_NETWORK_PATH}`);
