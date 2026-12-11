#!/usr/bin/env bun
/**
 * Physical performance & size benchmark for packaged Plainsong.app.
 *
 * Measures bundle and helper sizes, sidecar cold start (plus per-stage timings),
 * packaged app cold start ("App rendered"), and idle phys_footprint + CPU%
 * across the entire process tree in an isolated throwaway QA profile.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";

const repoRoot = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const appFlagIndex = args.indexOf("--app");
const appPath = path.resolve(
  repoRoot,
  appFlagIndex >= 0 && args[appFlagIndex + 1]
    ? args[appFlagIndex + 1]
    : "release/mac-arm64/Plainsong.app",
);
const label = args.find((arg, index) => !arg.startsWith("--") && (appFlagIndex < 0 || index !== appFlagIndex + 1)) ?? "snapshot";

function dirBytes(p: string): number {
  if (!fs.existsSync(p)) return 0;
  const st = fs.lstatSync(p);
  if (st.isSymbolicLink()) return 0;
  if (!st.isDirectory()) return st.size;
  let total = 0;
  for (const entry of fs.readdirSync(p, { withFileTypes: true })) {
    const full = path.join(p, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) total += dirBytes(full);
    else if (entry.isFile()) total += fs.statSync(full).size;
  }
  return total;
}

function fileBytes(p: string): number {
  return fs.existsSync(p) ? fs.statSync(p).size : 0;
}

function mb(bytes: number): number {
  return Number((bytes / (1024 * 1024)).toFixed(2));
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 0;
}

async function measureSidecarStart(runs = 5) {
  const sidecarPath = path.join(appPath, "Contents/Resources/sidecar/plainsong-sidecar");
  const times: number[] = [];
  const stageSums: Record<string, number[]> = {};
  for (let i = 0; i < runs; i++) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "ps-bench-sidecar-"));
    const dataDir = path.join(root, "data");
    const configDir = path.join(root, "config");
    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(configDir, { recursive: true });
    const started = performance.now();
    let readyMs = -1;
    let stderr = "";
    await new Promise<void>((resolve) => {
      const child = spawn(sidecarPath, [], {
        stdio: ["pipe", "pipe", "pipe"],
        env: {
          ...process.env,
          PLAINSONG_DATA_DIR: dataDir,
          PLAINSONG_CONFIG_DIR: configDir,
          PLAINSONG_QA_MODE: "1",
          PLAINSONG_QA_EPHEMERAL_SECRETS: "1",
          RUST_LOG: "info",
        },
      });
      const finish = () => {
        try { child.kill("SIGTERM"); } catch {}
        setTimeout(() => {
          try { child.kill("SIGKILL"); } catch {}
          resolve();
        }, 150);
      };
      const timer = setTimeout(finish, 10_000);
      child.stderr.on("data", (chunk) => {
        stderr += String(chunk);
        if (readyMs < 0 && stderr.includes("[sidecar] ready")) {
          readyMs = performance.now() - started;
          clearTimeout(timer);
          finish();
        }
      });
      child.on("close", () => {
        clearTimeout(timer);
        resolve();
      });
    });
    fs.rmSync(root, { recursive: true, force: true });
    if (readyMs > 0) times.push(Number(readyMs.toFixed(1)));
    const cleanStderr = stderr.replace(/\x1b\[[0-9;]*m/g, "");
    for (const m of cleanStderr.matchAll(/stage="([^"]+)"\s+elapsed_us=(\d+)/g)) {
      (stageSums[m[1]] ??= []).push(Number(m[2]) / 1000);
    }
  }
  const stagesMs: Record<string, number> = {};
  for (const [k, vals] of Object.entries(stageSums)) {
    stagesMs[k] = Number(median(vals).toFixed(2));
  }
  return { runs: times, medianMs: Number(median(times).toFixed(1)), stagesMs };
}

async function measureColdStart(runs = 5) {
  const exe = path.join(appPath, "Contents/MacOS/Plainsong");
  const times: number[] = [];
  for (let i = 0; i < runs; i++) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "ps-bench-cold-"));
    const dataDir = path.join(root, "data");
    const configDir = path.join(root, "config");
    const profileDir = path.join(root, "profile");
    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(configDir, { recursive: true });
    fs.mkdirSync(profileDir, { recursive: true });
    const started = performance.now();
    let readyMs = -1;
    await new Promise<void>((resolve) => {
      const child = spawn(exe, [`--user-data-dir=${profileDir}`], {
        detached: true,
        stdio: ["ignore", "pipe", "pipe"],
        env: {
          ...process.env,
          PLAINSONG_DATA_DIR: dataDir,
          PLAINSONG_CONFIG_DIR: configDir,
          PLAINSONG_QA_MODE: "1",
          PLAINSONG_QA_EPHEMERAL_SECRETS: "1",
          ELECTRON_ENABLE_LOGGING: "1",
        },
      });
      const stop = () => {
        if (child.pid) {
          try { process.kill(-child.pid, "SIGTERM"); } catch {}
        }
        setTimeout(() => {
          if (child.pid) {
            try { process.kill(-child.pid, "SIGKILL"); } catch {}
          }
          resolve();
        }, 400);
      };
      const timer = setTimeout(stop, 15_000);
      const onData = (chunk: Buffer) => {
        if (readyMs < 0 && String(chunk).includes("App rendered")) {
          readyMs = performance.now() - started;
          clearTimeout(timer);
          stop();
        }
      };
      child.stdout.on("data", onData);
      child.stderr.on("data", onData);
      child.on("close", () => { clearTimeout(timer); resolve(); });
    });
    fs.rmSync(root, { recursive: true, force: true });
    if (readyMs > 0) times.push(Number(readyMs.toFixed(1)));
  }
  return { runs: times, medianMs: Number(median(times).toFixed(1)) };
}

function getTreePids(rootPid: number): { pid: number; cpu: number; cmd: string }[] {
  const ps = spawnSync("/bin/ps", ["-axo", "pid=,ppid=,pcpu=,command="], { encoding: "utf8" });
  const rows = ps.stdout
    .split("\n")
    .map((l) => {
      const m = l.trim().match(/^(\d+)\s+(\d+)\s+([0-9.]+)\s+(.+)$/);
      return m ? { pid: Number(m[1]), ppid: Number(m[2]), cpu: Number(m[3]), cmd: m[4] } : null;
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));
  const byPpid = new Map<number, typeof rows>();
  for (const r of rows) {
    const list = byPpid.get(r.ppid) ?? [];
    list.push(r);
    byPpid.set(r.ppid, list);
  }
  const out: { pid: number; cpu: number; cmd: string }[] = [];
  const seen = new Set<number>();
  const q = [rootPid];
  while (q.length) {
    const pid = q.shift()!;
    if (seen.has(pid)) continue;
    seen.add(pid);
    const row = rows.find((r) => r.pid === pid);
    if (row) out.push({ pid: row.pid, cpu: row.cpu, cmd: row.cmd });
    for (const c of byPpid.get(pid) ?? []) q.push(c.pid);
  }
  return out;
}

function classifyProc(cmd: string): string {
  if (cmd.includes("plainsong-sidecar")) return "sidecar";
  if (cmd.includes("shortcut-helper")) return "shortcut-helper";
  if (cmd.includes("--type=gpu-process")) return "gpu-helper";
  if (cmd.includes("--type=renderer")) return "renderer";
  if (cmd.includes("network.mojom.NetworkService")) return "network-service";
  if (cmd.includes("audio.mojom.AudioService")) return "audio-service";
  if (cmd.includes("--type=utility")) return "utility";
  if (cmd.includes("/Contents/MacOS/Plainsong")) return "main";
  return "other";
}

async function measureIdleFootprint() {
  const exe = path.join(appPath, "Contents/MacOS/Plainsong");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ps-bench-idle-"));
  const dataDir = path.join(root, "data");
  const configDir = path.join(root, "config");
  const profileDir = path.join(root, "profile");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(configDir, { recursive: true });
  fs.mkdirSync(profileDir, { recursive: true });

  const child = spawn(exe, [`--user-data-dir=${profileDir}`], {
    detached: true,
    stdio: ["ignore", "ignore", "ignore"],
    env: {
      ...process.env,
      PLAINSONG_DATA_DIR: dataDir,
      PLAINSONG_CONFIG_DIR: configDir,
      PLAINSONG_QA_MODE: "1",
      PLAINSONG_QA_EPHEMERAL_SECRETS: "1",
    },
  });

  try {
    await new Promise((r) => setTimeout(r, 12_000));
    const procs = getTreePids(child.pid!);
    const fpArgs = ["-f", "bytes", ...procs.flatMap((p) => ["-p", String(p.pid)])];
    const fp = spawnSync("/usr/bin/footprint", fpArgs, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
    const bytesByPid = new Map<number, number>();
    let currentPid: number | null = null;
    for (const line of fp.stdout.split("\n")) {
      const header = line.match(/^[^\s].*?\[(\d+)\]:/);
      if (header) currentPid = Number(header[1]);
      const foot = line.match(/phys_footprint:\s*(\d+)\s*B/);
      if (foot && currentPid !== null && !bytesByPid.has(currentPid)) {
        bytesByPid.set(currentPid, Number(foot[1]));
      }
    }

    const cpuSamples: number[] = [];
    for (let i = 0; i < 5; i++) {
      const sampleProcs = getTreePids(child.pid!);
      cpuSamples.push(Number(sampleProcs.reduce((a, b) => a + b.cpu, 0).toFixed(2)));
      if (i < 4) await new Promise((r) => setTimeout(r, 1000));
    }

    const breakdown: Record<string, { count: number; mb: number }> = {};
    let totalBytes = 0;
    for (const p of procs) {
      const kind = classifyProc(p.cmd);
      const b = bytesByPid.get(p.pid) ?? 0;
      totalBytes += b;
      const entry = (breakdown[kind] ??= { count: 0, mb: 0 });
      entry.count += 1;
      entry.mb = Number((entry.mb + b / (1024 * 1024)).toFixed(2));
    }

    return {
      processCount: procs.length,
      totalFootprintMb: mb(totalBytes),
      breakdown,
      idleCpuPctSamples: cpuSamples,
      idleCpuAvgPct: Number((cpuSamples.reduce((a, b) => a + b, 0) / cpuSamples.length).toFixed(2)),
    };
  } finally {
    if (child.pid) {
      try { process.kill(-child.pid, "SIGTERM"); } catch {}
      await new Promise((r) => setTimeout(r, 500));
      try { process.kill(-child.pid, "SIGKILL"); } catch {}
    }
    fs.rmSync(root, { recursive: true, force: true });
  }
}

if (!fs.existsSync(appPath)) {
  console.error(`Packaged app not found at ${appPath}`);
  process.exit(1);
}

const resDir = path.join(appPath, "Contents/Resources");
const sizes = {
  totalAppMb: mb(dirBytes(appPath)),
  totalAppBytes: dirBytes(appPath),
  frameworksMb: mb(dirBytes(path.join(appPath, "Contents/Frameworks"))),
  resourcesMb: mb(dirBytes(resDir)),
  appAsarMb: mb(fileBytes(path.join(resDir, "app.asar"))),
  sidecarMb: mb(fileBytes(path.join(resDir, "sidecar/plainsong-sidecar"))),
  cliMb: mb(fileBytes(path.join(resDir, "sidecar/plainsong-cli"))),
  speechHelperMb: mb(fileBytes(path.join(resDir, "sidecar/nautilus-macos-speech-helper-aarch64-apple-darwin"))),
  textHelperMb: mb(fileBytes(path.join(resDir, "text-helper/plainsong-text-helper"))),
  asrHelperMb: mb(fileBytes(path.join(resDir, "asr-helper/plainsong-native-asr-helper"))),
  shortcutHelperMb: mb(fileBytes(path.join(resDir, "shortcut-helper/plainsong-native-shortcut-helper"))),
  calendarHelperMb: mb(fileBytes(path.join(resDir, "calendar-helper/plainsong-native-calendar-helper"))),
  languageModelHelperMb: mb(fileBytes(path.join(resDir, "language-model-helper/plainsong-native-language-model-helper"))),
  iconIcnsMb: mb(fileBytes(path.join(resDir, "icon.icns"))),
  thirdPartyNoticesMb: mb(fileBytes(path.join(resDir, "THIRD-PARTY-NOTICES.txt"))),
  chromiumLicensesMb: mb(fileBytes(path.join(resDir, "LICENSES.chromium.html"))),
  distRendererMb: mb(dirBytes(path.join(repoRoot, "dist"))),
  distElectronMb: mb(dirBytes(path.join(repoRoot, "dist-electron"))),
};

const sidecarStart = await measureSidecarStart(5);
const coldStart = await measureColdStart(5);
const idle = await measureIdleFootprint();

console.log(
  JSON.stringify(
    {
      label,
      measuredAt: new Date().toISOString(),
      loadAvg1m: Number(os.loadavg()[0].toFixed(2)),
      sizes,
      sidecarStart,
      coldStart,
      idle,
    },
    null,
    2,
  ),
);
