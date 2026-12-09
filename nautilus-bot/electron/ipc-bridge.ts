import { ipcMain, type IpcMainInvokeEvent } from "electron/main";
import { spawn, ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import {
  getCommandProgressEvent,
  getCommandTimeoutMs,
  getCommandWorkKey,
} from "./ipc-command-policy";
import { diagnosticLogBuffer } from "./diagnostic-log-buffer";
import { buildSidecarEnv } from "./sidecar-env";
import { trustedSenderFrameUrl } from "./trusted-sender";
import {
  isExpectedSidecarStdinClose,
  retryOnceAfterMicrophonePreparationTimeout,
  SIDECAR_SHUTDOWN_MESSAGE,
} from "./sidecar-recovery-policy";

// Aborted starts have two bounded cleanup stages of ten seconds, and native
// model warmup may need another 45 seconds to release provider globals.
export const SIDECAR_SHUTDOWN_GRACE_MS = 70_000;

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: string;
  method: string;
  params?: unknown;
}

interface JsonRpcResponse {
  jsonrpc: "2.0";
  id?: string | null;
  result?: unknown;
  error?: { message: string };
  method?: string;
  params?: { event: string; payload: unknown };
}

function isSidecarMessage(value: unknown): value is JsonRpcResponse {
  if (!value || typeof value !== "object" || !("jsonrpc" in value) || value.jsonrpc !== "2.0") return false;
  if ("id" in value && value.id !== null && typeof value.id !== "string") return false;
  if ("method" in value) {
    return value.method === "event" && "params" in value && value.params !== null &&
      typeof value.params === "object" && "event" in value.params &&
      typeof value.params.event === "string" && value.params.event.length > 0 && "payload" in value.params;
  }
  if (!("id" in value) || typeof value.id !== "string" || !value.id) return false;
  if ("error" in value) {
    return !("result" in value) && value.error !== null && typeof value.error === "object" &&
      "message" in value.error && typeof value.error.message === "string";
  }
  return "result" in value;
}

type PendingRequest = {
  command: string;
  args?: unknown;
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
  timeout: ReturnType<typeof setTimeout>;
  onTimeout: () => void;
};

type EventCallback = (eventName: string, payload: unknown) => void;
type WindowCommandCallback = (command: string, payload: unknown) => void;
type CommandResolvedCallback = (command: string, args: unknown, result: unknown) => void;
type TerminatedCallback = (reason: string) => void;
type LifecycleCallback = () => void;

/**
 * Marks a meeting-start error as carrying a typed code (see
 * `fail_meeting_start` in rust-sidecar/src/lib.rs).
 *
 * JSON-RPC's error object carries only a message, so the sidecar prefixes the
 * typed code onto it and the bridge lifts it back off here. The renderer reads
 * `error.code` and no longer has to match on the prose to tell a permission
 * refusal from a missing device.
 */
const MEETING_START_FAILURE_PREFIX = "MEETING_START_FAILED:";

export type SidecarError = Error & { code?: string };

export function sidecarError(rawMessage: string): SidecarError {
  if (!rawMessage.startsWith(MEETING_START_FAILURE_PREFIX)) {
    return new Error(rawMessage);
  }
  const remainder = rawMessage.slice(MEETING_START_FAILURE_PREFIX.length);
  const separator = remainder.indexOf(":");
  if (separator <= 0) {
    return new Error(rawMessage);
  }
  // The human-readable message is what the user sees; the code is what the UI
  // branches on.
  const error: SidecarError = new Error(remainder.slice(separator + 1));
  error.code = remainder.slice(0, separator);
  return error;
}

/**
 * Why the sidecar stopped, as a value the renderer can branch on.
 *
 * - `crash`: the process exited on its own, without being signalled.
 * - `killed`: something outside this bridge signalled it.
 * - `spawn_failed`: it never started.
 * - `unresponsive`: a health check or microphone startup timed out.
 *
 * The renderer previously received only the human-readable string and had to
 * match on its wording to tell these apart, which broke silently whenever a
 * message was reworded. The string still travels alongside, as `message`.
 */
export type SidecarTerminationReason =
  | "crash"
  | "credential_required"
  | "killed"
  | "spawn_failed"
  | "unresponsive";
export type SidecarRuntimeStatus = Readonly<{
  ready: boolean;
  reason?: SidecarTerminationReason;
  message?: string;
}>;
type SenderValidator = (senderUrl: string) => boolean;
type LocalCommandResult = { handled: boolean; result?: unknown };
type LocalCommandCallback = (
  event: IpcMainInvokeEvent,
  command: string,
  args: unknown
) => Promise<LocalCommandResult> | LocalCommandResult;

