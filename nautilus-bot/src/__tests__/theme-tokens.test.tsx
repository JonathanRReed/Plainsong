import fs from "node:fs";
import path from "node:path";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { GoldVoiceGlow } from "@/components/ui/voice-glow";

const glowProps = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
vi.mock("voice-glow", () => ({
  VoiceBeam: (props: { children?: ReactNode }) => {
    glowProps.current = props;
    return props.children;
  },
}));

const root = path.resolve(__dirname, "../..");
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");
const css = read("src/index.css");

function tokens(selector: ":root" | ".dark"): Record<string, string> {
  const start = css.indexOf(`\n${selector} {`);
  const block = css.slice(start, css.indexOf("\n}", start));
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(oklch\([^)]*\)|#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]),
  );
}
const themes = { light: tokens(":root"), dark: tokens(".dark") };

function srgb(color: string): number[] {
  if (color.startsWith("#")) return [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
  const [lightness, c, h] = color.match(/[\d.]+/g)!.map(Number);
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const L = lightness / 100;
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((v) =>
    Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)),
  );
}
const hex = (color: string) =>
  `#${srgb(color).map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("")}`;

function wcag(first: string, second: string): number {
  const [hi, lo] = [first, second]
    .map((color) => {
      const [r, g, b] = srgb(color).map((v) =>
        v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
      );
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    })
    .sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** APCA-W3 0.98G-4g lightness contrast, as a magnitude. */
function apca(text: string, background: string): number {
  const [t, bg] = [text, background].map((color) => {
    const [r, g, b] = srgb(color);
    const y = 0.2126729 * r ** 2.4 + 0.7151522 * g ** 2.4 + 0.072175 * b ** 2.4;
    return y < 0.022 ? y + (0.022 - y) ** 1.414 : y;
  });
  const s = bg > t ? (bg ** 0.56 - t ** 0.57) * 1.14 : (bg ** 0.65 - t ** 0.62) * 1.14;
  return Math.abs(s) < 0.1 ? 0 : (Math.abs(s) - 0.027) * 100;
}

const surfaces = ["background", "card", "popover", "muted", "secondary", "accent", "sidebar"];

/** The token a `text-*` utility paints with, following the theme's overrides. */
function textToken(utility: string): string {
  const override = css.match(new RegExp(`--text-color-${utility}:\\s*var\\(--([\\w-]+)\\)`));
  const color = css.match(new RegExp(`--color-${utility}:\\s*var\\(--([\\w-]+)\\)`));
  return (override ?? color)![1];
}

function classToken(element: Element, pattern: RegExp): string {
  const match = element.className.match(pattern);
  expect(match, `${pattern} in "${element.className}"`).not.toBeNull();
  return match![1] === "gold" ? "brand-warm" : match![1];
}

describe("dark text contrast", () => {
  const dark = themes.dark;
  const grounds = [...surfaces, "rust-wash"];

  it.each([
    ["body", "foreground", 75],
    ["secondary", "muted-foreground", 60],
    ["rust text", textToken("rust"), 60],
    ["destructive text", textToken("destructive"), 60],
  ])("keeps %s text readable on every surface", (_, token, floor) => {
    for (const ground of grounds) {
      expect(apca(dark[token], dark[ground]), `${token} on ${ground}`).toBeGreaterThanOrEqual(floor);
    }
  });

  it("paints error words with the error-text colour, never the mark vermilion", () => {
    expect(dark[textToken("rust")]).not.toBe(dark["brand-rust"]);
    expect(dark[textToken("destructive")]).not.toBe(dark.destructive);
    expect(css).toMatch(/\.rubric \{[^}]*color: var\(--brand-rust-text\)/);
  });

  it("leaves Vellum's error text as it was", () => {
    expect(themes.light[textToken("rust")]).toBe(themes.light["brand-rust"]);
    expect(themes.light[textToken("destructive")]).toBe(themes.light.destructive);
  });

  it("V1: keeps the destructive button label readable on its dark fill", () => {
    render(<Button variant="destructive">Delete</Button>);
    const button = screen.getByRole("button");
    for (const state of [/dark:bg-(rust-wash)/, /dark:hover:bg-(rust-wash)/]) {
      const fill = classToken(button, state);
      expect(apca(dark[textToken("rust")], dark[fill])).toBeGreaterThanOrEqual(60);
    }
  });
});

describe.each(["light", "dark"] as const)("%s non-text contrast", (name) => {
  const theme = themes[name];

  it("V6: draws a focus ring at 3:1 on every surface", () => {
    for (const ground of surfaces) {
      expect(wcag(theme.ring, theme[ground]), `ring on ${ground}`).toBeGreaterThanOrEqual(3);
    }
    expect(wcag(theme["sidebar-ring"], theme.sidebar)).toBeGreaterThanOrEqual(3);
  });

  it("V2: outlines an off switch and marks both thumbs at 3:1", () => {
    render(<Switch aria-label="Setting" />);
    const control = screen.getByRole("switch");
    const thumb = control.firstElementChild!;
    const offBorder = classToken(control, /data-\[state=unchecked\]:border-([\w-]+)/);
    const offThumb = classToken(thumb, /data-\[state=unchecked\]:bg-([\w-]+)/);
    const onThumb = classToken(thumb, /data-\[state=checked\]:bg-([\w-]+)/);

    for (const ground of surfaces) {
      expect(wcag(theme[offBorder], theme[ground]), `off on ${ground}`).toBeGreaterThanOrEqual(3);
    }
    expect(wcag(theme[offThumb], theme.input)).toBeGreaterThanOrEqual(3);
    expect(wcag(theme[onThumb], theme.primary)).toBeGreaterThanOrEqual(3);
  });
});

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const file = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sourceFiles(file);
    return /\.(tsx?|css)$/.test(entry.name) ? [file] : [];
  });
}

