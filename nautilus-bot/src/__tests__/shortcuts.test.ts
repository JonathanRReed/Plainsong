import { describe, expect, it } from "vitest";
import {
  formatShortcutForDisplay,
  matchesShortcut,
  normalizeShortcut,
} from "@/lib/shortcuts";
import { formatNavShortcut } from "@/lib/nav-shortcuts";

describe("formatShortcutForDisplay", () => {
  it("uses the same macOS glyphs as the nav shortcuts", () => {
    expect(formatShortcutForDisplay("Alt+Space", true)).toBe("⌥ Space");
    expect(formatShortcutForDisplay("Cmd+Shift+Space", true)).toBe("⌘ ⇧ Space");
    expect(formatShortcutForDisplay("Control+Option+D", true)).toBe("⌃ ⌥ D");
    expect(formatShortcutForDisplay("Fn", true)).toBe("fn");
    expect(formatNavShortcut("dashboard", true)).toBe("⌘⇧H");
  });

  it("keeps words for the modifiers off macOS", () => {
    expect(formatShortcutForDisplay("Alt+Space", false)).toBe("Alt + Space");
    expect(formatShortcutForDisplay("Cmd+Shift+Space", false)).toBe("Cmd + Shift + Space");
  });

  it.each([
    ["RightCommand", "Right Command"],
    ["RightOption", "Right Option"],
  ])("displays native modifier %s as %s", (shortcut, label) => {
    expect(formatShortcutForDisplay(shortcut, true)).toBe(label);
    expect(formatShortcutForDisplay(shortcut, false)).toBe(label);
    expect(formatShortcutForDisplay(formatShortcutForDisplay(shortcut, true), true)).toBe(label);
    expect(formatShortcutForDisplay(formatShortcutForDisplay(shortcut, false), false)).toBe(label);
    expect(normalizeShortcut(shortcut)).toBe(
      shortcut.charAt(0).toUpperCase() + shortcut.slice(1).toLowerCase(),
    );
  });

  it("reads an already formatted label back without mangling it", () => {
    expect(normalizeShortcut("⌘ ⇧ Space")).toBe("Cmd+Shift+Space");
    expect(normalizeShortcut("⌥Space")).toBe("Alt+Space");
    expect(normalizeShortcut("Cmd + Shift + J")).toBe("Cmd+Shift+J");
    expect(formatShortcutForDisplay(formatShortcutForDisplay("Alt+Space", true), true)).toBe(
      "⌥ Space",
    );
  });
});

describe("matchesShortcut", () => {
  const press = (init: KeyboardEventInit) => new KeyboardEvent("keydown", init);

  it("matches an Option letter by its physical key, not the composed character", () => {
    expect(matchesShortcut(press({ altKey: true, key: "∂", code: "KeyD" }), "Alt+D")).toBe(true);
    expect(matchesShortcut(press({ altKey: true, key: "ƒ", code: "KeyF" }), "Alt+D")).toBe(false);
    expect(matchesShortcut(press({ metaKey: true, key: "j", code: "KeyJ" }), "Cmd+J")).toBe(true);
  });
});
