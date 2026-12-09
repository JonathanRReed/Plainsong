import { describe, expect, it, vi } from "vitest";
import {
  createMeetingTranscriptionQuitGuard,
  meetingTranscriptionQuitPromptContent,
  type MeetingTranscriptionQuitChoice,
} from "../../electron/meeting-transcription-quit-guard";
import { createDictationQuitGuard } from "../../electron/dictation-quit-guard";
import { createMeetingQuitDraftCoordinator } from "../../electron/meeting-quit-drafts";
import {
  lifecycleEventForFinishedTranscription,
  nextActiveMeetingPhase,
  nextActiveMeetingRecordingId,
  type MeetingLifecyclePhase,
} from "../../electron/meeting-lifecycle";

async function settle() {
  for (let index = 0; index < 10; index += 1) await Promise.resolve();
}

/** Electron's before-quit, in main.ts order: dictation, meeting transcript, drafts and meeting stop. */
function app(choices: MeetingTranscriptionQuitChoice[], rendererFlushResults?: boolean[]) {
  const state = {
    meetingId: null as string | null,
    meetingPhase: null as string | null,
    shutdowns: 0,
    stops: 0,
    prompts: 0,
    timedOutPrompts: 0,
  };
  let quit: () => void = () => undefined;
  const dictation = createDictationQuitGuard({
    stop: async () => undefined,
    discard: async () => undefined,
    readText: async () => null,
    copyText: () => undefined,
    ask: async () => "wait",
    quit: () => quit(),
  });
  const transcription = createMeetingTranscriptionQuitGuard({
    ask: async (timedOut?: boolean) => {
      state.prompts += 1;
      if (timedOut) state.timedOutPrompts += 1;
      return choices.shift() ?? "wait";
    },
    quit: () => quit(),
  });
  const coordinator = createMeetingQuitDraftCoordinator({
    flushRendererDrafts: async () => rendererFlushResults?.shift() ?? true,
    onQuitCancelled: () => transcription.onQuitCancelled(),
    finalizeMeeting: async () => {
      // stop_recording: capture ends and transcription begins.
      state.stops += 1;
      setMeeting("processing");
      return { status: "confirmed" };
    },
    reissueQuit: () => quit(),
    setQuitPending: () => undefined,
    onFinalizationFailure: () => undefined,
  });
  const setMeeting = (phase: string | null) => {
    state.meetingPhase = phase;
    // As `nextActiveMeetingRecordingId` does: a finished meeting is no longer active.
    if (phase === null || ["ready", "error", "cancelled", "recoverable"].includes(phase)) state.meetingId = null;
    transcription.onMeetingPhase(state.meetingId ? phase : null);
  };
  quit = () => {
    if (!dictation.beforeQuit("idle")) return;
    if (!transcription.beforeQuit(state.meetingId ? state.meetingPhase : null)) return;
    if (!coordinator.beforeQuit({
      activeMeetingId: state.meetingPhase === "processing" ? null : state.meetingId,
      needsRendererFlush: rendererFlushResults !== undefined,
    })) return;
    state.shutdowns += 1;
  };
  return {
    state,
    quit: () => quit(),
    setMeeting,
    report: (recordingId: string, status: string) =>
      transcription.onRecordingStatus(recordingId, status),
    sidecarLost: () => transcription.onSidecarLost(),
  };
}

