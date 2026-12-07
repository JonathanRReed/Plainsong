import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("packaged macOS smoke harness", () => {
  it("uses a disposable profile and cloned model assets instead of the live profile", () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "scripts/capture-packaged-macos-smoke.ts"),
      "utf8",
    );

    expect(source).toContain("mkdtempSync");
    expect(source).toContain("COPYFILE_FICLONE");
    expect(source).toContain("PLAINSONG_CONFIG_DIR");
    expect(source).toContain("PLAINSONG_DATA_DIR");
    expect(source).toContain("profileIsolated: true");
    expect(source).toContain("profileCleaned");
  });

  it("never searches unrelated TextEdit documents during recovery-shortcut cleanup", () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "scripts/capture-packaged-macos-recovery-shortcuts.ts"),
      "utf8",
    );
    const cleanup = source.slice(
      source.indexOf("function closeDisposableDocument"),
      source.indexOf("function focusedElementRole"),
    );

    expect(cleanup).toContain(`if (text of document 1) is \${asString(expectedText)} then`);
    expect(cleanup).toContain("close document 1 saving no");
    expect(cleanup).not.toContain("repeat with i from (count of documents)");
    expect(cleanup).not.toContain("contains ${asString(expectedText)}");
  });
});
