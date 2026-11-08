import { afterEach, describe, expect, it, vi } from "vitest";

const originalExitCode = process.exitCode;

afterEach(() => {
  process.exitCode = originalExitCode;
  vi.restoreAllMocks();
  vi.doUnmock("node:child_process");
  vi.resetModules();
});

describe("fixture generator launcher", () => {
  it("uses the platform Python executable and forwards the generator exit status", async () => {
    const spawnSync = vi.fn(() => ({ status: 7, signal: null }));
    vi.doMock("node:child_process", () => ({ spawnSync }));
    await import("./run-fixture-generator.mjs");
    expect(spawnSync).toHaveBeenCalledWith(
      process.platform === "win32" ? "python" : "python3",
      [expect.stringMatching(/[/\\]scripts[/\\]generate_pokerkit_fixtures\.py$/)],
      { stdio: "inherit" }
    );
    expect(process.exitCode).toBe(7);
  });

  it("reports a missing Python interpreter", async () => {
    const spawnSync = vi.fn(() => ({ error: new Error("not found") }));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.doMock("node:child_process", () => ({ spawnSync }));
    await import("./run-fixture-generator.mjs");
    expect(error).toHaveBeenCalledWith(expect.stringContaining("not found"));
    expect(process.exitCode).toBe(1);
  });
});
