#!/usr/bin/env bun
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);

interface LaunchState {
  closed: boolean;
  error: Error | null;
  code: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
}

function valueFor(name: string): string | null;
function valueFor(name: string, fallback: string): string;
function valueFor(name: string, fallback: string | null = null): string | null {
  const idx = args.indexOf(name);
  if (idx < 0 || idx === args.length - 1) return fallback;
  return args[idx + 1];
}

const thresholdMs = Number(valueFor("--threshold-ms", "2500"));
const pollIntervalMs = Number(valueFor("--poll-interval-ms", "120"));
const readyCommand = valueFor("--ready-command");
const readyOutputPattern = valueFor("--ready-output-pattern");
const enableElectronLogging = args.includes("--electron-logging");
const isolatePlainsongData = args.includes("--isolate-plainsong-data");
const sep = args.indexOf("--");

if (sep < 0 || sep === args.length - 1) {
  console.error("Usage: bun scripts/cold-start-gate.ts [--threshold-ms 2500] [--ready-command \"<shell command>\"] [--ready-output-pattern \"text\"] [--electron-logging] [--isolate-plainsong-data] -- <launch command> [args...]");
  process.exit(1);
}

const cmd = args[sep + 1];
const cmdArgs = args.slice(sep + 2);

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function runReadyCommand(shellCommand: string, budgetMs: number): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.platform === "win32" ? "cmd" : "bash", process.platform === "win32" ? ["/C", shellCommand] : ["-lc", shellCommand], {
      detached: process.platform !== "win32",
      stdio: "ignore",
    });
    const timeout = setTimeout(() => {
      try {
        signalLaunch(child, "SIGKILL");
      } catch (error) {
        reject(error);
        return;
      }
      reject(new Error(`Readiness command timed out after ${budgetMs}ms`));
    }, budgetMs);
    child.once("error", () => {
      clearTimeout(timeout);
      resolve(false);
    });
    child.once("close", (code) => {
      clearTimeout(timeout);
      resolve(code === 0);
    });
  });
}

async function waitForReadiness(startedAt: number, launchState: LaunchState): Promise<number> {
  if (!readyCommand && !readyOutputPattern) {
    return Date.now();
  }

  while (Date.now() - startedAt < thresholdMs) {
    if (launchState.error) throw launchState.error;
    if (launchState.closed) {
      const exitReason = launchState.code !== null
        ? `code ${launchState.code}`
        : `signal ${launchState.signal || "unknown"}`;
      throw new Error(`Launch command exited before readiness check completed (${exitReason})`);
    }

    const remainingMs = startedAt + thresholdMs - Date.now();
    const commandReady = readyCommand ? await runReadyCommand(readyCommand, remainingMs) : true;
    const outputReady = readyOutputPattern
      ? `${launchState.stdout}\n${launchState.stderr}`.includes(readyOutputPattern)
      : true;
    if (commandReady && outputReady) return Date.now();
    await delay(Math.max(40, pollIntervalMs));
  }

  throw new Error(`Readiness signal did not succeed within ${thresholdMs}ms`);
}

function processGroupExists(pid: number | undefined): boolean {
  if (process.platform === "win32" || !pid) return false;
  try {
    process.kill(-pid, 0);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException | null)?.code === "ESRCH") return false;
    throw error;
  }
}

function signalLaunch(launch: ChildProcess, signal: NodeJS.Signals): void {
  if (process.platform !== "win32" && launch.pid) {
    try {
      process.kill(-launch.pid, signal);
      return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException | null)?.code !== "ESRCH") throw error;
    }
  }
  if (!launch.killed) {
    launch.kill(signal);
  }
}

async function stopLaunch(launch: ChildProcess, launchState: LaunchState): Promise<void> {
  if (launchState.closed && !processGroupExists(launch.pid)) return;
  signalLaunch(launch, "SIGTERM");
  const deadline = Date.now() + 3000;
  while (
    (!launchState.closed || processGroupExists(launch.pid)) &&
    Date.now() < deadline
  ) {
    await delay(50);
  }
  if (!launchState.closed || processGroupExists(launch.pid)) {
    signalLaunch(launch, "SIGKILL");
  }
  launch.stdout?.destroy();
  launch.stderr?.destroy();
}

