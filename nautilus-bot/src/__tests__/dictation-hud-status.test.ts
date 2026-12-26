import { describe, expect, it } from "vitest";
import { describePillStatus, shortErrorLabel } from "@/lib/dictation-hud-status";

const done = (outcome: string | null, message: string | null = null) =>
  describePillStatus({ phase: "done", stage: "transcribing", outcome, message });

describe("dictation pill status", () => {
  it("says a long-running stage is still working, and keeps the bar", () => {
    const slow = describePillStatus({ phase: "transcribing", stage: "polishing", outcome: null, message: null, slow: true });
    expect(slow.label).toBe("Still working");
    expect(slow.detail).toBe("Taking longer than usual. Still processing your dictation.");
    expect(slow.showBar).toBe(true);
    // A slow flag outside processing changes nothing.
    expect(describePillStatus({ phase: "recording", stage: "transcribing", outcome: null, message: null, slow: true }).label).toBe("Listening");
  });

  it("says the model is being prepared on a first-use compile, even past the expected time", () => {
    for (const slow of [false, true]) {
      const preparing = describePillStatus({
        phase: "transcribing",
        stage: "transcribing",
        outcome: null,
        message: null,
        slow,
        preparingModel: true,
      });
      expect(preparing.label).toBe("Preparing model");
      expect(preparing.detail).toBe("Preparing the speech model for this Mac. This happens once.");
      expect(preparing.showBar).toBe(true);
    }
    // Once the AI pass starts, or delivery, the flag no longer applies.
    expect(
      describePillStatus({ phase: "transcribing", stage: "polishing", outcome: null, message: null, preparingModel: true }).label,
    ).toBe("Polishing");
    expect(
      describePillStatus({ phase: "error", stage: "transcribing", outcome: null, message: "x", preparingModel: true }).label,
    ).not.toBe("Preparing model");
  });

  it("names a download Parakeet waits for, not a missing model", () => {
    // `NEEDED_DOWNLOAD_*` in transcribe_cpp.rs, as dictation_session.rs wraps them.
    expect(
      shortErrorLabel(
        "Couldn't transcribe with Parakeet v3. Parakeet is downloading a file it needs on this Mac. Dictation will be ready when it finishes; see Settings > Models.",
      ),
    ).toBe("Downloading");
    expect(
      shortErrorLabel(
        "Couldn't transcribe with Parakeet v3. Parakeet couldn't download a file it needs on this Mac. Check your connection; Plainsong will try again.",
      ),
    ).toBe("Download failed");
  });

  it("turns an error message into a short cause", () => {
    expect(shortErrorLabel("No microphone available. Please connect a microphone and grant permission.")).toBe("No mic");
    expect(shortErrorLabel("No microphone input device available")).toBe("No mic");
    expect(shortErrorLabel("No microphone found")).toBe("No mic");
    expect(shortErrorLabel("No microphone samples were received.")).toBe("Mic error");
    expect(shortErrorLabel("Microphone access is off. Turn it on in System Settings.")).toBe("Mic blocked");
    expect(shortErrorLabel("Plainsong needs Accessibility access to insert text.")).toBe("Accessibility");
    expect(shortErrorLabel("No OpenAI API key is set.")).toBe("Needs API key");
    expect(shortErrorLabel("Parakeet is not downloaded yet.")).toBe("Model missing");
    expect(shortErrorLabel("Cannot start dictation while a meeting recording is active")).toBe("Meeting recording");
    expect(shortErrorLabel("Something unexpected")).toBe("Didn't finish");
    expect(shortErrorLabel(null)).toBe("Didn't finish");
  });
});

describe("dictation pill status during a meeting", () => {
  const recording = (meetingAside?: boolean) =>
    describePillStatus({ phase: "recording", stage: "transcribing", outcome: null, message: null, meetingAside });

  it("says an aside is dictating during a meeting and keeps the reminder in its detail", () => {
    const aside = recording(true);
    expect(aside.label).toBe("Dictating during a meeting");
    expect(aside.tone).toBe("live");
    expect(aside.detail).toBe("Your call can still hear you. Mute the call if this is private.");
  });

  it("only changes the live label: processing and outcomes read the same", () => {
    const processing = (meetingAside: boolean) =>
      describePillStatus({ phase: "transcribing", stage: "transcribing", outcome: null, message: null, meetingAside });
    expect(processing(true)).toEqual(processing(false));
    expect(
      describePillStatus({ phase: "done", stage: "transcribing", outcome: "pasted", message: null, meetingAside: true }),
    ).toEqual(done("pasted"));
  });

  it("names each refusal a meeting can cause", () => {
    expect(shortErrorLabel("A meeting is recording. Stop it to dictate.")).toBe("Meeting recording");
    expect(
      shortErrorLabel("Hands-free dictation pauses while a meeting records. Use the dictation shortcut instead."),
    ).toBe("Meeting recording");
    expect(shortErrorLabel("The meeting is still saving. Dictate again in a moment.")).toBe("Meeting saving");
    expect(
      shortErrorLabel("The meeting started or stopped while dictation was starting. Try again."),
    ).toBe("Meeting changed");
  });
});
