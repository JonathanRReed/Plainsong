import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(import.meta.dirname, "../..");
const gatePath = path.join(repoRoot, "scripts", "cold-start-gate.ts");

describe("cold-start-gate.ts", () => {
  it.skipIf(process.platform === "win32")("bounds a blocked readiness command before launch", () => {
    const result = spawnSync(
      "bun",
      [gatePath, "--threshold-ms", "250", "--ready-command", "exec sleep 2", "--", process.execPath, "--version"],
      { cwd: repoRoot, encoding: "utf8", timeout: 1500 },
    );

    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Readiness command timed out");
  });

  it("enforces the deadline while waiting for a launch to exit without a readiness signal", () => {
    const result = spawnSync(
      "bun",
      [gatePath, "--threshold-ms", "250", "--", process.execPath, "-e", "setTimeout(() => {}, 2000)"],
      { cwd: repoRoot, encoding: "utf8", timeout: 1500 },
    );

    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Launch command did not exit within 250ms");
  });

  it.skipIf(process.platform === "win32")("cleans up the launch and its isolated profile when a readiness command completes late", () => {
    const tempDir = mkdtempSync(path.join(os.tmpdir(), "plainsong-cold-start-test-"));
    try {
      const result = spawnSync(
        "bun",
        [
          gatePath,
          "--threshold-ms", "500",
          "--ready-command", 'test -n "$(find "$TMPDIR" -name running -print -quit)" && sleep 1',
          "--isolate-plainsong-data",
          "--",
          process.execPath,
          "-e",
          "require('node:fs').writeFileSync(process.env.PLAINSONG_DATA_DIR + '/running', ''); setTimeout(() => {}, 4000);",
          "--",
        ],
        { cwd: repoRoot, encoding: "utf8", timeout: 4500, env: { ...process.env, TMPDIR: tempDir } },
      );

      expect(result.error).toBeUndefined();
      expect(result.status).toBe(1);
      expect(result.stderr).toMatch(/Cold-start gate failed|Readiness signal did not succeed|Readiness command timed out/);
      expect(readdirSync(tempDir)).toEqual([]);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("removes the isolated profile if the executable cannot start", () => {
    const tempDir = mkdtempSync(path.join(os.tmpdir(), "plainsong-cold-start-test-"));
    try {
      const result = spawnSync(
        "bun",
        [gatePath, "--isolate-plainsong-data", "--", path.join(tempDir, "missing-executable")],
        {
          cwd: repoRoot, encoding: "utf8", timeout: 2500,
          env: { ...process.env, TMPDIR: tempDir, TEMP: tempDir, TMP: tempDir },
        },
      );

      expect(result.error).toBeUndefined();
      expect(result.status).toBe(1);
      expect(result.stderr).toMatch(/Failed to execute cold start command/);
      expect(readdirSync(tempDir)).toEqual([]);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("stops descendant processes that inherit the launch pipes", () => {
    const childScript = [
      "const { spawn } = require('node:child_process');",
      "spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'],",
      "  { stdio: ['ignore', 'inherit', 'inherit'] });",
      "setTimeout(() => console.error('DESCENDANT_READY'), 80);",
      "setInterval(() => {}, 1000);",
    ].join(" ");

    const result = spawnSync(
      "bun",
      [
        gatePath,
        "--threshold-ms",
        "2000",
        "--poll-interval-ms",
        "40",
        "--ready-output-pattern",
        "DESCENDANT_READY",
        "--",
        process.execPath,
        "-e",
        childScript,
      ],
      {
        cwd: repoRoot,
        encoding: "utf8",
        timeout: 5000,
      },
    );

    expect(result.error).toBeUndefined();
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      ok: true,
      readinessOutputPattern: "DESCENDANT_READY",
    });
  });

  it("isolates Electron, sidecar data, and sidecar config for Plainsong QA", () => {
    const childScript = [
      "const path = require('node:path');",
      "const data = process.env.PLAINSONG_DATA_DIR;",
      "const config = process.env.PLAINSONG_CONFIG_DIR;",
      "const profile = process.argv.find((arg) => arg.startsWith('--user-data-dir='));",
      "if (path.isAbsolute(data || '') && path.isAbsolute(config || '') && profile) {",
      "  console.error('PLAINSONG_ISOLATED_READY');",
      "}",
      "setInterval(() => {}, 1000);",
    ].join(" ");

    const result = spawnSync(
      "bun",
      [
        gatePath,
        "--threshold-ms",
        "2000",
        "--poll-interval-ms",
        "40",
        "--ready-output-pattern",
        "PLAINSONG_ISOLATED_READY",
        "--isolate-plainsong-data",
        "--",
        process.execPath,
        "-e",
        childScript,
        "--",
      ],
      {
        cwd: repoRoot,
        encoding: "utf8",
        timeout: 5000,
      },
    );

    expect(result.error).toBeUndefined();
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      ok: true,
      readinessOutputPattern: "PLAINSONG_ISOLATED_READY",
      isolatedPlainsongData: true,
    });
  });
});
