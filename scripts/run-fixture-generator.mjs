import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const python = process.platform === "win32" ? "python" : "python3";
const script = fileURLToPath(new URL("./generate_pokerkit_fixtures.py", import.meta.url));
const result = spawnSync(python, [script], { stdio: "inherit" });

if (result.error) {
  console.error(`Could not start ${python}: ${result.error.message}. See the optional fixture setup in docs/setup.md.`);
  process.exitCode = 1;
} else if (result.signal) {
  console.error(`Fixture generator terminated by signal ${result.signal}.`);
  process.exitCode = 1;
} else {
  process.exitCode = result.status ?? 1;
}
