import { describe, expect, it } from "vitest";
import { dictationSoundForTransition } from "../../electron/dictation-sounds";

describe("dictation sounds", () => {
  it("ticks once when the first captured sample arrives", () => {
    expect(dictationSoundForTransition("primed", "recording", undefined, true)).toBe("start");
    expect(dictationSoundForTransition("recording", "recording", undefined, true)).toBeNull();
    // A recording event that does not say audio is arriving stays quiet.
    expect(dictationSoundForTransition("primed", "recording", undefined, false)).toBeNull();
    expect(dictationSoundForTransition("primed", "recording", undefined)).toBeNull();
  });

  it("sounds a failure, and stays quiet on the way back to idle", () => {
    expect(dictationSoundForTransition("transcribing", "error", undefined)).toBe("error");
    expect(dictationSoundForTransition("done", "idle", undefined)).toBeNull();
    expect(dictationSoundForTransition("recording", "stopping", undefined)).toBeNull();
  });
});