// Renderer-initiated commands must be explicitly approved here.
const ALLOWED_RENDERER_COMMANDS = new Set<string>([
  "get_sidecar_runtime_status",
  "retry_sidecar_with_credential_access",
  "get_chatgpt_plan_status",
  "list_chatgpt_plan_models",
  "chatgpt_get_status",
  "chatgpt_refresh",
  "chatgpt_connect",
  "chatgpt_select_account",
  "chatgpt_sign_out",
  "chatgpt_cancel_connect",
  "__overlay_copy_text__",
  "__overlay_notes_focus__",
  "__overlay_placement__",
  "__overlay_set_display_mode__",
  "__window_hide__",
  "__window_set_ignore_mouse_events__",
  "__window_set_position__",
  "__window_set_size__",
  "__window_show__",
  "__window_start_drag__",
  "acknowledge_incomplete_transcript",
  "analyze_recording",
  "analyze_recordings",
  "apply_global_shortcuts_now",
  "approve_dictation_correction_suggestion",
  "undo_dictation_correction_approval",
  "ask_memory",
  "benchmark_asr_providers_bytes",
  "begin_meeting_capture",
  "begin_calendar_meeting_capture",
  "cancel_analysis_run",
  "cancel_apple_speech_language_install",
  "cancel_meeting_notes_wait",
  "capture_selected_text_for_playback",
  "check_for_updates",
  "create_support_bundle",
  "check_system_audio_availability",
  "clear_provider_secret",
  "clear_dictation_draft",
  "create_backup_default",
  "create_dictation_dictionary_entry",
  "create_dictation_snippet",
  "create_project",
  "create_settings_backup_default",
  "delete_dictation_command_preset",
  "delete_dictation_dictionary_entry",
  "delete_bundled_cleanup_model",
  "delete_dictation_snippet",
  "accept_embedding_model_terms",
  "cancel_embedding_model_download",
  "delete_embedding_model",
  "delete_live_preview_engine_model",
  "delete_model",
  "delete_project",
  "delete_recording",
  "delete_transcript_segments",
  "dismiss_detected_call",
  "dismiss_dictation_overlay",
  "dismiss_recording_overlay",
  "download_asr_models",
  "download_bundled_cleanup_model",
  "download_diarization_model",
  "download_embedding_model",
  "download_live_preview_engine_model",
  "download_platform_assets",
  "download_silero_vad_model",
  "download_whisper_model",
  "install_ollama_model",
  "edit_transcript_speaker_turn",
  "end_meeting_capture",
  "export_backup_archive",
  "export_dictation_dictionary_csv",
  "export_recording",
  "export_recording_v2",
  "export_with_template",
  "extract_action_items",
  "extract_action_items_grounded",
  "force_stop_dictation",
  "discard_dictation",
  "undo_discarded_dictation",
  "get_pending_dictation_recovery",
  "recover_pending_dictation",
  "discard_pending_dictation_recovery",
  "forget_all_remembered_voices",
  "forget_remembered_voice",
  "get_apple_language_model_availability",
  "get_asr_provider_inventory",
  "get_asr_provider_model",
  "get_asr_provider_model_options",
  "get_asr_providers",
  "get_asr_runtime_diagnostics",
  "get_speech_model_download_notice",
  "get_audit_log",
  "get_available_space",
  "get_backup_config",
  "get_backup_setup_report",
  "get_bundled_cleanup_model_status",
  "get_native_text_model_status",
  "download_native_text_model",
  "cancel_native_text_model_download",
  "delete_native_text_model",
  "get_calendar_snapshot",
  "get_contacts_access_status",
  "get_cli_tool_status",
  "get_default_asr_provider",
  "get_diarization_model_plan",
  "get_dictation_audio_level",
  "get_dictation_edit",
  "get_dictation_history_details",
  "get_dictation_insights",
  "get_dictation_overlay_state",
  "hold_dictation_overlay_review",
  "release_dictation_overlay_review",
  "get_dictation_shortcut_capability_status",
  "get_embedding_status",
  "get_live_preview_engine_status",
  "get_loopback_device_name",
  "get_meeting_call_status",
  "get_meeting_action_completion",
  "get_system_audio_capability",
  "get_meeting_chat_messages",
  "get_meeting_consent_notice_status",
  "get_meeting_source_levels",
  "get_meeting_transcript_details",
  "get_ollama_status",
  "get_local_text_runtime_health",
  "get_curated_ollama_model_catalog",
  "list_ollama_model_catalog",
  "get_permission_diagnostics",
  "get_projects",
  "get_recent_dictation_results",
  "get_recording",
  "get_recording_overlay_state",
  "dismiss_meeting_microphone_warning",
  "get_recording_waveform",
  "get_recordings",
  "get_relationship_memory",
  "get_security_status",
  "get_settings",
  "get_shortcut_conflicts",
  "get_speakers",
  "get_transcript",
  "get_update_channel",
  "get_update_status",
  "get_waveform_data",
  "has_provider_secret",
  "import_dictation_dictionary_csv",
  "install_apple_speech_language",
  "install_cli_tool",
  "install_update",
  "is_diarization_model_available",
  "is_silero_vad_model_downloaded",
  "learn_dictation_correction",
  "list_anthropic_models",
  "list_asr_benchmarks",
  "list_audio_input_devices",
  "list_backups",
  "list_deepseek_models",
  "list_diarization_models",
  "list_dictation_command_presets",
  "list_dictation_correction_suggestions",
  "list_dictation_dictionary_entries",
  "list_dictation_drafts",
  "list_dictation_snippets",
  "list_downloaded_models",
  "list_elevenlabs_asr_models",
  "list_export_templates",
  "list_gemini_models",
  "list_meeting_followups",
  "list_ollama_cloud_models",
  "list_ollama_models",
  "cancel_ollama_model_install",
  "list_openai_asr_models",
  "list_openai_models",
  "list_remembered_voices",
  "lock_vault",
  "migrate_to_encrypted_storage",
  "open_export_path",
  "open_installed_nautilus_app",
  "open_main_window",
  "open_main_window_to",
  "open_calendar_privacy_settings",
  "open_permission_settings",
  "open_recording_audio",
  "pause_meeting_capture",
  "prepare_meeting_brief",
  "preview_support_bundle",
  "prepare_recording_playback",
  "queue_dictation_correction_suggestion",
  "recopy_dictation_result",
  // Writes the install's first-run record. Sidecar-owned: the renderer names
  // the event, the sidecar stamps the clock, the version and the grants.
  "record_onboarding_state",
  "refresh_asr_runtime_probes",
  "reindex_embeddings",
  "reject_dictation_correction_suggestion",
  "release_recording_playback",
  "rename_recording",
  "rename_speaker",
  "repair_cursor_insert_permissions",
  "repair_local_model_cache",
  "repaste_dictation_result",
  "reprocess_dictation",
  "reprocess_dictation_text",
  "request_apple_speech_permission",
  "request_calendar_access",
  "request_contacts_access",
  "request_dictation_permissions",
  "register_capture_admission",
  "reset_app_state",
  "resume_meeting_capture",
  "restore_backup_default",
  "retranscribe_recording",
  "retry_meeting_analysis",
  "retry_meeting_auto_name",
  "reject_speaker_voice",
  "remember_speaker_voice",
  "revalidate_recording_audio",
  "run_diarization",
  "get_audio_storage_status",
  "get_recording_asides",
  "get_recording_aside_ranges",
  "delete_recording_aside",
  "export_recording_audio",
  "run_storage_retention_maintenance",
  "save_backup_config",
  "save_dictation_draft",
  "save_dictation_edit",
  "save_settings",
  "set_dictation_external_correction_learning",
  "set_saved_prompts",
  "search_dictation_history",
  "search_transcripts",
  "select_audio_file_to_import",
  "select_backup_location",
  "select_cloud_backup_location",
  "select_export_location",
  "get_note_publish_config",
  "save_note_publish_config",
  "get_note_publish_status",
  "retry_note_publish",
  "set_asr_provider_model",
  "set_default_asr_provider",
  "set_meeting_action_completed",
  "edit_meeting_action",
  "add_meeting_action",
  "delete_meeting_action",
  "set_provider_secret",
  "set_recording_source_type",
  "set_update_channel",
  "stage_saved_dictation_result",
  "start_dictation",
  "stop_dictation",
  "summarize_recording",
  "summarize_recording_grounded",
  "get_summary_regeneration_undo",
  "undo_summary_regeneration",
  "suggest_speaker_voices",
  "sync_backup_to_cloud",
  // The command palette's selected-text actions have always called this
  // (src/lib/backend.ts transformSelectedText); it was never on the allowlist,
  // so every one of them failed at the bridge.
  "transform_selected_text",
  "unlock_vault",
  "update_dictation_dictionary_entry",
  "update_dictation_snippet",
  "update_meeting_chat_messages",
  "update_recording_analysis",
  "update_recording_attendees",
  "update_recording_notes",
  "get_meeting_enhanced_note_draft",
  "save_meeting_enhanced_note_draft",
  "delete_meeting_enhanced_note_draft",
  "queue_meeting_note_recovery",
  "list_meeting_note_recovery",
  "update_recording_template",
  "upsert_dictation_command_preset",
  "verify_backup_cloud_connection",
  "verify_dictation_setup",
  "verify_meeting_setup",
  "test_system_audio_capture",
  "verify_system_audio_setup",
]);

