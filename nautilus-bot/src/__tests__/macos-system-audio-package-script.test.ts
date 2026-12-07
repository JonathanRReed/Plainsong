import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(import.meta.dirname, "../..");

describe("macOS system-audio packaging gates", () => {
  it("keeps macOS 13 launch metadata while requiring dynamic process-tap imports", () => {
    const output = execFileSync(
      "bun",
      [path.join(repoRoot, "scripts", "verify-macos-system-audio.ts"), "--source-only"],
      { cwd: repoRoot, encoding: "utf8" },
    );
    expect(JSON.parse(output)).toMatchObject({
      pass: true,
      sourceOnly: true,
      minimumSystemVersion: "13.0",
      processTapImports: "dynamic-only",
    });
  });

  it("builds the native shortcut helper for the documented macOS 13 floor", () => {
    const buildScript = fs.readFileSync(
      path.join(repoRoot, "scripts/build-native-shortcut-helper.ts"),
      "utf8",
    );
    expect(buildScript).toContain(
      'const deploymentTarget = `${swiftArchitecture}-apple-macosx13.0`;',
    );
    expect(buildScript).toContain('"-target", deploymentTarget');
  });

  it("binds the three-hour soak receipt to the exact release identity", () => {
    const qaScript = fs.readFileSync(
      path.join(repoRoot, "scripts", "capture-packaged-macos-meeting-soak.ts"),
      "utf8",
    );
    const auditScript = fs.readFileSync(
      path.join(repoRoot, "scripts", "capture-packaged-macos-release-audit.ts"),
      "utf8",
    );
    const meetingSoakStart = auditScript.indexOf('id: "meeting-soak"');
    const meetingSoakEnd = auditScript.indexOf('id: "source-gates"');
    const meetingSoakRequirement = auditScript.slice(
      meetingSoakStart,
      meetingSoakEnd,
    );

    expect(qaScript).toContain("collectReleaseCandidateIdentity");
    expect(qaScript).toContain("candidateIdentity");
    expect(meetingSoakStart).toBeGreaterThan(-1);
    expect(meetingSoakEnd).toBeGreaterThan(meetingSoakStart);
    expect(meetingSoakRequirement).toContain('candidateIdentityMode: "release"');
  });

  it("records the observed duration and uses the soak audit predicate", () => {
    const qaScript = fs.readFileSync(
      path.join(repoRoot, "scripts", "capture-packaged-macos-meeting-soak.ts"),
      "utf8",
    );
    const auditScript = fs.readFileSync(
      path.join(repoRoot, "scripts", "capture-packaged-macos-release-audit.ts"),
      "utf8",
    );
    const meetingSoakStart = auditScript.indexOf('id: "meeting-soak"');
    const meetingSoakEnd = auditScript.indexOf('id: "source-gates"');
    const meetingSoakRequirement = auditScript.slice(
      meetingSoakStart,
      meetingSoakEnd,
    );

    expect(qaScript).toContain("recordingDurationMs");
    expect(qaScript).toContain("minimumDurationObserved");
    expect(meetingSoakRequirement).toContain(
      "meetingSoakReceiptQualifies(artifact",
    );
  });
});
