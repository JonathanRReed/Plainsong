import { describe, expect, it } from "vitest";
import { assertIsolatedDataDir } from "../../scripts/install-staged-models.ts";

describe("install-staged-models.ts arguments", () => {
  it("refuses the real application-support location and anything inside it", () => {
    expect(() => assertIsolatedDataDir("/Users/q/Library/Application Support", "/Users/q")).toThrow(
      /Refusing/,
    );
    expect(() =>
      assertIsolatedDataDir("/Users/q/Library/Application Support/Plainsong", "/Users/q"),
    ).toThrow(/Refusing/);
    expect(() => assertIsolatedDataDir("/tmp/plainsong-qa", "/Users/q")).not.toThrow();
    expect(() =>
      assertIsolatedDataDir("/Users/q/Library/Application Support Backup", "/Users/q"),
    ).not.toThrow();
  });
});