const CAPTURE_START_COMMANDS = new Set(["start_dictation", "refresh_hands_free_input", "start_recording"]);
// The Rust fallback has no state locks and exercises the normal command dispatcher.
const SIDECAR_HEALTH_COMMAND = "get_update_status";

export function isRendererCommandAllowed(command: string): boolean {
  return ALLOWED_RENDERER_COMMANDS.has(command);
}


export class IpcBridge {
  private sidecarPath: string;
  private readonly spawnProcess: typeof spawn;
  private process: ChildProcess | null = null;
  private pending = new Map<string, PendingRequest>();
  private eventCallback: EventCallback | null = null;
  private windowCommandCallback: WindowCommandCallback | null = null;
  private commandResolvedCallback: CommandResolvedCallback | null = null;
  private localCommandCallback: LocalCommandCallback | null = null;
  private terminatedCallback: TerminatedCallback | null = null;
  /// Set when this bridge is deliberately killing a sidecar it judged
  /// unresponsive, so the resulting 'exit' is not misreported as a plain kill.
  private pendingTerminationReason: SidecarTerminationReason | null = null;
  private senderValidator: SenderValidator | null = null;
  private shuttingDown = false;
  private quitPending = false;
  private restartAttempts = 0;
  private restartTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly maxRestarts = 5;
  private readonly inFlightWorkKeys = new Set<string>();
  private sidecarHealthy = false;
  private spawnedCallback: LifecycleCallback | null = null;
  private firstResponseCallback: LifecycleCallback | null = null;
  private firstResponseSeen = false;
  private sidecarGeneration = 0;
  private runtimeStatus: SidecarRuntimeStatus = Object.freeze({ ready: false });
  private healthProbeProcess: ChildProcess | null = null;
  private repliesSeen = 0;
  private unresponsiveProcess: ChildProcess | null = null;

