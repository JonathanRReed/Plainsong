import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DICTATION_NUMBER_MODE_IDS,
  customModeNumbersChoice,
  customModeNumbersValue,
  defaultNumbersAsDigits,
  numbersAsDigitsModeHint,
  resolveCustomModeNumbersAsDigits,
  resolveNumbersAsDigits,
} from "@/lib/dictation-numbers";

const SIDECAR_SETTINGS = join(
  __dirname,
  "..",
  "..",
  "rust-sidecar",
  "src",
  "settings.rs",
);

describe("numbers-as-digits defaults", () => {
  it("mirrors the sidecar's preset list and its default for Voice", () => {
    // The switch shown in Settings has to be the behavior the sidecar
    // applies; these two tables are the mirror.
    const source = readFileSync(SIDECAR_SETTINGS, "utf8");
    const list = source.match(
      /DICTATION_NUMBERS_AS_DIGITS_MODES: &\[&str\] =\s*&\[([^\]]*)\]/s,
    );
    expect(list).not.toBeNull();
    const rustModes = [...(list?.[1] ?? "").matchAll(/"([a-z_]+)"/g)].map(
      (match) => match[1],
    );
    expect(rustModes).toEqual([...DICTATION_NUMBER_MODE_IDS]);

    const defaults = source.match(
      /pub fn default_dictation_numbers_as_digits[\s\S]*?\n\}/,
    )?.[0];
    expect(defaults).toBeTruthy();
    for (const mode of DICTATION_NUMBER_MODE_IDS) {
      const listedAsTrue = mode === "voice"
        ? /DEFAULT_VOICE_NUMBERS_AS_DIGITS: bool = true/.test(source) &&
          /"voice" => DEFAULT_VOICE_NUMBERS_AS_DIGITS/.test(defaults ?? "")
        : new RegExp(`"${mode}"[^\\n]*=> true`).test(defaults ?? "");
      expect(listedAsTrue).toBe(defaultNumbersAsDigits(mode));
    }
  });

  it("uses the stored override when the user set one", () => {
    expect(resolveNumbersAsDigits("voice", { voice: true })).toBe(true);
    expect(resolveNumbersAsDigits("voice", { voice: false })).toBe(false);
    expect(resolveNumbersAsDigits("email", { email: false })).toBe(false);
    expect(resolveNumbersAsDigits("email", {})).toBe(true);
    expect(resolveNumbersAsDigits("email", undefined)).toBe(true);
    // An override for a different preset must not leak.
    expect(resolveNumbersAsDigits("voice", { email: true })).toBe(true);
  });

  it("lets a custom profile inherit its base style or override it", () => {
    expect(resolveCustomModeNumbersAsDigits(null, "voice", {})).toBe(true);
    expect(resolveCustomModeNumbersAsDigits(undefined, "email", {})).toBe(true);
    expect(resolveCustomModeNumbersAsDigits(true, "voice", {})).toBe(true);
    expect(resolveCustomModeNumbersAsDigits(null, "voice", { voice: false })).toBe(false);
    expect(resolveCustomModeNumbersAsDigits(false, "voice", {})).toBe(false);
    expect(resolveCustomModeNumbersAsDigits(false, "email", {})).toBe(false);
    // Inheritance follows the user's preset override, not just the default.
    expect(
      resolveCustomModeNumbersAsDigits(null, "voice", { voice: true }),
    ).toBe(true);
  });

  it("round-trips the custom-profile tri-state", () => {
    expect(customModeNumbersChoice(null)).toBe("inherit");
    expect(customModeNumbersChoice(undefined)).toBe("inherit");
    expect(customModeNumbersChoice(true)).toBe("on");
    expect(customModeNumbersChoice(false)).toBe("off");
    expect(customModeNumbersValue("inherit")).toBeNull();
    expect(customModeNumbersValue("on")).toBe(true);
    expect(customModeNumbersValue("off")).toBe(false);
  });
});

describe("numbers-as-digits settings copy", () => {
  it("explains the Voice prose rule", () => {
    for (const mode of DICTATION_NUMBER_MODE_IDS) {
      const hint = numbersAsDigitsModeHint(mode);
      expect(hint.startsWith(defaultNumbersAsDigits(mode) ? "On" : "Off")).toBe(
        true,
      );
    }
  });
});
