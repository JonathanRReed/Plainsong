import { describe, expect, it } from "vitest";
import {
  formatLaunchMilestone,
  parseRendererLaunchMilestone,
} from "../../electron/launch-milestones";

describe("launch milestone contract", () => {
  it("accepts only renderer-owned milestones with finite nonnegative timing", () => {
    expect(
      parseRendererLaunchMilestone({
        name: "renderer-post-commit-frame",
        rendererElapsedMs: 18.25,
      }),
    ).toEqual({ name: "renderer-post-commit-frame", rendererElapsedMs: 18.25 });
    expect(
      parseRendererLaunchMilestone({ name: "app-ready", rendererElapsedMs: 2 }),
    ).toBeNull();
    expect(
      parseRendererLaunchMilestone({
        name: "renderer-first-contentful-paint",
        rendererElapsedMs: Number.NaN,
      }),
    ).toBeNull();
  });

  it("writes one parseable privacy-safe structured line", () => {
    const line = formatLaunchMilestone({
      name: "window-created",
      elapsedMs: 42.125,
      wallTimeMs: 1_800_000_000_000,
      source: "main",
    });
    expect(line.startsWith("[launch-milestone] ")).toBe(true);
    expect(JSON.parse(line.slice("[launch-milestone] ".length))).toEqual({
      name: "window-created",
      elapsedMs: 42.125,
      wallTimeMs: 1_800_000_000_000,
      source: "main",
    });
    expect(line).not.toMatch(/path|url|user|profile/i);
  });
});