  constructor(
    sidecarPath: string,
    spawnProcess: typeof spawn = spawn,
    private readonly trustedStartupEnvironment: Readonly<Record<string, string>> = {},
    private readonly isCaptureActive = () => false,
  ) {
    this.sidecarPath = sidecarPath;
    this.spawnProcess = spawnProcess;
  }

  onEvent(cb: EventCallback): void {
    this.eventCallback = cb;
  }

  onWindowCommand(cb: WindowCommandCallback): void {
    this.windowCommandCallback = cb;
  }

  onCommandResolved(cb: CommandResolvedCallback): void {
    this.commandResolvedCallback = cb;
  }

  onLocalCommand(cb: LocalCommandCallback): void {
    this.localCommandCallback = cb;
  }

  /**
   * Decides whether an `invoke` may proceed based on the sender frame's URL.
   * Main owns renderer-origin trust, so it supplies the predicate; when none is
   * registered the bridge fails closed for frames that report a URL it cannot
   * confirm (see `isTrustedSender`).
   */
  onValidateSender(cb: SenderValidator): void {
    this.senderValidator = cb;
  }

  private isTrustedSender(event: IpcMainInvokeEvent): boolean {
    if (!this.senderValidator) {
      return true;
    }

    // Requires the TOP-LEVEL frame, not merely a frame whose URL passes the
    // predicate: a subframe carries the same preload and the same
    // `window.electronAPI`. See trusted-sender.ts.
    const frameUrl = trustedSenderFrameUrl(event);
    if (!frameUrl) {
      return false;
    }

    return this.senderValidator(frameUrl);
  }

  /**
   * Invoked whenever the sidecar process terminates (crash or failed start),
   * before any backoff restart completes. The restarted sidecar boots Idle, so
   * callers must reset any state mirrored from sidecar events (e.g. the cached
   * dictation phase) or they will act on a phase the sidecar no longer has.
   */
  onTerminated(cb: TerminatedCallback): void {
    this.terminatedCallback = cb;
  }

  onSpawned(cb: LifecycleCallback): void {
    this.spawnedCallback = cb;
  }

  onFirstResponse(cb: LifecycleCallback): void {
    this.firstResponseCallback = cb;
  }

  start(): void {
    this.spawnSidecar();
    this.registerIpcHandler();
  }

  getRuntimeStatus(): SidecarRuntimeStatus {
    return this.runtimeStatus;
  }

  canRetryAfterFailure(): boolean {
    const reason = this.runtimeStatus.reason;
    return !this.shuttingDown && !this.quitPending && reason !== undefined &&
      reason !== "credential_required" && (
        !this.process ||
        (this.process === this.unresponsiveProcess && !this.process.killed && this.pendingTerminationReason === null)
      );
  }

  /** True when Retry would signal a running process under a live dictation or meeting. */
  retryWouldEndCapture(): boolean {
    return this.process !== null && this.isCaptureActive();
  }

