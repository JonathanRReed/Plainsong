import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const dictationEvents = vi.hoisted(() => ({
  listeners: new Map<string, (event: { payload: Record<string, unknown> }) => void>(),
  snapshot: { phase: "idle", startedAtMs: 0 },
}));

const overlayState = {
  phase: "recording",
  recordingId: "meeting-1",
  startedAtMs: 0,
  systemAudioActive: true,
};

vi.mock("@/lib/electron", () => ({
  invoke: vi.fn(async (command: string) =>
    command === "get_recording_overlay_state" ? overlayState : command === "get_dictation_overlay_state" ? dictationEvents.snapshot : { phase: "idle" },
  ),
  listen: vi.fn(async (name: string, listener: (event: { payload: Record<string, unknown> }) => void) => {
    dictationEvents.listeners.set(name, listener);
    return () => { dictationEvents.listeners.delete(name); };
  }),
}));

import {
  RecordingDurationText,
  RecordingProvider,
} from "@/hooks/use-recording";

describe("RecordingProvider", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
    overlayState.phase = "recording";
    overlayState.startedAtMs = Date.now();
    dictationEvents.listeners.clear();
    dictationEvents.snapshot = { phase: "idle", startedAtMs: 0 };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts dictation time after primed without restarting for duplicate recording events", async () => {
    overlayState.phase = "idle";
    render(<RecordingProvider><span data-testid="dictation-clock"><RecordingDurationText /></span></RecordingProvider>);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    const emit = (payload: Record<string, unknown>) => dictationEvents.listeners.get("dictation-state-changed")?.({ payload });
    await act(async () => { emit({ phase: "primed" }); });
    expect(screen.getByTestId("dictation-clock")).toHaveTextContent("00:00");
    const start = Date.now() - 2_000;
    dictationEvents.snapshot = { phase: "recording", startedAtMs: start };
    await act(async () => { emit({ phase: "recording", startedAtMs: start }); });
    expect(screen.getByTestId("dictation-clock")).toHaveTextContent("00:02");
    await act(async () => { vi.advanceTimersByTime(3_000); });
    expect(screen.getByTestId("dictation-clock")).toHaveTextContent("00:05");
    await act(async () => { emit({ phase: "recording", startedAtMs: Date.now() }); });
    expect(screen.getByTestId("dictation-clock")).toHaveTextContent("00:05");
    await act(async () => { emit({ phase: "done" }); });
    expect(screen.getByTestId("dictation-clock")).toHaveTextContent("00:00");
  });

  it("recovers an unstarted dictation clock from the recording poll after primed", async () => {
    overlayState.phase = "idle";
    render(<RecordingProvider><span data-testid="recovered-clock"><RecordingDurationText /></span></RecordingProvider>);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    await act(async () => {
      dictationEvents.listeners.get("dictation-state-changed")?.({ payload: { phase: "primed" } });
    });
    dictationEvents.snapshot = { phase: "recording", startedAtMs: Date.now() - 2_000 };
    await act(async () => { vi.advanceTimersByTime(2_500); });
    expect(screen.getByTestId("recovered-clock")).toHaveTextContent("00:04");
  });
});
