import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import ts from "typescript";

/**
 * The engine's compiled `.js` files are committed next to their `.ts` sources, and the tests load the
 * `.js` when it exists (the web app loads a fresh build from `dist` instead). So an edit to an engine
 * `.ts` file that is not compiled again would be ignored by every test. This fails when a committed
 * `.js` no longer matches its source. To bring them back in line, run from the repository folder:
 *   out=$(mktemp -d) && npx tsc -p packages/poker-engine/tsconfig.json --outDir "$out" --composite false --incremental false && cp "$out"/{cards,events,game,index,seed,settlement}.js packages/poker-engine/src/
 */
const directory = fileURLToPath(new URL(".", import.meta.url));
const sources = readdirSync(directory).filter((name) => name.endsWith(".ts") && !name.endsWith(".d.ts") && !name.endsWith(".test.ts") && name !== "cli.ts");

describe("engine compiled files", () => {
  it("has a compiled file for every source file", () => {
    expect(sources.length).toBeGreaterThanOrEqual(6);
    for (const source of sources) {
      expect(readdirSync(directory), source).toContain(source.replace(/\.ts$/, ".js"));
    }
  });

  it.each(sources)("%s matches its committed .js", (source) => {
    const compiled = ts.transpileModule(readFileSync(new URL(source, import.meta.url), "utf8"), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022, strict: true, esModuleInterop: true }
    }).outputText;
    const committed = readFileSync(new URL(source.replace(/\.ts$/, ".js"), import.meta.url), "utf8");
    expect(committed.replace(/\r\n/g, "\n").trimEnd()).toBe(compiled.replace(/\r\n/g, "\n").trimEnd());
  });
});