  retryAfterFailure(endCapture = false): boolean {
    if (!this.canRetryAfterFailure() || (this.retryWouldEndCapture() && !endCapture)) {
      return false;
    }
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    this.restartAttempts = 0;
    if (this.process) {
      return this.stopUnresponsiveSidecar(this.process);
    }
    this.spawnSidecar();
    return true;
  }

  retryWithCredentialAccess(): void {
    if (this.shuttingDown || this.quitPending) {
      throw new Error(SIDECAR_SHUTDOWN_MESSAGE);
    }
    if (this.runtimeStatus.reason !== "credential_required") {
      throw new Error("Sidecar is not in a credential-required state");
    }
    if (this.process) {
      throw new Error("Cannot retry while the sidecar is still running");
    }
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    this.restartAttempts = 0;
    this.spawnSidecar(true);
  }

  private spawnSidecar(startupCredentialAccess = false): void {
    this.firstResponseSeen = false;
    const generation = ++this.sidecarGeneration;
    let terminationHandled = false;
    let credentialRequired = false;
    let credentialUpgradeHandled = false;
    let startupStderrTail = "";
    console.log(`[sidecar] spawning: ${this.sidecarPath}`);

    const env = {
      ...buildSidecarEnv(process.env),
      ...this.trustedStartupEnvironment,
    };
    delete env.PLAINSONG_STARTUP_CREDENTIAL_ACCESS;
    if (startupCredentialAccess) {
      env.PLAINSONG_STARTUP_CREDENTIAL_ACCESS = "1";
    }
    this.process = this.spawnProcess(this.sidecarPath, [], {
      stdio: ["pipe", "pipe", "pipe"],
      env,
    });

    const rl = createInterface({ input: this.process.stdout! });

    rl.on("line", (line) => {
      if (terminationHandled || !line.trim()) return;
      try {
        const msg: unknown = JSON.parse(line);
        if (isSidecarMessage(msg)) this.handleSidecarMessage(msg, generation);
      } catch (e) {
        console.warn("[sidecar] unparseable stdout:", line, e);
      }
    });

    this.process.stderr!.on("data", (chunk: Buffer) => {
      const text = chunk.toString();
      process.stderr.write(`[sidecar] ${text}`);
      // Kept in memory only, for the support bundle the reader may ask for.
      // See electron/diagnostic-log-buffer.ts.
      diagnosticLogBuffer.record("sidecar", text);
      if (generation === this.sidecarGeneration && !this.firstResponseSeen) {
        const combinedStartupStderr = startupStderrTail + text;
        if (combinedStartupStderr.includes("[PLAINSONG_CREDENTIAL_REQUIRED]")) {
          credentialRequired = true;
        }
        startupStderrTail = combinedStartupStderr.slice(-8_192);
        if (
          credentialRequired &&
          !credentialUpgradeHandled &&
          !this.process &&
          (this.runtimeStatus.reason === "crash" ||
            this.runtimeStatus.reason === "killed")
        ) {
          credentialUpgradeHandled = true;
          this.handleSidecarTermination(
            "credential_required",
            "Sidecar startup requires credential access",
          );
        }
      }
    });

    this.process.stdin!.on("error", (error: NodeJS.ErrnoException) => {
      // A sidecar that accepted the shutdown RPC can close its read end before
      // Electron finishes dispatching the last renderer poll. Node emits that
      // EPIPE on the stream, outside the write call's try/catch. Consume the
      // expected close so a normal quit never reaches uncaughtException.
      if (isExpectedSidecarStdinClose(error)) {
        if (!this.shuttingDown) {
          console.warn(`[sidecar] stdin closed unexpectedly: ${error.code}`);
        }
        return;
      }
      console.error("[sidecar] stdin error:", error);
    });

    this.process.on("exit", (code, signal) => {
      if (generation !== this.sidecarGeneration || terminationHandled) return;
      terminationHandled = true;
      this.process = null;
      console.warn(`[sidecar] exited: code=${code} signal=${signal}`);
      // A recycle we initiated knows why it killed the process; anything else
      // is classified from how the process actually died. A signal means
      // something killed it, no signal means it went away on its own.
      const reason =
        this.pendingTerminationReason ??
        (credentialRequired ? "credential_required" : signal ? "killed" : "crash");
      this.pendingTerminationReason = null;
      this.handleSidecarTermination(
        reason,
        reason === "credential_required"
          ? "Sidecar startup requires credential access"
          : `Sidecar process exited (code=${code}, signal=${signal})`,
      );
    });

    this.process.on("error", (err) => {
      if (generation !== this.sidecarGeneration || terminationHandled) return;
      terminationHandled = true;
      this.process = null;
      console.error(`[sidecar] failed to start: path=${this.sidecarPath}`, err);
      this.pendingTerminationReason = null;
      this.handleSidecarTermination(
        credentialRequired ? "credential_required" : "spawn_failed",
        credentialRequired
          ? "Sidecar startup requires credential access"
          : `Sidecar process failed to start (${this.sidecarPath}): ${err.message}`,
      );
    });

    this.process.on("spawn", () => {
      if (terminationHandled || generation !== this.sidecarGeneration) return;
      console.log("[sidecar] connected");
      this.spawnedCallback?.();
      // Deliberately NOT resetting restartAttempts here. 'spawn' only means the
      // process was created, so a sidecar that starts and then immediately dies
      // reset the counter on every cycle and restarted forever. The counter is
      // cleared in handleSidecarMessage() on the first well-formed JSON-RPC
      // reply, which is the earliest evidence the sidecar is actually usable.
      const child = this.process;
      if (child && this.restartAttempts > 0 && !this.shuttingDown) {
        void this.requestSidecar("get_settings", {}, () => {
          if (!this.firstResponseSeen) this.markSidecarUnresponsive(child);
        }).catch((error) => {
          if (!this.shuttingDown) {
            console.warn(`[sidecar] replacement health probe failed: ${error}`);
          }
        });
      }
    });
  }

