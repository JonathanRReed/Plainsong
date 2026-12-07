import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

const repoRoot = process.cwd();

function read(relativePath: string): string {
  return readFileSync(path.join(repoRoot, relativePath), "utf8");
}

const HELPER_NAME = "plainsong-text-helper";
const ENTITLEMENTS = "build-resources/entitlements.mac.text-helper.plist";

describe("text helper entitlements", () => {
  it("carries no entitlement at all", () => {
    // The helper reads a model file descriptor and JSON on stdin and runs on
    // Metal or the CPU. It links only system libraries, so it needs no
    // library-validation exception, and nothing it does is TCC-guarded.
    const entitlements = read(ENTITLEMENTS);
    const keys = [...entitlements.matchAll(/<key>([^<]+)<\/key>/g)].map(
      ([, key]) => key,
    );
    expect(keys).toEqual([]);
  });
});
describe("scripts/sign-macos.mjs", () => {
  // Run in a child Node process: the module imports @electron/osx-sign at its
  // top level, which does not resolve under the renderer's test transform.
  function selectEntitlements(paths: Record<string, string>) {
    const signScriptUrl = pathToFileURL(
      path.join(repoRoot, "scripts/sign-macos.mjs"),
    ).href;
    const output = execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "--eval",
        `
          const { optionsForSignedFile } = await import(${JSON.stringify(signScriptUrl)});
          const inherited = () => ({ entitlements: "inherit.plist" });
          const targets = ${JSON.stringify(paths)};
          console.log(JSON.stringify(
            Object.fromEntries(
              Object.entries(targets).map(([key, filePath]) => [
                key,
                optionsForSignedFile(filePath, inherited),
              ]),
            ),
          ));
        `,
      ],
      { cwd: repoRoot, encoding: "utf8" },
    );
    return JSON.parse(output) as Record<string, { entitlements: string }>;
  }

  it("routes the text helper to its own entitlements, and nothing else", () => {
    const selected = selectEntitlements({
      textHelper: `/tmp/Plainsong.app/Contents/Resources/text-helper/${HELPER_NAME}`,
      app: "/tmp/Plainsong.app/Contents/MacOS/Plainsong",
      sidecar: "/tmp/Plainsong.app/Contents/Resources/sidecar/plainsong-sidecar",
      languageModelHelper:
        "/tmp/Plainsong.app/Contents/Resources/language-model-helper/plainsong-native-language-model-helper",
      genericHelper: "/tmp/Plainsong.app/Contents/Frameworks/Plainsong Helper.app",
    });

    expect(selected.textHelper.entitlements).toBe(
      path.join(repoRoot, ENTITLEMENTS),
    );
    for (const key of ["app", "sidecar", "languageModelHelper", "genericHelper"]) {
      expect(selected[key].entitlements).not.toContain("text-helper");
    }
  }, 30_000);
});

describe("the sidecar side of the packaging contract", () => {
  const provider = read("rust-sidecar/src/llm/text_helper.rs");

  it("agrees on the binary name and resource directory", () => {
    expect(provider).toContain(`pub const HELPER_BINARY_NAME: &str = "${HELPER_NAME}"`);
    expect(provider).toContain('pub const HELPER_RESOURCE_DIR: &str = "text-helper"');
  });
});
