import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { afterEach, describe, expect, it } from "vitest";
import { startLocalUpdateFeed } from "../../scripts/lib/local-update-feed";

const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true }); });
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "plainsong-local-feed-test-"));
  roots.push(root);
  const zipName = "Plainsong-0.9.0-beta.7.1-arm64.zip";
  const zip = crypto.randomBytes(128 * 1024);
  const manifest = path.join(root, "beta-mac.yml");
  const sha512 = crypto.createHash("sha512").update(zip).digest("base64");
  fs.writeFileSync(path.join(root, zipName), zip);
  fs.writeFileSync(path.join(root, `${zipName}.blockmap`), "fixture blockmap");
  fs.writeFileSync(manifest, `version: 0.9.0-beta.7.1\nfiles:\n  - url: ${zipName}\n    sha512: ${sha512}\n    size: ${zip.length}\npath: ${zipName}\nsha512: ${sha512}\n`);
  return { root, zipName, zip, manifest, sha512 };
}

describe("local packaged updater feed", () => {
  it("rejects a ZIP that did not match the candidate manifest before fault injection", async () => {
    const f = fixture();
    fs.appendFileSync(path.join(f.root, f.zipName), "bad");
    await expect(startLocalUpdateFeed(f.manifest, "success")).rejects.toThrow("does not match");
  });

  it.each(["https://evil.test/a.zip", "../outside.zip"]) ("rejects non-static artifact path %s", async (name) => {
    const f = fixture();
    fs.writeFileSync(f.manifest, fs.readFileSync(f.manifest, "utf8").replaceAll(f.zipName, name));
    await expect(startLocalUpdateFeed(f.manifest, "success")).rejects.toThrow("relative ZIP basename");
  });

  it("dry-runs all scenarios without launching an app or claiming journey proof", () => {
    const f = fixture();
    const cli = ["scripts/capture-packaged-macos-beta-update.ts", "--dry-run", "--manifest", f.manifest];
    for (const [label, version, content] of [["before", "0.9.0-beta.7", "old"], ["after", "0.9.0-beta.7.1", "new"]]) {
      const app = path.join(f.root, `${label}.app`);
      fs.mkdirSync(path.join(app, "Contents"), { recursive: true });
      fs.writeFileSync(path.join(app, "Contents/Info.plist"), `<plist><dict><key>CFBundleShortVersionString</key><string>${version}</string></dict></plist>`);
      const artifact = path.join(f.root, `${label}.dmg`);
      fs.writeFileSync(artifact, content);
      const trust = path.join(f.root, `${label}-trust.json`);
      fs.writeFileSync(trust, JSON.stringify({ pass: true, packageVersion: version, artifactSha256: crypto.createHash("sha256").update(content).digest("hex") }));
      cli.push(`--${label}-app`, app, `--${label}-artifact`, artifact, `--${label}-trust`, trust, `--expected-${label}-version`, version);
    }
    const result = spawnSync("bun", cli, { encoding: "utf8", timeout: 10_000 });
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({ mode: "dry-run", inputsValid: true, pass: false, packagedJourneyRun: false, scenarios: ["corrupt", "interrupted", "success"] });
    const same = [...cli];
    same[same.indexOf("--expected-after-version") + 1] = "0.9.0-beta.7+qa";
    const rejected = spawnSync("bun", same, { encoding: "utf8", timeout: 10_000 });
    expect(rejected.status).not.toBe(0);
    expect(rejected.stderr).toContain("strictly newer SemVer");
  });
});
