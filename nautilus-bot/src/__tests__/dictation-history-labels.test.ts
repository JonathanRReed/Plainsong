import { describe, expect, it } from "vitest";
import {
  historyPromptSourceLabel,
  INSERTION_MODE_LABELS,
  normalizeInsertionMode,
} from "@/lib/dictation-history-labels";

describe("dictation history labels", () => {
  it("coerces stored insertion modes onto the two behaviors that remain", () => {
    // Mirrors normalize_dictation_insertion_mode in the sidecar: only
    // clipboard_only ever behaved differently, so everything else — including
    // a settings file still carrying paste/inline — is the insert path.
    expect(normalizeInsertionMode("clipboard_only")).toBe("clipboard_only");
    expect(normalizeInsertionMode(" clipboard_only ")).toBe("clipboard_only");
    expect(normalizeInsertionMode("paste")).toBe("auto");
    expect(normalizeInsertionMode("inline")).toBe("auto");
    expect(normalizeInsertionMode("auto")).toBe("auto");
    expect(normalizeInsertionMode("")).toBe("auto");
    expect(normalizeInsertionMode(null)).toBe("auto");
    expect(normalizeInsertionMode(undefined)).toBe("auto");
    // Every result has to be a real key, or the label lookup renders nothing.
    expect(INSERTION_MODE_LABELS[normalizeInsertionMode("paste")]).toBe(
      "Insert at cursor",
    );
  });

  it("names prompt sources in user-facing history metadata", () => {
    expect(historyPromptSourceLabel(null)).toBe("Direct transcript");
    expect(historyPromptSourceLabel("command:quick_fix")).toBe(
      "Command: Quick Fix",
    );
    expect(historyPromptSourceLabel("dictation_command:quick_fix")).toBe(
      "Command: Quick Fix",
    );
    expect(historyPromptSourceLabel("mode:messages")).toBe(
      "Mode transform: Slack & Chat",
    );
    expect(historyPromptSourceLabel("mode_transform:meeting_follow_up")).toBe(
      "Mode transform: Meeting Follow-up",
    );
    expect(historyPromptSourceLabel("custom_mode_format:abc")).toBe(
      "Style-specific instructions",
    );
    expect(historyPromptSourceLabel("custom_dictation_format")).toBe(
      "Custom instructions",
    );
    expect(historyPromptSourceLabel("default_dictation_format")).toBe(
      "Standard instructions",
    );
    expect(historyPromptSourceLabel("raw_source")).toBe("raw_source");
  });
});