describe("meeting transcription quit guard", () => {
  it("holds a quit while the meeting transcribes, and Wait quits when the transcript is done", async () => {
    const { state, quit, setMeeting } = app(["wait"]);
    state.meetingId = "m1";
    setMeeting("processing");
    quit();
    await settle();
    expect(state.prompts).toBe(1);
    expect(state.shutdowns).toBe(0);
    setMeeting("ready");
    await settle();
    expect(state.shutdowns).toBe(1);
  });

  it("a quit during recording stops the meeting, then holds for its transcript", async () => {
    const { state, quit } = app(["quit"]);
    state.meetingId = "m1";
    state.meetingPhase = "recording";
    quit();
    await settle();
    expect(state.stops).toBe(1);
    expect(state.prompts).toBe(1);
    // "Quit and Transcribe Later": the saved audio is retried on next launch.
    expect(state.shutdowns).toBe(1);
  });

  it("never releases on its own while transcription runs", async () => {
    vi.useFakeTimers();
    try {
      const { state, quit, setMeeting } = app(["wait"]);
      state.meetingId = "m1";
      setMeeting("processing");
      quit();
      await settle();
      await vi.advanceTimersByTimeAsync(60 * 60_000);
      expect(state.shutdowns).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("offers an honest quit choice after waiting without a terminal status", async () => {
    vi.useFakeTimers();
    try {
      const { state, quit, report } = app(["wait", "quit"], [true]);
      report("old", "processing");
      quit();
      await settle();
      await vi.advanceTimersByTimeAsync(5 * 60_000);
      expect(state.timedOutPrompts).toBe(1);
      expect(state.prompts).toBe(2);
      expect(state.shutdowns).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("asks again when saving drafts cancelled an approved quit", async () => {
    const { state, quit, report } = app(["quit", "wait"], [false]);
    report("old", "processing");
    quit();
    await settle();
    expect(state.shutdowns).toBe(0);
    quit();
    await settle();
    expect(state.prompts).toBe(2);
    expect(state.shutdowns).toBe(0);
    report("old", "completed");
    await settle();
  });

  it("holds a quit for a retried transcription that is not the active meeting", async () => {
    const { state, quit, report } = app(["wait"]);
    report("old", "processing");
    quit();
    await settle();
    expect(state.prompts).toBe(1);
    expect(state.shutdowns).toBe(0);
    report("old", "completed");
    await settle();
    expect(state.shutdowns).toBe(1);
  });

  it("keeps waiting for a queued meeting after the live one is transcribed", async () => {
    const { state, quit, setMeeting, report } = app(["wait"]);
    report("queued", "processing");
    state.meetingId = "live";
    state.meetingPhase = "recording";
    // The live meeting is stopped first: the queued one waits for it.
    quit();
    await settle();
    expect(state.stops).toBe(1);
    expect(state.prompts).toBe(1);
    setMeeting("ready");
    await settle();
    expect(state.shutdowns).toBe(0);
    report("queued", "pending");
    await settle();
    expect(state.shutdowns).toBe(1);
  });

  it("forgets transcriptions that ended with the audio service", () => {
    const { state, quit, report, sidecarLost } = app([]);
    report("old", "processing");
    sidecarLost();
    quit();
    expect(state.prompts).toBe(0);
    expect(state.shutdowns).toBe(1);
  });

  it("lets a quit through when no meeting is transcribing", () => {
    const { state, quit } = app([]);
    quit();
    expect(state.prompts).toBe(0);
    expect(state.shutdowns).toBe(1);
  });

  it("says that the audio is kept and can be transcribed again", () => {
    const content = meetingTranscriptionQuitPromptContent();
    expect(content.buttons).toEqual(["Wait", "Quit and Transcribe Later"]);
    expect(content.choices).toEqual(["wait", "quit"]);
    expect(content.detail).toMatch(/audio is already saved/);
    expect(content.detail).toMatch(/Retry transcription/);
    const timedOut = meetingTranscriptionQuitPromptContent(true);
    expect(timedOut.buttons).toEqual(["Wait", "Quit and Transcribe Later"]);
    expect(timedOut.detail).toMatch(/could not confirm that transcription finished/);
  });
});

describe("a meeting that finishes transcribing while another owns the overlay", () => {
  it("stops counting as transcribing once its status says so", async () => {
    const quit = vi.fn();
    const guard = createMeetingTranscriptionQuitGuard({ ask: async () => "wait", quit });
    let activeId: string | null = "a";
    let activePhase: MeetingLifecyclePhase | null = "processing";
    // Import B owns the overlay now, so A's deferral arrives as a status only.
    for (const event of [{ phase: "processing" as const, recordingId: "b" }, { phase: "ready" as const, recordingId: "b" }]) {
      activeId = nextActiveMeetingRecordingId(activeId, event, activePhase);
      activePhase = nextActiveMeetingPhase(activePhase, activeId, event);
    }
    expect([activeId, activePhase]).toEqual(["a", "processing"]);
    expect(guard.beforeQuit(activePhase)).toBe(false);
    await settle();

    const finished = lifecycleEventForFinishedTranscription(activeId, activePhase, "a", "pending");
    expect(finished).toEqual({ phase: "recoverable", recordingId: "a" });
    activeId = nextActiveMeetingRecordingId(activeId, finished!, activePhase);
    activePhase = nextActiveMeetingPhase(activePhase, activeId, finished!);
    expect([activeId, activePhase]).toEqual([null, null]);
    guard.onMeetingPhase(activePhase);
    expect(quit).toHaveBeenCalledOnce();
  });

  it("leaves a capturing meeting and other meetings alone", () => {
    expect(lifecycleEventForFinishedTranscription("a", "recording", "a", "completed")).toBeNull();
    expect(lifecycleEventForFinishedTranscription("a", "processing", "b", "completed")).toBeNull();
    expect(lifecycleEventForFinishedTranscription("a", "processing", "a", "processing")).toBeNull();
    expect(lifecycleEventForFinishedTranscription("a", "processing", "a", "error")).toEqual({
      phase: "error",
      recordingId: "a",
    });
  });
});
