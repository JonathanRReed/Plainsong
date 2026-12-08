/**
 * Keeps Plainsong open while a finished meeting is still being transcribed.
 *
 * A quit during a meeting's recording already stops it cleanly
 * (`meeting-quit-drafts.ts`), but the transcription that follows ran in the
 * sidecar and a quit simply ended it, with nothing said. Now the quit stays
 * cancelled while the active meeting is stopping or transcribing, or any other
 * meeting is queued or being re-transcribed, and the person quitting chooses:
 *
 * - Wait: Plainsong quits when the transcript is finished (or the meeting
 *   otherwise ends).
 * - Quit and Transcribe Later: Plainsong quits now. The meeting's audio is
 *   already saved; on the next launch the meeting is marked as interrupted
 *   and offers to transcribe the saved audio again (startup reconciliation in
 *   the sidecar, `reconcile_interrupted_recordings_for_sidecar`).
 *
 * An explicit choice to quit applies through draft saving and finalization.
 * If either cancels shutdown, the next quit asks again.
 */
export type MeetingTranscriptionQuitChoice = "wait" | "quit";

const TRANSCRIBING_PHASES = new Set(["stopping", "processing"]);
const CAPTURING_PHASES = new Set(["preparing", "recording"]);
const FINISHED_STATUSES = new Set(["completed", "pending", "error", "cancelled", "recording"]);
const WAIT_TIMEOUT_MS = 5 * 60_000;

export interface MeetingTranscriptionQuitGuardDeps {
  ask: (timedOut: boolean) => Promise<MeetingTranscriptionQuitChoice>;
  quit: () => void;
  log?: (message: string, details?: Record<string, unknown>) => void;
}

export function createMeetingTranscriptionQuitGuard(deps: MeetingTranscriptionQuitGuardDeps) {
  let phase: string | null = null;
  let asking = false;
  let waitTimer: ReturnType<typeof setTimeout> | undefined;
  let quitApproved = false;
  // Meetings other than the active one report only through their status.
  const transcribing = new Set<string>();

  const holdsQuit = (): boolean => {
    if (phase !== null && TRANSCRIBING_PHASES.has(phase)) return true;
    // A live capture is stopped first; queued meetings cannot finish before it.
    return transcribing.size > 0 && !(phase !== null && CAPTURING_PHASES.has(phase));
  };

  const clearWait = () => {
    clearTimeout(waitTimer);
    waitTimer = undefined;
  };

  const release = (reason: string) => {
    clearWait();
    deps.log?.("meeting transcription quit guard releasing quit", { reason });
    deps.quit();
  };

  const releaseIfDone = (reason: string) => {
    if (waitTimer !== undefined && !holdsQuit()) release(reason);
  };

  const ask = (timedOut: boolean) => {
    if (asking) return;
    clearWait();
    asking = true;
    void deps
      .ask(timedOut)
      .catch((error: unknown) => {
        deps.log?.("meeting transcription quit prompt failed; waiting", { error: String(error) });
        return "wait" as const;
      })
      .then((choice) => {
        asking = false;
        if (choice === "quit") {
          quitApproved = true;
          release("transcribe later");
        } else if (!holdsQuit()) {
          release(`meeting ${phase ?? "ended"} while asking`);
        } else {
          waitTimer = setTimeout(() => ask(true), WAIT_TIMEOUT_MS);
        }
      });
  };

  return {
    /**
     * `true` when this quit attempt may proceed. `meetingPhase` is the active
     * meeting's phase, or `null` when no meeting is active.
     */
    beforeQuit(meetingPhase: string | null): boolean {
      phase = meetingPhase;
      if (quitApproved) return true;
      if (!holdsQuit()) {
        clearWait();
        return true;
      }
      deps.log?.("meeting transcription quit guard holding quit", { phase: meetingPhase });
      ask(false);
      return false;
    },
    /** Feed the active meeting's phase (`null` once no meeting is active). */
    onMeetingPhase(meetingPhase: string | null): void {
      phase = meetingPhase;
      if (meetingPhase === "recording") quitApproved = false;
      releaseIfDone(`meeting ${meetingPhase ?? "ended"}`);
    },
    onQuitCancelled(): void {
      quitApproved = false;
    },
    onRecordingStatus(recordingId: string, status: string): void {
      if (status === "processing") transcribing.add(recordingId);
      else if (FINISHED_STATUSES.has(status)) transcribing.delete(recordingId);
      releaseIfDone(`meeting ${status}`);
    },
    /** The audio service took every transcription with it. */
    onSidecarLost(): void {
      transcribing.clear();
      releaseIfDone("audio service ended");
    },
  };
}

export function meetingTranscriptionQuitPromptContent(timedOut = false): {
  message: string;
  detail: string;
  buttons: string[];
  choices: MeetingTranscriptionQuitChoice[];
} {
  return {
    message: timedOut ? "Still waiting for meeting transcription" : "Quit while a meeting is being transcribed?",
    detail: timedOut
      ? "Plainsong could not confirm that transcription finished. Keep waiting, or quit and try again from saved audio when you reopen Plainsong."
      : "Plainsong is still turning your meeting into a transcript.\n\nWait finishes the transcript, then quits. Quit and Transcribe Later stops now; the meeting's audio is already saved, and when you open Plainsong again the meeting is marked as interrupted and Retry transcription is offered.",
    buttons: ["Wait", "Quit and Transcribe Later"],
    choices: ["wait", "quit"],
  };
}
