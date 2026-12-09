// jsdom has no layout, so this reads the sizes the pill actually sets (inline
// styles and the handful of utility classes it uses) and adds them up the way
// the flex row or column does.
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DictationPopup } from "@/components/popups/dictation-popup";

const mocks = vi.hoisted(() => ({
  listeners: new Map<string, (event: { payload: any }) => void>(),
  ui: {} as Record<string, string>,
  level: { value: 0.2 },
  setSize: vi.fn(async (_size: { width: number; height: number }) => {}),
}));

vi.mock("@/lib/electron", () => ({
  invoke: vi.fn(async (command: string) =>
    command === "__overlay_placement__" ? { displayMode: "minimal" } : null),
  listen: vi.fn(async (name: string, handler: (event: { payload: any }) => void) => {
    mocks.listeners.set(name, handler);
    return () => mocks.listeners.delete(name);
  }),
  getCurrentWindow: () => ({ setSize: mocks.setSize }),
  LogicalSize: class {
    constructor(public width: number, public height: number) {}
  },
}));
vi.mock("@/lib/backend/settings", () => ({
  getSettings: vi.fn(async () => ({
    transcription: {},
    ui: mocks.ui,
    shortcuts: { repasteLastDictation: "Alt+Cmd+V" },
  })),
}));
vi.mock("@/lib/dictation-earcons", () => ({ playDictationEarcon: vi.fn(async () => true) }));
vi.mock("@/lib/backend/dictation", () => ({
  getDictationAudioLevel: vi.fn(async () => mocks.level.value),
  startDictation: vi.fn(async () => {}),
  stopDictation: vi.fn(async () => {}),
}));

// Advance widths in em of IBM Plex Sans 500, the pill's face, measured with
// CoreText from src/assets/fonts.
const SPACE_EM = 0.236;
const WORD_EM: Record<string, number> = {
  Starting: 3.646, mic: 1.656, Listening: 4.144, "Can't": 2.365, hear: 2.066, you: 1.649,
  Dictating: 4.116, during: 2.938, a: 0.549, meeting: 3.739, Meeting: 3.672,
  recording: 4.612, Transcribing: 5.662, Not: 1.638, inserted: 3.788, "inserted,": 4.076,
  secure: 3.07, field: 2.033, Check: 2.826, the: 1.499, app: 1.733, Inserted: 3.936,
  Details: 3.195, Paste: 2.566, here: 2.067, Copy: 2.294, for: 1.45, Slack: 2.55,
  MacBook: 4.6, "⌥": 0.95, "⌘": 0.95, V: 0.65, to: 0.922, paste: 2.543, later: 2.13,
};

function textEm(text: string): number {
  return text.split(" ").reduce((total, word, index) => {
    const width = WORD_EM[word];
    if (width === undefined) throw new Error(`No measured width for "${word}"`);
    return total + width + (index > 0 ? SPACE_EM : 0);
  }, 0);
}

function wrappedLines(text: string, fontPx: number, maxPx: number): number {
  let lines = 1;
  let used = 0;
  for (const word of text.split(" ")) {
    const width = textEm(word) * fontPx;
    expect(width, `"${word}" fits ${maxPx}px`).toBeLessThanOrEqual(maxPx);
    const next = used === 0 ? width : used + SPACE_EM * fontPx + width;
    if (next > maxPx) {
      lines += 1;
      used = width;
    } else {
      used = next;
    }
  }
  return lines;
}

const has = (element: Element, name: string) => element.classList.contains(name);

function fontPx(element: HTMLElement, card: HTMLElement): number {
  for (let node: HTMLElement | null = element; node && node !== card; node = node.parentElement) {
    if (node.style.fontSize) return parseFloat(node.style.fontSize);
    const arbitrary = node.className.match(/(?:^| )text-\[(\d+)px\]/);
    if (arbitrary) return Number(arbitrary[1]);
    if (has(node, "text-sm")) return 14;
    if (has(node, "text-xs")) return 12;
  }
  throw new Error(`No font size for "${element.textContent}"`);
}

const clampLines = (element: Element) =>
  has(element, "truncate") ? 1 : has(element, "line-clamp-3") ? 3 : has(element, "line-clamp-2") ? 2 : 99;

const lineHeight = (element: HTMLElement, card: HTMLElement) =>
  fontPx(element, card) * (has(element, "leading-tight") ? 1.25 : 20 / 14);

const buttonHeight = (button: HTMLElement) =>
  parseFloat(button.style.height || button.style.minHeight);

