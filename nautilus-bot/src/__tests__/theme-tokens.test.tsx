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

const ink = (name: string) =>
  ({ gold: "brand-warm", "gold-strong": "brand-warm-strong", rust: "brand-rust" })[name] ?? name;
const textInk = (name: string) =>
  name === "gold-text"
    ? "brand-warm-text"
    : name === "rust" || name === "destructive"
      ? textToken(name)
      : name;

/** `color` at `alpha` painted over `ground`, as the browser composites it. */
function over(color: string, ground: string, alpha: number): string {
  const under = srgb(ground);
  return `#${srgb(color)
    .map((v, i) => Math.round((v * alpha + under[i] * (1 - alpha)) * 255).toString(16).padStart(2, "0"))
    .join("")}`;
}

const floor = (token: string) => (/^(card-)?foreground$/.test(token) ? 75 : 60);
const lightGrounds = ["background", "card", "popover", "sidebar"];

function literals(): { file: string; text: string }[] {
  return sourceFiles("src")
    .filter((file) => !file.endsWith(".css") && !file.endsWith("dictation-popup.tsx"))
    .flatMap((file) =>
      [...read(file).matchAll(/"([^"\n]*)"|`([^`]*)`/g)].map((m) => ({ file, text: m[1] ?? m[2] })),
    );
}

describe("text as it is used", () => {
  it("never fades words below the floor", () => {
    const bad = literals().flatMap(({ file, text }) =>
      [...text.matchAll(/(?<![\w-])((?:placeholder:)?)text-(foreground|card-foreground|muted-foreground|rust|destructive|gold-text|current)\/(\d+)/g)]
        // The separator dot between facts is decoration, not words.
        .filter(([, , name, alpha]) => !(name === "muted-foreground" && alpha === "40"))
        // The empty state's picture is not words: Vellum draws it at 3.39:1 or more.
        .filter(([, , , alpha]) => !(file.endsWith("empty-state.tsx") && alpha === "70"))
        .filter(([, prefix, name, alpha]) => {
          if (name === "current") return true;
          const token = textInk(name);
          const faded = (theme: Record<string, string>, ground: string) =>
            over(theme[token], theme[ground], Number(alpha) / 100);
          const light = lightGrounds.every(
            (g) => wcag(faded(themes.light, g), themes.light[g]) >= 4.5,
          );
          const dark =
            new RegExp(`dark:${prefix}text-`).test(text) ||
            surfaces.every((g) => apca(faded(themes.dark, g), themes.dark[g]) >= floor(token));
          return !light || !dark;
        })
        .map((m) => `${file}: ${m[0]}`),
    );
    expect(bad).toEqual([]);
  });

  it("keeps words on a tinted fill readable", () => {
    const bad = literals().flatMap(({ file, text }) => {
      const words = text.match(
        /(?<![\w:-])text-(foreground|primary-foreground|rust|destructive|gold-text)(?![\w/-])/,
      );
      if (!words) return [];
      const token = textInk(words[1]);
      const fill = (prefix: string) =>
        text.match(
          new RegExp(
            `(?<![\\w:\\]-])${prefix}bg-(rust-wash|rust|destructive|gold-strong|gold|primary)(?:/(\\d+))?(?![\\w-])`,
          ),
        );
      const found: string[] = [];
      for (const state of ["", "hover:"]) {
        for (const name of ["light", "dark"] as const) {
          const theme = themes[name];
          const match = (name === "dark" ? fill(`dark:${state}`) : null) ?? fill(state);
          if (!match) continue;
          // The gilt button's gradient covers its flat fill on dark.
          if (name === "dark" && text.includes("dark:bg-linear-to-b")) continue;
          const grounds = name === "dark" ? surfaces : lightGrounds;
          const worst = Math.min(
            ...grounds.map((g) => {
              const painted = over(theme[ink(match[1])], theme[g], Number(match[2] ?? 100) / 100);
              return name === "dark" ? apca(theme[token], painted) : wcag(theme[token], painted);
            }),
          );
          const need = name === "light" ? 4.5 : token === "foreground" ? 75 : 60;
          // APCA is read in whole points.
          if ((name === "dark" ? Math.round(worst) : worst) < need) found.push(`${file}: ${name} ${words[0]} on ${match[0]} ${worst.toFixed(2)}`);
        }
      }
      return found;
    });
    expect(bad).toEqual([]);
  });
});

