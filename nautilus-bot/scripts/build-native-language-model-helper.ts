#!/usr/bin/env bun
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import process from "node:process";

const repoRoot = resolve(import.meta.dirname, "..");
const sourcePath = resolve(
  repoRoot,
  "scripts/native-macos-language-model-helper.swift",
);
const outputPath = resolve(
  repoRoot,
  "dist-native/plainsong-native-language-model-helper",
);
const entitlementsPath = resolve(
  repoRoot,
  "build-resources/entitlements.mac.language-model-helper.plist",
);

// The app's documented macOS 13 support floor, not the active Command Line
// Tools SDK's default, and arm64 to match the arm64-only beta target and the
// packaged-helper gate. FoundationModels itself needs macOS 26; the helper is
// compiled against whatever SDK is installed but *runs* on 13, answering
// `available: false` everywhere below 26. That is deliberate: one binary that
// reports honestly beats a build that refuses to link on the support floor.
const deploymentTarget = "arm64-apple-macosx13.0";

if (process.platform !== "darwin") {
  console.log(
    "Skipping native macOS language model helper build on non-macOS host.",
  );
  process.exit(0);
}

for (const required of [sourcePath, entitlementsPath]) {
  if (!existsSync(required)) {
    console.error(`Language model helper build input is missing: ${required}`);
    process.exit(1);
  }
}

mkdirSync(dirname(outputPath), { recursive: true });
// A stale binary that survives a failed compile is worse than no binary: the
// packaging gate would sign and ship the previous protocol.
rmSync(outputPath, { force: true });

// No `-framework FoundationModels` on the command line. The source imports it
// behind `#if canImport(FoundationModels)`, and Swift autolinks what it
// actually imported, so an SDK without the framework still produces a working
// binary instead of a link error.
// Probe the SDK interface, since callers can use an older SDK with a newer compiler.
const sdk = spawnSync("xcrun", ["--show-sdk-path"], { encoding: "utf8" });
const interfaceRoot = resolve(sdk.stdout?.trim() || "/", "System/Library/Frameworks/FoundationModels.framework/Modules/FoundationModels.swiftmodule");
const interfacePath = ["arm64e-apple-macos.swiftinterface", "arm64-apple-macos.swiftinterface"]
  .map((name) => resolve(interfaceRoot, name)).find(existsSync);
const modelInterface = interfacePath ? readFileSync(interfacePath, "utf8") : "";
const capabilityFlags = [
  ...(modelInterface.includes("var contextSize:") ? ["-D", "PLAINSONG_APPLE_CONTEXT_SIZE"] : []),
  ...(modelInterface.includes("func tokenCount(for prompt:") ? ["-D", "PLAINSONG_APPLE_TOKEN_COUNT"] : []),
];

const compile = spawnSync(
  "swiftc",
  [
    sourcePath,
    ...capabilityFlags,
    "-O",
    "-Xlinker",
    "-dead_strip",
    "-target",
    deploymentTarget,
    "-framework",
    "Foundation",
    "-o",
    outputPath,
  ],
  {
    cwd: repoRoot,
    stdio: "inherit",
    env: { ...process.env, MACOSX_DEPLOYMENT_TARGET: "13.0" },
  },
);

if (compile.error) {
  throw compile.error;
}
if (compile.status !== 0) {
  process.exit(compile.status ?? 1);
}

const strip = spawnSync("/usr/bin/strip", [outputPath], {
  cwd: repoRoot,
  stdio: "inherit",
});
if (strip.error) {
  throw strip.error;
}
if (strip.status !== 0) {
  process.exit(strip.status ?? 1);
}

// Ad-hoc signature for local builds. electron-builder re-signs the packaged
// copy with the Developer ID identity and these same entitlements, routed by
// scripts/sign-macos.mjs.
const signature = spawnSync(
  "/usr/bin/codesign",
  ["--force", "--sign", "-", "--entitlements", entitlementsPath, outputPath],
  {
    cwd: repoRoot,
    stdio: "inherit",
  },
);
if (signature.error) {
  throw signature.error;
}
process.exit(signature.status ?? 1);
