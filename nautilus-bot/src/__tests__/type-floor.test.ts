import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Words a user reads to use the app are 13px or more. 12px (text-xs) is for
// metadata only: timestamps, counts, key hints and badges. Nothing is smaller.

const root = path.resolve(__dirname, "../..");
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");

// The dictation pill sizes its own text (see pillCssPx).
const pillFiles = [
  "src/components/popups/dictation-popup.tsx",
  "src/lib/dictation-popup-layout.ts",
];

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const file = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sourceFiles(file);
    return /\.tsx?$/.test(entry.name) && !pillFiles.includes(file) ? [file] : [];
  });
}
const code = (file: string) =>
  read(file).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const files = sourceFiles("src");

/** Pixels for an arbitrary size such as `11px` or `0.65rem`. */
const pixels = (value: string, unit: string) => Number(value) * (unit === "rem" ? 16 : 1);

describe("type floor", () => {
  it("sets no text under 12px", () => {
    const small = files.flatMap((file) =>
      [...code(file).matchAll(/\btext-\[(\d*\.?\d+)(px|rem)\]/g)]
        .filter((match) => pixels(match[1], match[2]) < 12)
        .map((match) => `${file}: ${match[0]}`),
    );
    expect(small).toEqual([]);
  });

  it("keeps the rubric labels at 12px or more", () => {
    const css = read("src/index.css");
    for (const name of ["rubric", "rubric-muted"]) {
      const size = css.match(new RegExp(`\\.${name} \\{[^}]*font-size: ([\\d.]+)(px|rem)`))!;
      expect(pixels(size[1], size[2]), name).toBeGreaterThanOrEqual(12);
    }
  });

  // Each of these is a timestamp, count, key hint or badge. Raise a number only
  // for another one of those; a sentence or control label takes text-sm or
  // text-[13px].
  const metadata: Record<string, number> = {
    "src/components/ai-analysis-panel.tsx": 3,
    "src/components/app-command-palette.tsx": 2,
    "src/components/asr-provider-manager.tsx": 8,
    "src/components/first-run-wizard.tsx": 6,
    "src/components/meetings/transcript-navigator.tsx": 2,
    "src/components/models/speech-lane-row.tsx": 1,
    "src/components/popups/recording-popup.tsx": 7,
    "src/components/recording-overlay.tsx": 2,
    "src/components/sidebar.tsx": 5,
    "src/components/transcript-viewer.tsx": 2,
    "src/components/ui/badge.tsx": 1,
    "src/components/views/dashboard-view.tsx": 2,
    "src/components/views/dictation-view.tsx": 3,
    "src/components/views/dictation/dictation-history-list.tsx": 1,
    "src/components/views/meetings/action-item-list.tsx": 1,
    "src/components/views/meetings/markdown-text.tsx": 1,
    "src/components/views/meetings/meeting-switcher.tsx": 2,
    "src/components/views/recordings-view.tsx": 6,
    "src/components/views/settings-view-simple.tsx": 2,
    "src/components/waveform-visualizer.tsx": 1,
  };

  it("uses 12px only for the metadata listed here", () => {
    const over = files.flatMap((file) => {
      const count = code(file).match(/(?<![\w-])text-xs(?![\w-])/g)?.length ?? 0;
      return count > (metadata[file] ?? 0) ? [`${file}: ${count}`] : [];
    });
    expect(over).toEqual([]);
  });
});