describe("control boundaries", () => {
  it.each(["light", "dark"] as const)("draws %s field borders at 3:1", (name) => {
    const theme = themes[name];
    const start = css.indexOf(`\n${name === "light" ? ":root" : ".dark"} {`);
    const block = css.slice(start, css.indexOf("\n}", start));
    const edge = block.match(
      /--control-edge: color-mix\(in oklab, var\(--([\w-]+)\) (\d+)%, transparent\)/,
    )!;
    expect(edge).not.toBeNull();
    for (const ground of surfaces) {
      const painted = over(theme[edge[1]], theme[ground], Number(edge[2]) / 100);
      expect(wcag(painted, theme[ground]), `field on ${ground}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("gives every field that border", () => {
    expect(css).toMatch(
      /input,\s*textarea,\s*select,\s*\[role="combobox"\] \{\s*border-color: var\(--control-edge\);/,
    );
    // A border colour utility on a field would quietly override it.
    const overridden = sourceFiles("src").flatMap((file) =>
      [...read(file).matchAll(/<(input|textarea|select|Input|Textarea|SelectTrigger|SelectPrimitive\.Trigger)\b[\s\S]*?\/?>\n/g)]
        .filter((m) => /(?<![\w:-])border-(border|input)(?![\w-])/.test(m[0]))
        .map((m) => `${file}: <${m[1]}>`),
    );
    expect(overridden).toEqual([]);
  });

  it("marks a chosen or focused control with the ring colour, not a paler gold", () => {
    const pale = literals()
      .filter(({ text }) => /(?<![\w:-])(focus:ring-gold|ring-primary|ring-gold|border-primary)(?![\w/-])/.test(text))
      .map(({ file, text }) => `${file}: ${text}`);
    expect(pale).toEqual([]);
  });

  it("tints Bole's native checkboxes gold and leaves Vellum's to the system", () => {
    // Vellum's gold is 1.95:1 to 2.49:1 on its surfaces, under the 3:1 a checked box needs.
    expect(css).toMatch(
      /\.dark input\[type="checkbox"\],\s*\.dark input\[type="radio"\] \{\s*accent-color: var\(--color-gold\);/,
    );
    expect(css.match(/accent-color:/g)).toHaveLength(1);
  });

  it("edges an on switch at 3:1 on Vellum", () => {
    render(<Switch aria-label="Setting" defaultChecked />);
    const edge = classToken(
      screen.getByRole("switch"),
      /(?<!dark:)data-\[state=checked\]:border-([\w-]+)/,
    );
    for (const ground of surfaces) {
      expect(wcag(themes.light[edge], themes.light[ground])).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("one metallic mark per view", () => {
  const files = sourceFiles("src");

  it("keeps Bole's leaf gradient to the wordmark and the transcript versal", () => {
    // State diamonds repeat all over a view, so Bole's are flat gold.
    // Vellum's keep their gradient.
    const rules = [...css.matchAll(/\n\s*\.([\w-]+)[^{}]*\{[^}]*var\(--gold-leaf\)/g)].map((m) => m[1]);
    expect(rules).toEqual(["neume-lit", "gilt-text"]);
    // :where keeps the forced-colors rule below in charge.
    expect(css).toMatch(/:where\(\.dark\) \.neume-lit \{\s*background: var\(--brand-warm\);\s*\}/);
    expect(files.filter((file) => !file.endsWith(".css") && read(file).includes("var(--gold-leaf)")))
      .toEqual(["src/components/transcript-viewer.tsx"]);
    expect(
      files.flatMap((file) =>
        file.endsWith(".css") ? [] : [...read(file).matchAll(/"[^"\n]*\bgilt-text\b[^"\n]*"/g)].map(() => file),
      ),
    ).toEqual(["src/components/sidebar.tsx"]);
  });

  it("sets Bole's headings in ink", () => {
    const gold = literals()
      .filter(({ text }) => /\b(section-heading|font-serif)\b/.test(text) && /\btext-gold/.test(text))
      .filter(({ text }) => !/\bdark:text-foreground\b/.test(text))
      .map(({ file, text }) => `${file}: ${text}`);
    expect(gold).toEqual([]);
  });
});

describe("Vellum keeps its values", () => {
  it("pins the light tokens", () => {
    expect(themes.light).toMatchObject({
      background: "oklch(94% 0.014 85)",
      foreground: "oklch(21% 0.021 78)",
      card: "oklch(96.5% 0.018 88)",
      popover: "oklch(97% 0.016 88)",
      primary: "oklch(72% 0.121 78)",
      "primary-foreground": "oklch(22% 0.03 70)",
      secondary: "oklch(90% 0.022 84)",
      muted: "oklch(91% 0.02 84)",
      "muted-foreground": "oklch(40% 0.022 76)",
      accent: "oklch(89% 0.03 82)",
      destructive: "oklch(52% 0.16 33)",
      border: "oklch(80% 0.024 82)",
      input: "oklch(83% 0.022 82)",
      // Darkened from 66% for 3:1.
      ring: "oklch(58% 0.13 72)",
      "sidebar-ring": "oklch(58% 0.13 72)",
      "brand-warm": "oklch(70% 0.122 78)",
      "brand-warm-text": "oklch(48% 0.13 70)",
      "brand-rust": "oklch(48% 0.16 33)",
      sidebar: "oklch(96% 0.019 88)",
      bole: "oklch(40% 0.07 58)",
    });
  });

  it("keeps the destructive hover at 15%, where the label still reads", () => {
    render(<Button variant="destructive">Delete</Button>);
    expect(screen.getByRole("button")).toHaveClass("bg-rust/10", "hover:bg-rust/15");
    const { background } = themes.light;
    const rust = themes.light["brand-rust"];
    expect(wcag(rust, over(rust, background, 0.15))).toBeGreaterThanOrEqual(4.5);
    expect(wcag(rust, over(rust, background, 0.2))).toBeLessThan(4.5);
  });

  it.each([
    ["src/components/ui/empty-state.tsx", "text-muted-foreground/70 dark:text-muted-foreground", 1],
    ["src/components/sidebar.tsx", "text-muted-foreground/80 dark:text-muted-foreground", 3],
    ["src/components/views/meetings/document-field.tsx", "placeholder:text-muted-foreground/80 dark:placeholder:text-muted-foreground", 1],
    ["src/components/views/recordings-view.tsx", "placeholder:text-muted-foreground/80 dark:placeholder:text-muted-foreground", 1],
    ["src/components/views/recordings-view.tsx", "section-heading text-gold-text dark:text-foreground", 1],
    ["src/components/onboarding/microphone-step.tsx", "text-gold-text dark:text-foreground", 1],
    ["src/components/views/dictation-view.tsx", "bg-gold/25 text-foreground dark:bg-gold/20", 1],
  ])("keeps the original light look in %s: %s", (file, classes, count) => {
    expect(read(file).split(classes).length - 1).toBe(count);
  });
});

describe("colours come from the theme", () => {
  it("writes no colour outside index.css", () => {
    const literal =
      /#(?:[0-9a-f]{8}|[0-9a-f]{6})\b|\[#[0-9a-f]{3,4}\]|(?:rgba?|oklch|oklab|hwb)\(\s*[\d.]|hsla?\(\s*\d|\b(?:bg|text|border|ring|fill|stroke|from|via|to|outline|shadow|decoration)-(?:white|black|(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-\d+)(?:\/\d+)?/gi;
    const found = sourceFiles("src")
      // The dictation pill keeps its own shadows.
      .filter((file) => !file.endsWith(".css") && !file.endsWith("dictation-popup.tsx"))
      .flatMap((file) => [...read(file).matchAll(literal)].map((m) => `${file}: ${m[0]}`));
    // A scrim dims whatever is behind it, so it is black in any theme.
    expect(found).toEqual(["src/components/ui/dialog.tsx: bg-black/70"]);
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