async function main() {
  if (readyCommand) {
    const alreadyReady = await runReadyCommand(readyCommand, thresholdMs);
    if (alreadyReady) {
      console.error("Cold-start gate invalid: readiness command already succeeds before launch. Ensure the app is fully closed before running the gate.");
      process.exit(1);
    }
  }

  let isolationRoot: string | null = null;
  let launchArgs = cmdArgs;
  const launchEnv: NodeJS.ProcessEnv = {
    ...process.env,
    ...(enableElectronLogging ? { ELECTRON_ENABLE_LOGGING: "1" } : {}),
  };
  if (isolatePlainsongData) {
    isolationRoot = await fs.mkdtemp(
      path.join(os.tmpdir(), "plainsong-cold-start-"),
    );
    const dataDirectory = path.join(isolationRoot, "data");
    const configDirectory = path.join(isolationRoot, "config");
    const electronProfile = path.join(isolationRoot, "electron-profile");
    await Promise.all([
      fs.mkdir(dataDirectory, { recursive: true }),
      fs.mkdir(configDirectory, { recursive: true }),
      fs.mkdir(electronProfile, { recursive: true }),
    ]);
    launchEnv.PLAINSONG_DATA_DIR = dataDirectory;
    launchEnv.PLAINSONG_CONFIG_DIR = configDirectory;
    launchEnv.PLAINSONG_QA_MODE = "1";
    launchArgs = [...cmdArgs, `--user-data-dir=${electronProfile}`];
  }

  const started = Date.now();
  const launch = spawn(cmd, launchArgs, {
    detached: process.platform !== "win32",
    stdio: "pipe",
    env: launchEnv,
  });

  const launchState: LaunchState = {
    closed: false,
    error: null,
    code: null,
    signal: null,
    stdout: "",
    stderr: "",
  };

  launch.stdout.on("data", (chunk) => {
    launchState.stdout += String(chunk);
  });
  launch.stderr.on("data", (chunk) => {
    launchState.stderr += String(chunk);
  });

  launch.on("error", (err) => {
    launchState.error = new Error(`Failed to execute cold start command: ${err.message}`);
  });

  launch.on("close", (code, signal) => {
    launchState.closed = true;
    launchState.code = code;
    launchState.signal = signal;
  });

  try {
    if (!readyCommand && !readyOutputPattern) {
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error(`Launch command did not exit within ${thresholdMs}ms`));
        }, started + thresholdMs - Date.now());
        launch.once("close", (code) => {
          clearTimeout(timeout);
          if (launchState.error) {
            reject(launchState.error);
            return;
          }
          if (code !== 0) {
            reject(new Error(`Cold start command exited with code ${code}`));
            return;
          }
          resolve();
        });
      });
    }

    const readyAt = await waitForReadiness(started, launchState);
    const elapsedMs = readyAt - started;

    if (elapsedMs >= thresholdMs) {
      throw new Error(`Cold-start gate failed: ${elapsedMs}ms >= ${thresholdMs}ms`);
    }

    await stopLaunch(launch, launchState);
    if (isolationRoot) {
      await fs.rm(isolationRoot, { recursive: true, force: true });
      isolationRoot = null;
    }
    console.log(
      JSON.stringify(
        {
          ok: true,
          generatedAt: new Date().toISOString(),
          command: [cmd, ...launchArgs].join(" "),
          readinessCommand: readyCommand || null,
          readinessOutputPattern: readyOutputPattern || null,
          isolatedPlainsongData: isolatePlainsongData,
          elapsedMs,
          thresholdMs,
        },
        null,
        2
      )
    );
  } catch (error) {
    await stopLaunch(launch, launchState);
    if (isolationRoot) {
      await fs.rm(isolationRoot, { recursive: true, force: true });
      isolationRoot = null;
    }
    console.error(String((error as Error | null)?.message || error));
    if (launchState.stderr.trim()) {
      console.error(launchState.stderr.trim());
    }
    process.exit(1);
  }
}

await main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