describe("focus and colour usage", () => {
  const files = sourceFiles("src");

  it("V6: never fades a focus ring", () => {
    expect(files.filter((file) => /(ring|outline)-ring\/\d/.test(read(file)))).toEqual([]);
  });

  it("V4: gives every outline-less editor a focus ring", () => {
    const bare = files.flatMap((file) =>
      [...read(file).matchAll(/<textarea\b[\s\S]*?className="([^"]*)"/g)]
        .map((m) => m[1])
        .filter((names) => /(^| )outline-none/.test(names) && !/focus(-visible)?:ring-/.test(names))
        .map((names) => `${file}: ${names}`),
    );
    expect(bare).toEqual([]);
  });

  it("V5: never wraps an OKLCH token in hsl()", () => {
    expect(files.filter((file) => read(file).includes("hsl(var("))).toEqual([]);
  });

  it("V5: opens the main window on the dark ground", () => {
    expect(read("electron/main.ts")).toContain(`backgroundColor: "${hex(themes.dark.background)}"`);
  });

  it("V5: keeps the dark glow in step with the gold ramp", () => {
    const dark = themes.dark;
    expect(dark["voice-glow-1"]).toBe(hex(dark["brand-warm-strong"]));
    expect(dark["voice-glow-2"]).toBe(hex(dark["brand-warm"]));
    expect(dark["voice-glow-3"]).toBe(hex(dark["gold-ambient"]));
    expect(dark["voice-glow-4"]).toBe(hex(dark.bole));
  });
});

describe("V5: voice glow", () => {
  afterEach(() => document.documentElement.removeAttribute("style"));

  it("takes its colours from the theme tokens", () => {
    for (const [name, value] of [
      ["core", "#010101"],
      ["1", "#020202"],
      ["2", "#030303"],
      ["3", "#040404"],
      ["4", "#050505"],
    ]) {
      document.documentElement.style.setProperty(`--voice-glow-${name}`, value);
    }
    render(
      <GoldVoiceGlow active>
        <div />
      </GoldVoiceGlow>,
    );
    expect(glowProps.current.colors).toEqual(["#020202", "#030303", "#040404", "#050505"]);
    expect(glowProps.current.bandColors).toEqual({
      core: "#010101",
      above: "#020202",
      mid: "#030303",
      below: "#050505",
    });
  });
});

describe("V3: dialog", () => {
  it("gives close a 32px target and scrolls when taller than the window", () => {
    render(
      <Dialog open>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Tall</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    expect(screen.getByRole("button", { name: "Close" })).toHaveClass("h-8", "w-8");
    expect(screen.getByRole("dialog")).toHaveClass("max-h-[calc(100vh-2rem)]", "overflow-y-auto");
  });
});