function textButtonWidth(button: HTMLElement, card: HTMLElement): number {
  const padding = has(button, "px-3") ? 24 : 16;
  return textEm(button.textContent!) * fontPx(button, card) + padding + 2;
}

const textLeaves = (root: HTMLElement) =>
  [root, ...root.querySelectorAll<HTMLElement>("*")].filter((element) =>
    [...element.childNodes].some((node) => node.nodeType === 3 && node.textContent!.trim()));

function expectFloors(card: HTMLElement) {
  const zoom = Number(card.style.zoom);
  for (const element of textLeaves(card)) {
    expect(fontPx(element, card) * zoom, `text "${element.textContent}"`).toBeGreaterThanOrEqual(12 - 1e-9);
  }
  for (const button of card.querySelectorAll<HTMLElement>("button")) {
    const name = button.getAttribute("aria-label") ?? button.textContent;
    expect(buttonHeight(button) * zoom, `button "${name}"`).toBeGreaterThanOrEqual(32 - 1e-9);
  }
}

function expectContentFits(card: HTMLElement) {
  const upright = card.dataset.dock !== "bottom";
  const width = parseFloat(card.style.width);
  const height = parseFloat(card.style.height);
  const gap = has(card, "gap-2") ? 8 : 10;
  const children = [...card.children] as HTMLElement[];
  const gaps = gap * (children.length - 1);
  const across = width - 2 - (upright ? (has(card, "px-2") ? 16 : 8) : 18);
  let along = gaps + (upright ? 16 + 6 + 2 : 18 + 2);
  let status: HTMLElement | null = null;

  for (const child of children) {
    if (has(child, "neume")) {
      along += 8;
    } else if (child.tagName === "BUTTON") {
      const icon = Boolean(child.style.width);
      if (!icon) expect(textButtonWidth(child, card)).toBeLessThanOrEqual(upright ? across : width);
      if (icon) expect(parseFloat(child.style.width)).toBeLessThanOrEqual(upright ? across : width);
      along += upright
        ? buttonHeight(child)
        : icon ? parseFloat(child.style.width) : textButtonWidth(child, card);
      if (!upright) expect(buttonHeight(child)).toBeLessThanOrEqual(height - 2);
    } else if (textLeaves(child).length === 0) {
      along += upright ? (has(child, "h-8") ? 32 : 48) : has(child, "w-8") ? 32 : 64;
    } else {
      status = child;
    }
  }

  expect(status).not.toBeNull();
  const lines = textLeaves(status!);
  if (upright) {
    for (const line of lines) {
      const needed = wrappedLines(line.textContent!, fontPx(line, card), across);
      // The shortcut hint is a courtesy and may end in an ellipsis.
      if (line === lines[0]) {
        expect(needed, `"${line.textContent}" lines`).toBeLessThanOrEqual(clampLines(line));
      }
      along += Math.min(needed, clampLines(line)) * lineHeight(line, card);
    }
    expect(along, `column of "${lines[0].textContent}"`).toBeLessThanOrEqual(height);
  } else {
    const slot = width - along;
    let stacked = 0;
    for (const line of lines) {
      const clamp = clampLines(line);
      // Chromium draws the label a few pixels wider than the advance widths
      // add up to, so a one-line state label needs headroom or it truncates.
      if (line === lines[0] && clamp === 1) {
        expect(textEm(line.textContent!) * fontPx(line, card), `"${line.textContent}" headroom`)
          .toBeLessThanOrEqual(slot - 6);
      }
      const needed = wrappedLines(line.textContent!, fontPx(line, card), slot);
      expect(needed, `"${line.textContent}" in ${slot}px`).toBeLessThanOrEqual(clamp);
      stacked += needed * lineHeight(line, card);
    }
    expect(stacked).toBeLessThanOrEqual(height - 2);
  }
}

// The window carries the pill plus a shadow margin: 16px along it, 12px across.
function expectWindowFits(card: HTMLElement) {
  const zoom = Number(card.style.zoom);
  const upright = card.dataset.dock !== "bottom";
  const window = mocks.setSize.mock.calls.at(-1)![0];
  expect(window.width + 1).toBeGreaterThanOrEqual((parseFloat(card.style.width) + (upright ? 24 : 32)) * zoom);
  expect(window.height + 1).toBeGreaterThanOrEqual((parseFloat(card.style.height) + (upright ? 32 : 24)) * zoom);
}

// IBM Plex Mono advances 0.6em, plus the rubric's 0.14em tracking.
const rubricPx = (text: string, fontSize: number) => text.length * fontSize * 0.74;

