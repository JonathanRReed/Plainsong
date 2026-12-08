import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { scrollBehavior } from "@/lib/scroll-behavior";

const root = path.resolve(__dirname, "../..");
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const file = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sourceFiles(file);
    return /\.tsx?$/.test(entry.name) ? [file] : [];
  });
}

describe("reduced motion", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    [true, "auto"],
    [false, "smooth"],
  ])("scrolls to match the system setting (reduce: %s)", (matches, behavior) => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: matches && query === "(prefers-reduced-motion: reduce)",
    }));
    expect(scrollBehavior()).toBe(behavior);
  });

  it("never asks for a smooth scroll without checking", () => {
    expect(
      sourceFiles("src").filter(
        (file) =>
          file !== "src/lib/scroll-behavior.ts" && /behavior:[^,\n}]*"smooth"/.test(read(file)),
      ),
    ).toEqual([]);
  });

  // A staggered entrance would otherwise still hold each item back, then pop it in.
  it("stills every CSS animation and transition, delays included", () => {
    const css = read("src/index.css");
    const block = css.match(
      /@media \(prefers-reduced-motion: reduce\) \{\s*\*,\s*\*::before,\s*\*::after \{([^}]*)\}/,
    )![1];
    for (const rule of [
      "animation-duration: 0.01ms !important",
      "animation-delay: 0ms !important",
      "animation-iteration-count: 1 !important",
      "transition-duration: 0.01ms !important",
      "transition-delay: 0ms !important",
    ]) {
      expect(block).toContain(rule);
    }
  });
});
