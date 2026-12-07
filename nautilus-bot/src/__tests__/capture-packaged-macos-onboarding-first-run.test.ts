import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const source = fs.readFileSync(
  path.resolve(process.cwd(), "scripts/capture-packaged-macos-onboarding-first-run.ts"),
  "utf8",
);

describe("packaged macOS first-run onboarding harness", () => {
  it("uses inherited private CDP pipes without exposing a loopback endpoint", () => {
    expect(source).toContain('"--remote-debugging-pipe"');
    expect(source).toContain('stdio: ["ignore", "pipe", "pipe", "pipe", "pipe"]');
    expect(source).toContain("new Cdp(child.stdio[3], child.stdio[4])");

    expect(source).not.toMatch(/--remote-debugging-port(?:=|\b)/);
    expect(source).not.toMatch(/https?:\/\/(?:127\.0\.0\.1|localhost)/);
    expect(source).not.toContain("/json/version");
    expect(source).not.toContain("webSocketDebuggerUrl");
  });
});
