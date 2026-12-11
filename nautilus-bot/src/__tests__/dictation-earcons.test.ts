import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { playDictationEarcon } from "@/lib/dictation-earcons";

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  state: AudioContextState = "running";
  currentTime = 0;
  destination = {};
  close = vi.fn(async () => {
    this.state = "closed";
  });
  resume = vi.fn(async () => {
    this.state = "running";
  });

  constructor() {
    FakeAudioContext.instances.push(this);
  }

  createGain() {
    return {
      gain: {
        value: 1,
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
    };
  }

  createOscillator() {
    return {
      type: "sine",
      frequency: { setValueAtTime: vi.fn() },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    };
  }
}

describe("playDictationEarcon", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeAudioContext.instances = [];
    vi.stubGlobal("AudioContext", FakeAudioContext);
  });

  afterEach(() => {
    vi.runAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("closes the shared AudioContext after the earcon settles and recreates it on next use", async () => {
    expect(await playDictationEarcon("start")).toBe(true);
    expect(FakeAudioContext.instances).toHaveLength(1);
    const first = FakeAudioContext.instances[0];
    expect(first.close).not.toHaveBeenCalled();

    // A follow-up earcon before idle close reuses the context and resets the timer.
    vi.advanceTimersByTime(600);
    expect(await playDictationEarcon("success")).toBe(true);
    expect(FakeAudioContext.instances).toHaveLength(1);
    expect(first.close).not.toHaveBeenCalled();

    // After the idle window elapses, the context closes to free AudioService.
    vi.advanceTimersByTime(1500);
    expect(first.close).toHaveBeenCalledOnce();

    // A later dictation lazily allocates a fresh AudioContext.
    expect(await playDictationEarcon("error")).toBe(true);
    expect(FakeAudioContext.instances).toHaveLength(2);
  });
});