  // Shared termination path for both 'exit' and 'error': schedule a backoff
  // restart and reject all pending requests with a clear message.
  //
  // `reason` is the typed code the renderer branches on; `message` is the
  // human-readable string, kept alongside it. The renderer used to receive only
  // the string and had to match on its wording to tell a crash from a failed
  // spawn, which broke silently whenever the wording changed.
  //
  private handleSidecarTermination(
    reason: SidecarTerminationReason,
    message: string,
  ): void {
    this.sidecarHealthy = false;
    this.unresponsiveProcess = null;
    this.runtimeStatus = Object.freeze({
      ready: false,
      reason,
      message,
    });
    this.eventCallback?.("sidecar-runtime-changed", this.runtimeStatus);
    // A single dead process can emit both 'error' and 'exit'. Without this
    // guard each one schedules its own restart, so the pool of live sidecars
    // grows instead of being replaced.
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }

    this.scheduleRestart();
    const pendingCount = this.pending.size;
    for (const [, pending] of this.pending) {
      clearTimeout(pending.timeout);
      pending.reject(new Error(message));
    }
    this.pending.clear();
    if (pendingCount > 0) {
      console.warn(`[sidecar] rejected ${pendingCount} pending request(s): ${message}`);
    }
    this.terminatedCallback?.(message);
  }

  private scheduleRestart(): void {
    if (this.process || this.restartTimer || !this.canRetryAfterFailure()) {
      return;
    }
    if (this.restartAttempts >= this.maxRestarts) {
      console.error("[sidecar] max restarts reached, giving up");
      return;
    }
    const delay = Math.min(1000 * 2 ** this.restartAttempts, 30000);
    console.log(`[sidecar] restarting in ${delay}ms (attempt ${this.restartAttempts + 1}/${this.maxRestarts})`);
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null;
      if (!this.process && this.canRetryAfterFailure()) {
        this.restartAttempts++;
        this.spawnSidecar();
      }
    }, delay);
  }

  private handleSidecarMessage(msg: JsonRpcResponse, generation: number): void {
    if (generation !== this.sidecarGeneration) {
      return;
    }
    const answersPendingRequest = typeof msg.id === "string" && this.pending.has(msg.id);
    if (answersPendingRequest) this.repliesSeen += 1;
    if (!this.firstResponseSeen && answersPendingRequest) {
      this.firstResponseSeen = true;
      this.firstResponseCallback?.();
    }
    if (
      !this.sidecarHealthy && !this.pendingTerminationReason &&
      (this.runtimeStatus.reason !== "unresponsive" || answersPendingRequest)
    ) {
      this.sidecarHealthy = true;
      this.unresponsiveProcess = null;
      this.runtimeStatus = Object.freeze({ ready: true });
      this.eventCallback?.("sidecar-runtime-changed", this.runtimeStatus);
    }
    // A reply to our request earns back the restart budget. Startup events
    // alone do not show that the replacement can service commands.
    if (this.restartAttempts > 0 && answersPendingRequest) {
      console.log("[sidecar] healthy, clearing restart budget");
      this.restartAttempts = 0;
    }

    if (msg.method === "event" && msg.params) {
      const { event, payload } = msg.params;
      this.extendDeadlinesOnProgress(event);
      if (event.startsWith("window:")) {
        this.windowCommandCallback?.(event.replace("window:", ""), payload);
      } else {
        this.eventCallback?.(event, payload);
      }
      return;
    }

    if (msg.id !== null && msg.id !== undefined) {
      const pending = this.pending.get(msg.id);
      if (!pending) return;
      this.pending.delete(msg.id);
      clearTimeout(pending.timeout);
      if (msg.error) {
        pending.reject(sidecarError(msg.error.message));
      } else {
        pending.resolve(msg.result);
        this.commandResolvedCallback?.(pending.command, pending.args, msg.result);
      }
    }
  }

  private sendToSidecar(request: JsonRpcRequest): void {
    if (!this.process?.stdin?.writable) {
      throw new Error("Sidecar process stdin is not writable");
    }
    this.process.stdin.write(JSON.stringify(request) + "\n");
  }

  private armCommandTimeout(
    id: string,
    command: string,
    reject: (reason: unknown) => void,
    onTimeout: () => void,
  ): ReturnType<typeof setTimeout> {
    return setTimeout(() => {
      const pending = this.pending.get(id);
      if (pending) {
        this.pending.delete(id);
        try {
          this.sendToSidecar({
            jsonrpc: "2.0",
            id: randomUUID(),
            method: "$/cancelRequest",
            params: { id },
          });
        } catch {
          // The timeout still rejects even if the sidecar has already exited.
        }
        reject(new Error(`Command timed out after ${getCommandTimeoutMs(command)}ms: ${command}`));
        onTimeout();
      }
    }, getCommandTimeoutMs(command));
  }

  private extendDeadlinesOnProgress(event: string): void {
    for (const [id, pending] of this.pending) {
      if (getCommandProgressEvent(pending.command) === event) {
        clearTimeout(pending.timeout);
        pending.timeout = this.armCommandTimeout(id, pending.command, pending.reject, pending.onTimeout);
      }
    }
  }

  invokeSidecar(command: string, args?: unknown): Promise<unknown> {
    if (
      this.shuttingDown ||
      (this.quitPending && CAPTURE_START_COMMANDS.has(command))
    ) {
      return Promise.reject(new Error(SIDECAR_SHUTDOWN_MESSAGE));
    }
    if (this.runtimeStatus.reason === "credential_required" && !this.process) {
      return Promise.reject(
        new Error("Sidecar startup requires credential access before commands can run"),
      );
    }
    return this.requestSidecar(command, args, () => this.probeSidecarAfterTimeout());
  }

  private requestSidecar(command: string, args: unknown, onTimeout: () => void): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const id = randomUUID();
      const timeout = this.armCommandTimeout(id, command, reject, onTimeout);
      this.pending.set(id, { command, args, resolve, reject, timeout, onTimeout });
      try {
        this.sendToSidecar({ jsonrpc: "2.0", id, method: command, params: args ?? {} });
      } catch (e) {
        // Clear timeout before deleting to prevent race condition
        clearTimeout(timeout);
        this.pending.delete(id);
        reject(e);
      }
    });
  }

  private probeSidecarAfterTimeout(): void {
    const child = this.process;
    if (
      !child || !this.firstResponseSeen || !this.sidecarHealthy || this.healthProbeProcess === child ||
      this.shuttingDown || this.quitPending || this.pendingTerminationReason
    ) return;

    this.healthProbeProcess = child;
    const clearProbe = () => {
      if (this.healthProbeProcess === child) this.healthProbeProcess = null;
    };
    const repliesBeforeProbe = this.repliesSeen;
    void this.requestSidecar(SIDECAR_HEALTH_COMMAND, {}, () => {
      // A service that answered anything since the probe began is busy, not hung.
      if (this.repliesSeen === repliesBeforeProbe) this.markSidecarUnresponsive(child);
    }).then(clearProbe, clearProbe);
  }

  private markSidecarUnresponsive(child: ChildProcess): void {
    if (this.process !== child || this.shuttingDown || this.pendingTerminationReason) return;
    this.sidecarHealthy = false;
    this.unresponsiveProcess = child;
    this.runtimeStatus = Object.freeze({
      ready: false,
      reason: "unresponsive",
      message: "The audio service stopped responding.",
    });
    this.eventCallback?.("sidecar-runtime-changed", this.runtimeStatus);
  }

  async invoke(command: string, args?: unknown): Promise<unknown> {
    const workKey = getCommandWorkKey(command, args);
    if (workKey && this.inFlightWorkKeys.has(workKey)) {
      throw new Error(
        `SIDECAR_DUPLICATE: ${command} is already running for this target.`,
      );
    }
    if (workKey) this.inFlightWorkKeys.add(workKey);
    try {
      return await retryOnceAfterMicrophonePreparationTimeout(
        command,
        () => this.invokeSidecar(command, args),
        (remainingMs) =>
          this.recycleSidecarAfterFault(
            "microphone stream preparation timed out",
            remainingMs,
          ),
        undefined,
        () => !this.shuttingDown && !this.quitPending && !this.isCaptureActive() &&
          !Array.from(this.pending.values()).some(({ command }) => CAPTURE_START_COMMANDS.has(command)),
      );
    } finally {
      if (workKey) this.inFlightWorkKeys.delete(workKey);
    }
  }

  private waitForReplacementSidecar(
    previousProcess: ChildProcess,
    timeoutMs = 10_000,
  ): Promise<void> {
    const startedAt = Date.now();
    return new Promise((resolve, reject) => {
      const check = () => {
        if (this.shuttingDown) {
          reject(new Error(SIDECAR_SHUTDOWN_MESSAGE));
          return;
        }
        if (
          this.process &&
          this.process !== previousProcess &&
          this.process.stdin?.writable
        ) {
          resolve();
          return;
        }
        if (Date.now() - startedAt >= timeoutMs) {
          reject(new Error("Timed out waiting for the audio sidecar to restart"));
          return;
        }
        setTimeout(check, 25);
      };
      check();
    });
  }

  private async recycleSidecarAfterFault(
    reason: string,
    recoveryBudgetMs: number,
  ): Promise<void> {
    const sidecarProcess = this.process;
    if (!sidecarProcess || sidecarProcess.killed || this.pendingTerminationReason) {
      throw new Error("The audio sidecar is not available to restart");
    }
    console.warn(`[sidecar] recycling unhealthy process: ${reason}`);
    if (!this.stopUnresponsiveSidecar(sidecarProcess)) {
      throw new Error("Failed to stop the unhealthy audio sidecar");
    }
    await this.waitForReplacementSidecar(sidecarProcess, Math.max(1, Math.min(4_000, recoveryBudgetMs)));
  }

  private stopUnresponsiveSidecar(child: ChildProcess): boolean {
    this.pendingTerminationReason = "unresponsive";
    if (child.kill("SIGTERM")) return true;
    this.pendingTerminationReason = null;
    return false;
  }

  private registerIpcHandler(): void {
    ipcMain.handle("sidecar:invoke", async (event, command: unknown, args?: unknown) => {
      // The allowlist checks *what* is being asked for; this checks *who* is
      // asking. Without it any frame that ends up in a window with our preload
      // — including one loaded from an unexpected origin — reaches the sidecar.
      if (!this.isTrustedSender(event)) {
        console.warn("[security] rejected sidecar command from untrusted sender", {
          command,
          url: trustedSenderFrameUrl(event),
        });
        throw new Error("Renderer command rejected: untrusted sender");
      }

      if (typeof command !== "string") {
        throw new Error("Renderer command must be a string");
      }
      if (!isRendererCommandAllowed(command)) {
        throw new Error(`Renderer command is not allowed: ${command}`);
      }

      if (args !== undefined && (!args || typeof args !== "object" || Array.isArray(args) ||
        (Object.getPrototypeOf(args) !== Object.prototype && Object.getPrototypeOf(args) !== null))) {
        throw new Error("Renderer command arguments must be an object");
      }

      if (this.localCommandCallback) {
        const local = await this.localCommandCallback(event, command, args);
        if (local.handled) {
          return local.result ?? null;
        }
      }

      if (command === "__overlay_copy_text__") {
        throw new Error("Overlay clipboard handler is unavailable.");
      }
      return await this.invoke(command, args);
    });
  }

  shutdown(): void {
    if (this.shuttingDown) {
      return;
    }
    this.shuttingDown = true;
    this.quitPending = true;
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    const pendingCount = this.pending.size;
    for (const [, pending] of this.pending) {
      clearTimeout(pending.timeout);
      pending.reject(new Error(SIDECAR_SHUTDOWN_MESSAGE));
    }
    this.pending.clear();
    if (pendingCount > 0) {
      console.warn(
        `[sidecar] rejected ${pendingCount} pending request(s): ${SIDECAR_SHUTDOWN_MESSAGE}`
      );
    }
    if (this.process && !this.process.killed) {
      try {
        this.sendToSidecar({ jsonrpc: "2.0", id: randomUUID(), method: "shutdown", params: {} });
      } catch {
        // ignore
      }
      setTimeout(() => {
        if (this.process && !this.process.killed) {
          this.process.kill("SIGTERM");
        }
      }, SIDECAR_SHUTDOWN_GRACE_MS);
    }
  }

  setQuitPending(pending: boolean): void {
    if (this.quitPending === pending) {
      return;
    }
    this.quitPending = pending;
    if (pending && this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    } else if (!pending) {
      this.scheduleRestart();
    }
  }
}