const send = (payload: Record<string, unknown>) =>
  act(async () => {
    mocks.listeners.get("dictation-state-changed")?.({ payload });
  });

describe("dictation pill floors", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    mocks.level.value = 0.2;
  });

  const presets = [["small", 0.85], ["default", 1], ["large", 1.15], ["xlarge", 1.3]] as const;
  const cases = presets.flatMap(([size, zoom]) =>
    (["bottom", "left", "right"] as const).map((dock) => [size, dock, zoom] as const));

  it.each(cases)(
    "fits the next profile notice in the pill window: %s, %s",
    async (size, dock, zoom) => {
      mocks.ui = { dictationPillSize: size, dictationPillDock: dock };
      await act(async () => { render(<DictationPopup />); });
      await act(async () => {
        mocks.listeners.get("dictation-mode-cycled")?.({ payload: { label: "Meeting Follow-up" } });
      });

      const card = document.querySelector("[data-hud-card]") as HTMLElement;
      await waitFor(() => expect(card.style.zoom).toBe(String(zoom)));
      expectWindowFits(card);
      expectFloors(card);

      const width = parseFloat(card.style.width);
      const rubric = screen.getByText("Next profile");
      const name = screen.getByText("Meeting Follow-up");
      if (dock === "bottom") {
        expect(parseFloat(card.style.height)).toBeLessThanOrEqual(48);
        const slot = width - 2 - 28 - 8 - 16 - rubricPx("Next profile", fontPx(rubric, card));
        expect(textEm("Meeting") * fontPx(name, card) * 2.3).toBeLessThanOrEqual(slot);
        expect(has(name, "truncate")).toBe(true);
      } else {
        for (const word of ["Next", "profile"]) {
          expect(rubricPx(word, fontPx(rubric, card))).toBeLessThanOrEqual(width - 10);
        }
        expect(textEm("Meeting") * fontPx(name, card)).toBeLessThanOrEqual(width - 10);
      }
    },
  );

  it.each(cases)(
    "keeps text, buttons and window large enough: %s, %s",
    async (size, dock, zoom) => {
      vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
      mocks.ui = { dictationPillSize: size, dictationPillDock: dock };
      // The first aside ever opens the details card with its reminder.
      localStorage.setItem("plainsong_meeting_aside_notice_seen", "true");
      await act(async () => { render(<DictationPopup />); });

      const check = (label: string) => {
        const card = document.querySelector("[data-hud-card]") as HTMLElement;
        expect(card.style.zoom).toBe(String(zoom));
        expect(screen.getByTestId("dictation-hud-status")).toHaveTextContent(label);
        expectFloors(card);
        expectContentFits(card);
        expectWindowFits(card);
      };

      await send({ phase: "preparing", sessionId: 1 });
      await waitFor(() => expect(
        (document.querySelector("[data-hud-card]") as HTMLElement).style.zoom).toBe(String(zoom)));
      check("Starting");
      await send({ phase: "primed", sessionId: 1 });
      check("Starting mic");
      await send({ phase: "recording", sessionId: 1, targetApp: "Slack" });
      check("Listening");

      vi.useFakeTimers();
      mocks.level.value = 0;
      await send({ phase: "preparing", sessionId: 2 });
      await send({ phase: "recording", sessionId: 2, inputDevice: "MacBook mic" });
      await act(async () => { await vi.advanceTimersByTimeAsync(3300); });
      check("Can't hear you");
      vi.useRealTimers();
      mocks.level.value = 0.2;

      await send({ phase: "preparing", sessionId: 3 });
      await send({ phase: "recording", sessionId: 3, meetingAside: true });
      check("Dictating during a meeting");
      await send({ phase: "transcribing", sessionId: 3, meetingAside: false });
      check("Transcribing");

      const done = async (sessionId: number, outcome: string, actions: string[]) => {
        await send({ phase: "preparing", sessionId, meetingAside: false });
        await send({ phase: "done", sessionId, outcome, actions, preview: "Ship it." });
      };
      await done(4, "error", ["paste", "copy"]);
      check("Not inserted");
      await done(5, "secure_field", ["copy"]);
      check("Not inserted, secure field");
      await done(6, "paste_dispatched", ["copy"]);
      check("Check the app");
      await done(7, "pasted", []);
      check("Inserted");

      await send({ phase: "preparing", sessionId: 8 });
      await send({ phase: "error", sessionId: 8, message: "A meeting is recording." });
      check("Meeting recording");
    },
  );
});
