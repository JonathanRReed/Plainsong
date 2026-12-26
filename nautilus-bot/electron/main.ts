import { resolveQaUpdateFeedUrl, restrictQaUpdateSession } from "./qa-update-feed";
import { editSettings } from "./settings-patch";
import { copyOverlayText } from "./overlay-clipboard";
import { parseOverlayNotesFocusRequest, setOverlayNotesFocus } from "./overlay-notes-focus";
import { calendarConferenceUrl } from "./calendar-conference-url";
import { prepareMainRendererQuit, trackRendererQuitHealth } from "./renderer-quit-guard";
import { createMainWindowRequests } from "./main-window-requests";
import { createMainWindowIdleController, MAIN_WINDOW_IDLE_MS } from "./main-window-idle";
import { createRendererCloseGuard } from "./renderer-close-guard";
import { createMeetingQuitDraftCoordinator } from "./meeting-quit-drafts";
import { createUpdaterQuitHandoff } from "./updater-quit-handoff";
import { createRendererRecoveryPolicy, sendRendererEvent } from "./renderer-recovery";
import { bindNotificationActions } from "./notification-actions";
import {
  ELECTRON_MODULE_ENTRY_AT,
  formatLaunchMilestone,
  parseRendererLaunchMilestone,
  type LaunchMilestoneName,
} from "./launch-milestones";
import { ChatGPTAccountStore, createChatGPTStorageCipher } from "./chatgpt-account-store";
import { createChatGPTPlanSession } from "./chatgpt-plan-session";
import { createChatGPTPlanController } from "./chatgpt-plan-controller";
import { startChatGPTPlanRelay } from "./chatgpt-plan-relay";

let chatgptRemoteProcessingEnabled = false;
let chatgptPlanController: ReturnType<typeof createChatGPTPlanController> | null = null;
let chatgptPlanRelay: Awaited<ReturnType<typeof startChatGPTPlanRelay>> | null = null;

import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  net,
  Notification,
  powerMonitor,
  protocol,
  screen,
  session,
  systemPreferences,
  safeStorage,
  Tray,
  type IpcMainInvokeEvent,
  type IpcMainEvent,
} from "electron/main";
import { nativeImage, shell } from "electron/common";
import { execFile, spawn } from "child_process";
import {
  dictationSoundForTransition,
  dictationStartSoundDelayMs,
  playDictationSound,
  type DictationSound,
} from "./dictation-sounds";
import { electronClosesDictationError } from "./dictation-feedback";
import { createMediaMuteController } from "./media-mute";
import { createNativeMediaMuteBackend } from "./media-mute-runtime";
import { describeTrayStatus, nextTrayRecoveryResults } from "./tray-status";
import {
  createReadStream,
  appendFileSync,
  existsSync,
  lstatSync,
  readFileSync,
  readlinkSync,
  renameSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import path from "path";
import { pathToFileURL } from "url";
import { autoUpdater, type AppUpdater } from "electron-updater";
import {
  buildNativeHelperBindingTable,
  cycleDictationMode,
  dictationBindingAllowsTapToLock,
  dictationBindingConflictSources,
  dictationBindingSubmitsAfterInsert,
  electronFallbackDictationBindings,
  registrableDictationBindings,
  resolveDictationBindingBehavior,
  resolveDictationBindings,
  resolveDictationModeOverride,
  routeDictationBindingEvent,
  validateDictationBindings,
  type DictationBinding,
  type DictationBindingIssue,
} from "./dictation-bindings";
import {
  createDictationShortcutSignalRuntime,
  dictationShortcutFailureMessage,
  resolveDictationShortcutBehavior,
  resolveDictationShortcutCapability,
  resolveDictationShortcutStartOptions,
  shouldHandleDictationShortcutSource,
} from "./dictation-shortcut-controller";
import { IpcBridge } from "./ipc-bridge";
import os from "node:os";
import {
  captureMainProcessConsole,
  diagnosticLogBuffer,
} from "./diagnostic-log-buffer";
import {
  createDictationEscapeFallback,
  dictationSessionCanCancel,
  normalizeNativeShortcutEvent,
  normalizeNativeShortcutHelperShortcut,
  resolveNativeHelperConfigApplication,
  trackNativeShortcutDownBindings,
  type NativeShortcutController,
  type NativeShortcutRawEvent,
} from "./native-macos-shortcut";
import { startNativeMacosShortcutController } from "./native-macos-shortcut-runtime";
import { createMacosCalendarRuntime, type MacosCalendarRuntime } from "./macos-calendar-runtime";
import { createCalendarNamesSync, type CalendarNamesSync } from "./macos-calendar-names";
import { CALENDAR_SNAPSHOT_TTL_MS } from "./macos-calendar";
import {
  CONTACT_NAMES_REFRESH_MS,
  createContactNamesSync,
  type ContactNamesSync,
} from "./macos-contact-names";
import { resolveDictationVadStop } from "./dictation-vad-signal";
import { createDictationQuitGuard, dictationQuitPromptContent, type DictationQuitPrompt, type DictationQuitChoice } from "./dictation-quit-guard";
import { createMeetingTranscriptionQuitGuard, meetingTranscriptionQuitPromptContent } from "./meeting-transcription-quit-guard";
import { describeLoginItem, type LoginItemReading } from "./login-item";
import {
  convertShortcutToAccelerator,
  findConflictingShortcuts,
  refusedShortcutConflict,
  type ShortcutConflictInfo,
} from "./shortcut-registration";
import {
  clampOverlaySize,
  recentreSavedOverlayAnchor,
  resolveCentredOverlayResize,
  resolveDockedOverlayBounds,
  resolveInitialOverlayAnchor,
  resolveOverlayBounds,
  resolveOverlayDockOnRelease,
  resolveSavedOverlayAnchor,
  withOverlayDisplayMode,
  type OverlayCentre,
  type OverlayDock,
  type OverlayKind,
  type OverlayPlacement,
  type OverlayWorkArea,
} from "./overlay-placement";
import {
  allowUpdaterDowngrade,
  effectiveUpdaterChannel,
  pinnedUpdaterChannel,
  isMonotonicUpdateCandidate,
  macosUpdateRelauncherArgs,
  resolveUpdaterChannel,
  type UpdateChannel,
  updaterFeedOptions,
  updaterInstallBlockedByActiveMeeting,
  updaterResultHasAvailableUpdate,
} from "./updater-channel";
import {
  awaitMacosUpdateRelauncherReadiness,
  waitForMacosUpdateStaging,
} from "./macos-updater-staging";
import { runExplicitUpdaterInstallFlow } from "./updater-install-flow";
import {
  macAppSignatureIsUpdatable,
  parseCodesignTeamIdentifier,
  PLAINSONG_RELEASE_TEAM_ID,
} from "./macos-code-signature";
import { overlayVisibilityAllowed, resolveWindowUiSettings } from "./window-ui-settings";
import {
  nextMeetingNotificationMemory,
  notificationForCallDetected,
  notificationForSidecarEvent,
  resolveNotificationSettings,
  type NotificationContext,
  type NotificationSettings,
  type PlainsongNotification,
  type CallCaptureRequest,
} from "./notification-policy";
import {
  clampWindowSizeToWorkArea,
  isFiniteWindowNumber,
} from "./window-bounds-policy";
import {
  isRendererUrl,
  playbackTokenFromUrl,
  playbackUrl,
  RENDERER_HOST,
  RENDERER_SCHEME,
  rendererUrl,
  resolveRendererAssetPath,
  withRendererSecurityHeaders,
} from "./renderer-protocol";
import { parsePreparedPlayback, PlaybackTokenMap } from "./playback-tokens";
import { buildPlaybackResponse } from "./playback-range";
import {
  RENDERER_READY_LOG_MESSAGE,
  shouldForwardRendererConsoleMessage,
} from "./renderer-readiness";
import {
  createDictationOverlayWindow,
  createRecordingOverlayWindow,
  rendererAdditionalArguments,
} from "./windows";
import {
  cloudLocationConfirmationDetail,
  parseCloudLocationRequest,
} from "./privileged-storage-locations";
import {
  CaptureAdmissionController,
  observeCaptureAdmissionForWindow,
} from "./capture-admission";
import { rendererPermissionAllowed } from "./renderer-permission-policy";
import { checkMicrophonePermission, createMicrophoneAccessRequest, createMicrophonePermissionHandler } from "./microphone-permission";
import { isAllowedExternalUrl } from "./external-url-policy";
import { offerMoveToApplications } from "./move-to-applications";
import { resolveQaUserData } from "./qa-user-data";
import { trustedSenderFrameUrl } from "./trusted-sender";
import {
  finalizeMeetingWithinBudget,
  interruptedMeetingMessage,
  lifecycleEventForFinishedTranscription,
  nextActiveMeetingPhase,
  nextActiveMeetingRecordingId,
  resolveMeetingStopId,
  type MeetingFinalizationOutcome,
  type MeetingLifecycleEvent,
  type MeetingLifecyclePhase,
} from "./meeting-lifecycle";
import {
  DeepLinkRateLimiter,
  LINK_RECORDING_NOTICE,
  LINK_RECORDING_NOTICE_MS,
  deepLinkActionName,
  deepLinkFromArgv,
  deepLinkNeedsRecordingNotice,
  parseDeepLink,
  resolveDictationModeSelection,
  type DeepLinkCommand,
} from "./deep-link-policy";
import {
  CLI_LINK_PATH,
  describeCliToolStatus,
  manualInstallCommand,
  planCliInstall,
  type CliInstallResult,
  type ExistingLinkPath,
} from "./cli-install";

const qaUpdateFeedUrl = resolveQaUpdateFeedUrl(
  process.env.PLAINSONG_QA_UPDATE_FEED_URL,
  (message) => console.warn(message),
);

const qaUserData = resolveQaUserData({
  required: existsSync(path.join(process.resourcesPath, "LOCAL_QA_ONLY")),
});
if (qaUserData !== null) {
  app.setPath("userData", qaUserData);
  app.setPath("sessionData", qaUserData);
  if (qaUpdateFeedUrl !== null) {
    // Keep the staging lookup in the same temporary HOME used by ShipIt.
    const qaHome = resolveQaUserData({
      env: { ...process.env, PLAINSONG_QA_ELECTRON_PROFILE: process.env.HOME ?? "" },
    });
    if (qaHome !== null) app.setPath("home", qaHome);
  }
}

const launchStartedAt = ELECTRON_MODULE_ENTRY_AT;
const recordedLaunchMilestones = new Set<LaunchMilestoneName>();
const launchMetricsFileArgument = process.argv.find((argument) =>
  argument.startsWith("--plainsong-launch-metrics-file="),
);
const launchMetricsFile =
  process.env.PLAINSONG_QA_MODE === "1"
    ? launchMetricsFileArgument?.slice("--plainsong-launch-metrics-file=".length)
    : undefined;

function recordLaunchMilestone(
  name: LaunchMilestoneName,
  source: "main" | "renderer" = "main",
  rendererElapsedMs?: number,
): void {
  if (recordedLaunchMilestones.has(name)) return;
  recordedLaunchMilestones.add(name);
  const elapsedMs = Number(process.hrtime.bigint() - launchStartedAt) / 1_000_000;
  const line = formatLaunchMilestone({
      name,
      elapsedMs: Math.round(elapsedMs * 1000) / 1000,
      wallTimeMs: Date.now(),
      source,
      ...(rendererElapsedMs === undefined ? {} : { rendererElapsedMs }),
    });
  console.log(line);
  if (launchMetricsFile) {
    try {
      appendFileSync(launchMetricsFile, `${line}\n`, { encoding: "utf8", mode: 0o600 });
    } catch (error) {
      console.warn("[launch] could not append milestone receipt", error);
    }
  }
}

recordLaunchMilestone("electron-module-entry");

// Packaging is the only thing that decides development mode. This used to also
// honour `NODE_ENV=development`, which meant an ambient environment variable
// could put a signed, packaged app into dev mode and, with the two renderer
// overrides below, point every privileged BrowserWindow at an arbitrary URL.
// A packaged build now ignores all three variables unconditionally.
const isDev = !app.isPackaged;
const devServerUrl = isDev
  ? (process.env.PLAINSONG_DEV_SERVER_URL ?? "http://127.0.0.1:1420")
  : "";
const rendererMode = isDev ? (process.env.PLAINSONG_RENDERER_MODE ?? "file") : "file";

// The dev server may only ever be a loopback origin, so an unpackaged run can't
// be pointed at a remote host either.
function isLoopbackDevServerUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return false;
    }
    return (
      url.hostname === "127.0.0.1" || url.hostname === "localhost" || url.hostname === "[::1]"
    );
  } catch {
    return false;
  }
}

const devServerUrlIsUsable = isDev && rendererMode === "server" && isLoopbackDevServerUrl(devServerUrl);

if (isDev && rendererMode === "server" && !devServerUrlIsUsable) {
  console.error(
    "[dev] refusing non-loopback PLAINSONG_DEV_SERVER_URL; falling back to the bundled renderer",
    { url: devServerUrl }
  );
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: RENDERER_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      // The playback route answers `<audio>` with Range responses; media
      // elements only stream from a scheme registered as streamable.
      stream: true,
    },
  },
]);

if (isDev) {
  app.commandLine.appendSwitch("no-proxy-server");
  app.commandLine.appendSwitch("proxy-bypass-list", "<-loopback>;localhost;127.0.0.1");
}

let mainWindow: BrowserWindow | null = null;
const mainWindowRequests = new WeakMap<BrowserWindow, ReturnType<typeof createMainWindowRequests>>();
const rendererExitChecks = new WeakMap<BrowserWindow, () => boolean>();
app.on("browser-window-created", (_event, win) => {
  rendererExitChecks.set(win, trackRendererQuitHealth(win.webContents));
});
let ipcBridge: IpcBridge | null = null;

/**
 * Live playback tokens. The sidecar's answer to `prepare_recording_playback`
 * carries a filesystem path; it is kept here and never forwarded, so the
 * renderer only ever holds a token. See playback-tokens.ts.
 */
const playbackTokens = new PlaybackTokenMap();

/**
 * Forget every playback token. `notifySidecar` is false when the sidecar is
 * already gone: its restart sweeps the decrypted temporaries itself, and a
 * release sent to a dead process would only log a rejection.
 */
function releaseAllPlayback(reason: string, notifySidecar: boolean): void {
  const drained = playbackTokens.drain();
  if (drained.length === 0) {
    return;
  }
  console.log(`[playback] releasing ${drained.length} token(s): ${reason}`);
  if (!notifySidecar || !ipcBridge) {
    return;
  }
  for (const { token } of drained) {
    void ipcBridge.invokeSidecar("release_recording_playback", { token }).catch((error) => {
      console.warn("[playback] release failed", { reason, error });
    });
  }
}

function rendererNotFoundResponse(): Response {
  return new Response("Not found", {
    status: 404,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

/**
 * Answer `plainsong://playback/<token>`. The token must be one this process
 * registered from a successful prepare; the file is streamed for exactly the
 * requested byte window so seeking is a Range request, not a full download.
 */
async function servePlayback(request: Request, token: string): Promise<Response> {
  const entry = playbackTokens.resolve(token);
  if (!entry) {
    console.warn("[playback] refused unknown token");
    return withRendererSecurityHeaders(rendererNotFoundResponse());
  }
  let size: number;
  try {
    const info = await stat(entry.path);
    if (!info.isFile()) {
      throw new Error("playback path is not a regular file");
    }
    size = info.size;
  } catch (error) {
    // The file can vanish under a live token: locking the vault deletes the
    // decrypted temporary before the revoke event reaches this process.
    console.warn("[playback] audio file unavailable", {
      recordingId: entry.recordingId,
      error,
    });
    playbackTokens.release(token);
    return withRendererSecurityHeaders(rendererNotFoundResponse());
  }
  return withRendererSecurityHeaders(
    buildPlaybackResponse({
      method: request.method,
      rangeHeader: request.headers.get("range"),
      size,
      contentType: "audio/wav",
      openStream: (start, end) =>
        Readable.toWeb(createReadStream(entry.path, { start, end })) as ReadableStream<Uint8Array>,
    }),
  );
}
let dictationPhase = "idle";
let dictationShortcutFailureResetTimer: ReturnType<typeof setTimeout> | null = null;
const captureAdmission = new CaptureAdmissionController();
// The containers "Import audio…" offers in the open dialog. Mirrors
// SUPPORTED_IMPORT_EXTENSIONS in rust-sidecar/src/audio_import.rs, which is
// what actually enforces the list — this only shapes the picker.
// .webm is absent on purpose: CoreAudio has no Matroska demuxer, so afconvert
// answers "Couldn't open input file" for every one of them.
const IMPORTABLE_AUDIO_EXTENSIONS = ["wav", "mp3", "m4a", "aac", "mp4", "ogg", "flac"];
// Session id from the most recent `dictation-state-changed` event, used to
// drop stale VAD `silence_stop` signals emitted for an earlier session.
let dictationSessionId: number | null = null;
/** A start sound held for a Bluetooth input's profile switch. */
let pendingStartSound: ReturnType<typeof setTimeout> | null = null;
// Mirrors the sidecar's active meeting so a sidecar death can be reported
// against the right recording. Dictation already had this; meetings did not,
// so a crash mid-meeting left the UI showing "recording" indefinitely.
let activeMeetingRecordingId: string | null = null;
// Its phase: the id stays set while the meeting is preparing, stopping and
// processing too, and only "recording" means the microphone is capturing.
let activeMeetingPhase: MeetingLifecyclePhase | null = null;
let updaterConfigured = false;
let updateReadyToInstall = false;
let bootstrapComplete = false;
let tray: Tray | null = null;
let minimizeToTrayEnabled = false;
// Mirrors of ui settings the main process owns. Each one was previously
// persisted and never read, so the switch moved but nothing happened.
let alwaysOnTopEnabled = false;
let showDictationOverlayEnabled = true;
let dictationSoundsEnabled = true;
let muteMediaWhileDictatingEnabled = false;
// An aside dictates beside a call that is being recorded. Muting the output
// for it would silence the call the person is in and leave the meeting's
// system track blank, so the output mute never applies to one.
let dictationMeetingAside = false;
const mediaMute = createMediaMuteController({
  backend: createNativeMediaMuteBackend({
    platform: process.platform,
    helperPath: getSidecarPath,
    markerPath: mediaMuteMarkerPath,
    log: (message) => console.warn("[media-mute]", message),
  }),
  log: (message, error) => console.warn(message, error),
});

function mediaMuteMarkerPath(): string {
  return path.join(app.getPath("userData"), "media-muted-by-plainsong");
}

// For the menu-bar clock: when the current dictation went live, and when the
// meeting being recorded started capturing.
let dictationLiveSince: number | null = null;
let trayMeetingId: string | null = null;
let trayMeetingStartedAt: number | null = null;
// Pause bookkeeping for the menu-bar clock, from the sidecar's pause events.
let trayMeetingPausedSince: number | null = null;
let trayMeetingClosedPausedMs = 0;
let trayClockTimer: ReturnType<typeof setInterval> | null = null;
let showRecordingOverlayEnabled = true;
// Mirror of `automation.localToolsEnabled`. Gates every `plainsong://` deep
// link; the CLI/MCP read the same switch from settings.json themselves.
let localToolsEnabled = false;
let isQuitting = false;
let forcedQuitTimer: ReturnType<typeof setTimeout> | null = null;
const FORCED_QUIT_TIMEOUT_MS = 5_000;
const DICTATION_SHORTCUT_FAILURE_VISIBLE_MS = 8_000;
let nativeShortcutController: NativeShortcutController | null = null;
let nativeShortcutAvailable = false;
let nativeShortcutRetryTimer: ReturnType<typeof setTimeout> | null = null;
let nativeShortcutRetryAttempts = 0;
let nativeShortcutAccessibilityGranted: boolean | null = null;
let appliedNativeShortcutConfig: string | null = null;
// Bindings the helper reported down and has not reported up. A helper
// restart owes each of these a synthetic release, otherwise a hold that was
// in progress never stops and the session runs to the watchdog.
let nativeShortcutDownBindings: ReadonlySet<string> = new Set<string>();
// A helper table that could not be applied because a session (or a held
// binding) was live. Applied on the next idle; see
// `resolveNativeHelperConfigApplication`.
let pendingNativeShortcutSettings: AppSettings | null = null;
// Latest settings snapshot the shortcut handlers should act on. The native
// helper survives settings saves that don't change its shortcut, so its
// onEvent closure must not act on the settings captured at spawn time.
let latestShortcutSettings: AppSettings = {};
let handsFreeInputCheckTimer: ReturnType<typeof setInterval> | null = null;
let handsFreeInputRefresh: Promise<void> | null = null;
let shortcutConflicts: ShortcutConflictInfo[] = [];
// Per-binding problems from the last registration pass (a mouse button with
// no helper, two bindings on one trigger, ...). Mirrored to the Settings
// screen alongside the helper availability flag.
let dictationBindingIssues: DictationBindingIssue[] = [];
// Mirrors the sidecar's recent-result list so the menu-bar menu can offer
// "Paste" for each without an async round trip while the menu is being built.
let recentDictationResults: Array<{ text: string }> = [];
let dictationPermissionSummary: string | null = null;
// OS notifications. The policy that decides what to say is pure
// (notification-policy.ts); this is the memory it needs between events and
// the settings it is gated on.
let notificationSettings: NotificationSettings = resolveNotificationSettings(null);
let notificationMemory: Pick<
  NotificationContext,
  "previousMeetingPhase" | "previousMeetingRecordingId" | "lastAutoStoppedRecordingId"
> = {
  previousMeetingPhase: null,
  previousMeetingRecordingId: null,
  lastAutoStoppedRecordingId: null,
};
// The same news must reach the reader once, whichever sidecar event carried
// it first. Bounded, oldest first.
const recentNotificationKeys: string[] = [];
const RECENT_NOTIFICATION_KEYS_MAX = 32;
// Notifications currently on screen. A shown `Notification` has no other owner
// in this process, and a collected one takes its click handler with it — so a
// banner the reader comes back to minutes later would do nothing. Emptied as
// each one is clicked, closed or fails.
const liveNotifications = new Set<Notification>();

function qaLog(message: string, payload?: unknown): void {
  if (process.env.PLAINSONG_QA_PACKAGED_HOTKEY === "1") {
    console.log(`[qa] ${message}`, payload ?? "");
  }
}

type UpdateInfoPayload = {
  version: string;
  notes: string;
  pubDate: string;
  isBeta: boolean;
};
type UpdateStatusPayload = {
  status:
    | "unknown"
    | "checking"
    | "upToDate"
    | "updateAvailable"
    | "downloading"
    | "installing"
    | "error";
  info?: UpdateInfoPayload;
  progress?: number;
  error?: string;
  installBlockedReason?: "unsigned";
};

let updateStatus: UpdateStatusPayload = { status: "unknown" };
let updateInstallBlockedReason: "unsigned" | undefined;

type AppSettings = {
  privacy?: { remoteProcessingEnabled?: boolean };
  shortcuts?: {
    toggleDictation?: string;
    openWindow?: string;
    repasteLastDictation?: string;
    recopyLastDictation?: string;
    dictationBindings?: DictationBinding[];
  };
  transcription?: {
    dictationProfile?: string;
    dictationPushToTalk?: boolean;
    dictationHandsFreeEnabled?: boolean;
    dictationTapToLock?: boolean;
    dictationDoubleTapToLock?: boolean;
    dictationModePreset?: string;
    dictationSelectedCustomModeId?: string | null;
    dictationCustomModes?: Array<{ id: string; name: string }>;
    dictationContactNames?: boolean;
    dictationCalendarNames?: boolean;
  };
  ui?: {
    minimizeToTray?: boolean;
    alwaysOnTop?: boolean;
    showDictationPopup?: boolean;
    showRecordingPopup?: boolean;
    dictationSounds?: boolean;
    dictationPillSize?: string;
    dictationPillDock?: string;
    muteMediaWhileDictating?: boolean;
  };
  notifications?: {
    meetingEvents?: boolean;
    dictationFailures?: boolean;
  };
  automation?: {
    localToolsEnabled?: boolean;
  };
  meetings?: {
    calendarDisconnected?: boolean;
  };
};

function getWindowLabel(win: BrowserWindow | null): string | null {
  if (!win) {
    return null;
  }
  if (win === mainWindow) {
    return "main";
  }
  return (win as BrowserWindow & { _label?: string })._label ?? null;
}

function findWindowByLabel(label: string): BrowserWindow | null {
  return (
    BrowserWindow.getAllWindows().find((win) => getWindowLabel(win) === label) ?? null
  );
}

function showAndFocusMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    mainWindow = createMainWindow();
  }

  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  app.focus({ steal: true });
  mainWindow.focus();
}

// Menu-bar tray: a black-on-transparent template "P" the system recolors.
const TRAY_ICON_1X =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABYAAAAWCAQAAABuvaSwAAAAIGNIUk0AAHomAACAhAAA+gAAAIDoAAB1MAAA6mAAADqYAAAXcJy6UTwAAAACYktHRAAAqo0jMgAAAAd0SU1FB+oGFRMGN2ML3+kAAAAldEVYdGRhdGU6Y3JlYXRlADIwMjYtMDYtMjFUMTk6MDY6NTUrMDA6MDCUuYwtAAAAJXRFWHRkYXRlOm1vZGlmeQAyMDI2LTA2LTIxVDE5OjA2OjU1KzAwOjAw5eQ0kQAAACh0RVh0ZGF0ZTp0aW1lc3RhbXAAMjAyNi0wNi0yMVQxOTowNjo1NSswMDowMLLxFU4AAAE5SURBVCjPldIxb1JhFMbx310uXLiABUKcbEKIgyRdTHRzde/Qiaazt0vgN9AP4DZz7AXTp2K4dTBycNAx2qGnCUGMoYuECLlTgcqHps5y8yf8973me83IPBdMaqokQCEVCY4k/esbzcG5aNxxoeqom8MWF2ENlbcc+G6ZfCNXUfTDRt6uoquFQ209vlbKH2jfQs/P//MaN3/ZmHef112jOByd+qHqlmgWPTRbOv3Tw2IMseDmrCMPbTNbDdXV81V0N32Zb8lrDpSP9xZznQ2zYUrJpW8s3752mlzJT5IWKWNGVd858n21xGU588lFkLEllkwFPDCWSLL9ZBgMrtD66lHKpq8G6zotwQWgivmuMQF7FM7GC58ryWf2jaa041PJSomtT0xPnrlc5jzySm/66QGikY3Af80v6B9NCQwaOnOZ/AAAAAElFTkSuQmCC";
const TRAY_ICON_2X =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACwAAAAsCAQAAAC0jZKKAAAAIGNIUk0AAHomAACAhAAA+gAAAIDoAAB1MAAA6mAAADqYAAAXcJy6UTwAAAACYktHRAAAqo0jMgAAAAd0SU1FB+oGFRMGN2ML3+kAAAAldEVYdGRhdGU6Y3JlYXRlADIwMjYtMDYtMjFUMTk6MDY6NTUrMDA6MDCUuYwtAAAAJXRFWHRkYXRlOm1vZGlmeQAyMDI2LTA2LTIxVDE5OjA2OjU1KzAwOjAw5eQ0kQAAACh0RVh0ZGF0ZTp0aW1lc3RhbXAAMjAyNi0wNi0yMVQxOTowNjo1NSswMDowMLLxFU4AAAH0SURBVEjH7ZbPSxRhGMc/Mzs7s64/IK0upmjpJRCCokOX6JCIt+gSKCh4EU+BIJ0DEfwbvEh1LsiLCBERHQqy9BD+II1SsQ6rjq2u67peXl5HZ3bnfXdH8LDf9/Llfd/nM8/zzjMvAxWdtwzfzAuSVOFg4+DgECeOTQzIc0QGl7+s8oNvzLFZGGz5ZtJkyXOVDmw594E35IAEV2ijg/uY7LDMFC9Z0qnDpI5hMuTFGD2VyjX6+CJWFukPSK6o6pmV4DHfajOvxdp/numhLRkaBIbrzEt0b1DRhXTIdtEH/2RCuCQjtKqDYS+kphnZFTd5pAPOhoD/sCJcjIc64KMQcJoN6dt1wPkQcI5d6Wt0wOE6ic5ECbZpkH49SnC9p8k+Rwm+S4twW0xFB65mAEf4aT5GBTYYokv4Fcb9H5Pa9XG28S4zyAhxAH7zlK/+EDVwAzcwMbCpo5FbdHIHgAzvec6noBA18BO6AAMLhwQm+6yyxjzTvGMnOEQNPMOkeBs5DkjjkiKFWyxEDbzAW6V9Hql1RQm9U95dUQFfWLChTNEEm0q7SgBbAS4ScEI6JxykDo5RK32t/nkXBidplL7Jk33ZeowrfwpTdOuG+0t8gMUlbtPjyRh+8YpZtjngO1ulZeqS5lDm6h1Z9vjHvegOpaLydAxNI4W4NraiLwAAAABJRU5ErkJggg==";

// Single line of the transcript, short enough to read in a menu.
function summarizeTranscriptForMenu(text: string): string {
  const collapsed = text.replace(/\s+/g, " ").trim();
  return collapsed.length > 48 ? `${collapsed.slice(0, 47)}\u2026` : collapsed;
}

function isDictationLive(): boolean {
  return dictationPhase === "primed" || dictationPhase === "recording";
}

function currentTrayStatus() {
  if (ipcBridge?.getRuntimeStatus().ready !== true) {
    return {
      title: "!",
      tooltip: "Plainsong audio service is unavailable",
      statusLine: "Audio service unavailable",
      ticking: false,
      meetingControl: "busy" as const,
    };
  }
  if (activeMeetingRecordingId !== trayMeetingId) {
    trayMeetingId = activeMeetingRecordingId;
    trayMeetingStartedAt = null;
    trayMeetingPausedSince = null;
    trayMeetingClosedPausedMs = 0;
  }
  // The clock starts when capture does, not when the meeting began preparing.
  if (activeMeetingRecordingId && activeMeetingPhase === "recording") {
    trayMeetingStartedAt ??= Date.now();
  }
  const now = Date.now();
  return describeTrayStatus({
    dictationPhase,
    dictationStartedAt: dictationLiveSince,
    meetingPhase: activeMeetingRecordingId ? activeMeetingPhase : null,
    meetingStartedAt: trayMeetingStartedAt,
    meetingPaused: trayMeetingPausedSince !== null,
    meetingPausedMs:
      trayMeetingClosedPausedMs + (trayMeetingPausedSince === null ? 0 : now - trayMeetingPausedSince),
    now,
  });
}

// Only a packaged app registers itself: a development build would add the
// bare Electron binary to the reader's Login Items.
const loginItemSupported = process.platform === "darwin" && app.isPackaged;
let loginItemReading: LoginItemReading | null = null;

function readLoginItem(): void {
  if (!loginItemSupported) {
    return;
  }
  try {
    const settings = app.getLoginItemSettings();
    loginItemReading = { openAtLogin: settings.openAtLogin, status: settings.status };
  } catch (error) {
    console.warn("[tray] could not read the login item", error);
    loginItemReading = null;
  }
}

function setOpenAtLogin(openAtLogin: boolean): void {
  try {
    app.setLoginItemSettings({ openAtLogin });
  } catch (error) {
    console.error("[tray] could not change the login item", error);
  }
  readLoginItem();
  refreshTray();
}

function invokeFromTray(command: string, args: Record<string, unknown> = {}): void {
  void ipcBridge?.invoke(command, args).catch((error) => {
    console.error(`[tray] ${command} failed`, error);
  });
}

function focusLiveNotesFromMenu(): void {
  const overlay = getOrCreateOverlayWindow("recording");
  if (!overlay.isVisible()) showOverlayWindow(overlay);
  if (!setOverlayNotesFocus(overlay, true)) return;
  if (overlay.webContents.isLoadingMainFrame()) {
    resendOverlayEventWhenReady(overlay, "overlay-focus-live-notes", {});
  } else {
    sendRendererEvent(overlay, "sidecar:event:overlay-focus-live-notes", {});
  }
}

function buildTrayMenu(): Menu {
  const dictationAccelerator = convertShortcutToAccelerator(
    latestShortcutSettings.shortcuts?.toggleDictation,
  );
  const live = isDictationLive();
  // Stopping, transcribing or inserting: a start now would be refused, and a
  // stop has already been asked for.
  const finishing =
    dictationPhase === "stopping" ||
    dictationPhase === "transcribing" ||
    dictationPhase === "delivering";
  const ready = bootstrapComplete && ipcBridge !== null;
  const status = currentTrayStatus();
  const loginItem = describeLoginItem(loginItemReading);

  const recentItems: Parameters<typeof Menu.buildFromTemplate>[0] =
    recentDictationResults.length === 0
      ? [{ label: "None since Plainsong opened", enabled: false }]
      : recentDictationResults.map((result, index) => ({
          label: summarizeTranscriptForMenu(result.text),
          submenu: [
            {
              label: "Paste again",
              click: () => invokeFromTray("repaste_dictation_result", { index, expectedText: result.text }),
            },
            {
              label: "Copy",
              click: () => invokeFromTray("recopy_dictation_result", { index, expectedText: result.text }),
            },
          ],
        }));

  return Menu.buildFromTemplate([
    { label: status.statusLine, enabled: false },
    ...(ipcBridge?.canRetryAfterFailure() ? [{
      label: "Retry Audio Service",
      click: () => {
        void (async () => {
          if (ipcBridge?.retryWouldEndCapture()) {
            const { response } = await dialog.showMessageBox({
              type: "warning",
              message: "Restart the audio service during a capture?",
              detail:
                "A dictation or meeting is still open. Restarting ends it now, and anything not yet saved may be lost.",
              buttons: ["Keep Waiting", "Restart Anyway"],
              defaultId: 0,
              cancelId: 0,
            });
            if (response !== 1) return;
          }
          ipcBridge?.retryAfterFailure(true);
          refreshTray();
        })();
      },
    }] : []),
    { type: "separator" },
    {
      // The accelerator is display-only here: the real binding is registered
      // through globalShortcut/the native helper, and letting the menu
      // register it too would double-fire the toggle.
      label: live ? "Stop Dictation" : finishing ? "Finishing Dictation\u2026" : "Start Dictation",
      accelerator: dictationAccelerator ?? undefined,
      registerAccelerator: false,
      enabled: ready && !finishing,
      click: () => invokeFromTray(live ? "stop_dictation" : "start_dictation"),
    },
    ...(live
      ? [
          {
            label: "Cancel Dictation",
            enabled: ready,
            click: () =>
              typeof dictationSessionId === "number"
                ? invokeFromTray("discard_dictation", { sessionId: dictationSessionId })
                : invokeFromTray("force_stop_dictation", {}),
          },
        ]
      : []),
    ...(status.meetingControl === "stop"
      ? [
          {
            // The keyboard path to Live notes: focuses only the meeting
            // overlay's notes box, never during a dictation start.
            label: "Type Live Notes",
            enabled: ready,
            click: () => focusLiveNotesFromMenu(),
          },
        ]
      : []),
    status.meetingControl !== "start"
      ? {
          // Disabled while the meeting is starting or being finished: there
          // is nothing recording to stop yet, or any more.
          label: "Stop Meeting Recording",
          enabled: ready && status.meetingControl === "stop",
          click: () => {
            void ipcBridge
              ?.invokeSidecar("stop_recording", { recordingId: activeMeetingRecordingId })
              .catch((error) => console.error("[tray] failed to stop the meeting", error));
          },
        }
      : {
          // Opens the consent sheet, exactly like the New meeting button.
          label: "Record a Meeting\u2026",
          enabled: bootstrapComplete,
          click: () => requestMeetingRecording(),
        },
    { type: "separator" },
    { label: "Recent dictations", enabled: false },
    ...recentItems,
    { type: "separator" },
    {
      label: dictationPermissionSummary ?? "Checking permissions\u2026",
      enabled: false,
    },
    {
      label: "Open Plainsong",
      click: () => {
        if (bootstrapComplete) {
          showAndFocusMainWindow();
        }
      },
    },
    {
      label: "Settings\u2026",
      enabled: bootstrapComplete,
      click: () => {
        showAndFocusMainWindow();
        broadcastRendererEvent("main-view-requested", { view: "settings" });
      },
    },
    ...(loginItemSupported
      ? [
          {
            label: loginItem.label,
            type: "checkbox" as const,
            checked: loginItem.checked,
            click: () => setOpenAtLogin(!loginItem.checked),
          },
        ]
      : []),
    { type: "separator" },
    {
      label: "Quit Plainsong",
      click: () => {
        app.quit();
      },
    },
  ]);
}

// A live microphone must be visible somewhere on screen even when the HUD is
// hidden or the user is on another Space. The tray icon itself is a template
// image the system recolors, so the state rides beside it as text: a dot and
// a running clock while dictating or recording a meeting, an ellipsis while
// finishing, nothing when idle.
function applyTrayTitle(status: ReturnType<typeof describeTrayStatus>): void {
  if (!tray) {
    return;
  }
  tray.setToolTip(status.tooltip);
  if (process.platform === "darwin") {
    tray.setTitle(status.title, { fontType: "monospacedDigit" });
  }
}

// Everything buildTrayMenu reads, so the menu is replaced only when it would
// change. Replacing it closes it if it is open, and dictation-state-changed
// arrives with every partial transcript.
let trayMenuKey: string | null = null;

function currentTrayMenuKey(status: ReturnType<typeof describeTrayStatus>): string {
  return JSON.stringify([
    status.statusLine,
    status.meetingControl,
    isDictationLive(),
    dictationPhase === "stopping" ||
      dictationPhase === "transcribing" ||
      dictationPhase === "delivering",
    loginItemReading,
    bootstrapComplete,
    ipcBridge !== null,
    ipcBridge?.canRetryAfterFailure(),
    latestShortcutSettings.shortcuts?.toggleDictation ?? null,
    recentDictationResults.map((result) => result.text),
    dictationPermissionSummary,
  ]);
}

function refreshTray(): void {
  if (!tray) {
    return;
  }
  const status = currentTrayStatus();
  applyTrayTitle(status);
  const menuKey = currentTrayMenuKey(status);
  if (menuKey !== trayMenuKey) {
    trayMenuKey = menuKey;
    tray.setContextMenu(buildTrayMenu());
  }
  // Only the title ticks; the menu is rebuilt on state changes alone.
  if (status.ticking && trayClockTimer === null) {
    trayClockTimer = setInterval(() => applyTrayTitle(currentTrayStatus()), 1000);
  } else if (!status.ticking && trayClockTimer !== null) {
    clearInterval(trayClockTimer);
    trayClockTimer = null;
  }
}

async function refreshDictationPermissionSummary(): Promise<void> {
  if (!ipcBridge) {
    return;
  }
  try {
    const diagnostics = (await ipcBridge.invokeSidecar(
      "get_permission_diagnostics",
    )) as {
      microphonePermissionReady?: boolean;
      cursorInsertionReady?: boolean;
    } | null;
    const microphoneReady = diagnostics?.microphonePermissionReady === true;
    const insertReady = diagnostics?.cursorInsertionReady === true;
    dictationPermissionSummary = microphoneReady
      ? insertReady
        ? "Microphone and insertion ready"
        : "Microphone ready · insertion needs permission"
      : "Microphone permission not granted";
  } catch (error) {
    console.error("[tray] failed to read permission diagnostics", error);
    dictationPermissionSummary = "Permission status unavailable";
  }
  refreshTray();
}

function createTray(): void {
  if (tray) {
    return;
  }
  const icon = nativeImage.createFromDataURL(TRAY_ICON_1X);
  icon.addRepresentation({ scaleFactor: 2, dataURL: TRAY_ICON_2X });
  icon.setTemplateImage(true);
  tray = new Tray(icon);
  readLoginItem();
  if (loginItemSupported) {
    // The reader can change Login Items in System Settings; read it again
    // when they come back to Plainsong.
    app.on("browser-window-focus", () => {
      readLoginItem();
      refreshTray();
    });
  }
  // A menu (not a popover) on click, per Apple HIG for menu-bar extras.
  refreshTray();
  void refreshDictationPermissionSummary();
}

// `did-finish-load` fires before React has mounted and subscribed, so a
// window that was still loading gets the event once on load and once a beat
// later. The popup's handlers are idempotent (the same label re-sets the same
// state), so a duplicate costs nothing and a miss costs the whole notice.
const OVERLAY_EVENT_SETTLE_MS = 200;

/**
 * Deliver an event again to a window that was still loading when it was
 * first broadcast. Only for that case -- an already-loaded window has its
 * listeners and needs no duplicate.
 */
function resendOverlayEventWhenReady(
  window: BrowserWindow,
  eventName: string,
  payload: unknown,
): void {
  if (window.isDestroyed() || window.webContents.isDestroyed()) return;
  const send = () => {
    sendRendererEvent(window, `sidecar:event:${eventName}`, payload);
  };
  window.webContents.once("did-finish-load", () => {
    send();
    setTimeout(send, OVERLAY_EVENT_SETTLE_MS);
  });
}

function broadcastRendererEvent(eventName: string, payload: unknown): void {
  for (const win of BrowserWindow.getAllWindows()) {
    const requests = mainWindowRequests.get(win);
    if (requests && (
      eventName === "main-view-requested" ||
      eventName === "meeting-call-capture-requested" ||
      eventName === "meeting-start-requested"
    )) {
      requests.request(eventName, payload);
      continue;
    }
    sendRendererEvent(win, `sidecar:event:${eventName}`, payload);
  }
}

function normalizeReleaseNotes(notes: unknown): string {
  if (typeof notes === "string") {
    return notes.trim();
  }

  if (Array.isArray(notes)) {
    return notes
      .map((entry) => {
        if (!entry || typeof entry !== "object") {
          return "";
        }
        const version =
          "version" in entry && typeof entry.version === "string" ? entry.version : null;
        const note =
          "note" in entry && typeof entry.note === "string"
            ? entry.note
            : "note" in entry && typeof entry.note === "number"
              ? String(entry.note)
              : "";
        return version ? `${version}\n${note}`.trim() : note.trim();
      })
      .filter(Boolean)
      .join("\n\n");
  }

  return "";
}

function normalizeUpdateInfo(info: unknown): UpdateInfoPayload | undefined {
  if (!info || typeof info !== "object") {
    return undefined;
  }

  const record = info as Record<string, unknown>;
  const version = typeof record.version === "string" ? record.version : null;
  if (!version) {
    return undefined;
  }

  const notes = normalizeReleaseNotes(record.releaseNotes);
  const pubDate =
    typeof record.releaseDate === "string"
      ? record.releaseDate
      : typeof record.pubDate === "string"
        ? record.pubDate
        : "";
  const loweredVersion = version.toLowerCase();

  return {
    version,
    notes,
    pubDate,
    isBeta: loweredVersion.includes("beta") || loweredVersion.includes("alpha"),
  };
}

function setUpdateStatus(next: UpdateStatusPayload): void {
  updateStatus = next;
  broadcastRendererEvent("update-status-changed", next);
}

function updateRollbackError(candidateVersion: string): string {
  return `Update ${candidateVersion} was rejected because it is not newer than the running version ${app.getVersion()}.`;
}

function candidateIsMonotonic(info: UpdateInfoPayload | null | undefined): boolean {
  return Boolean(
    info?.version && isMonotonicUpdateCandidate(app.getVersion(), info.version),
  );
}

async function getUpdateChannelFromSidecar(): Promise<UpdateChannel> {
  if (!ipcBridge) {
    return "stable";
  }

  try {
    const result = await ipcBridge.invokeSidecar("get_update_channel");
    return result === "beta" ? "beta" : "stable";
  } catch (error) {
    console.error("[updater] failed to read update channel, defaulting to stable", error);
    return "stable";
  }
}

function configureAutoUpdater(updater: AppUpdater): void {
  if (updaterConfigured) {
    return;
  }

  try {
    updaterConfigured = true;
    updater.autoDownload = false;
    updater.autoInstallOnAppQuit = false;

    updater.on("checking-for-update", () => {
      updateReadyToInstall = false;
      setUpdateStatus({ status: "checking" });
    });

    updater.on("update-available", (info) => {
      updateReadyToInstall = false;
      const normalized = normalizeUpdateInfo(info);
      if (!candidateIsMonotonic(normalized)) {
        setUpdateStatus({
          status: "error",
          info: normalized ?? undefined,
          error: updateRollbackError(normalized?.version ?? "unknown"),
        });
        return;
      }
      setUpdateStatus({
        status: "updateAvailable",
        info: normalized,
        installBlockedReason: updateInstallBlockedReason,
      });
    });

    updater.on("update-not-available", () => {
      updateReadyToInstall = false;
      setUpdateStatus({ status: "upToDate" });
    });

    updater.on("download-progress", (progress) => {
      setUpdateStatus({
        status: "downloading",
        info: updateStatus.info,
        progress: typeof progress.percent === "number" ? progress.percent : undefined,
      });
    });

    updater.on("update-downloaded", (info) => {
      const normalized = normalizeUpdateInfo(info);
      if (!candidateIsMonotonic(normalized)) {
        updateReadyToInstall = false;
        setUpdateStatus({
          status: "error",
          info: normalized ?? undefined,
          error: updateRollbackError(normalized?.version ?? "unknown"),
        });
        return;
      }
      updateReadyToInstall = true;
      setUpdateStatus({
        status: "updateAvailable",
        info: normalized,
        progress: 100,
        installBlockedReason: updateInstallBlockedReason,
      });
    });

    updater.on("error", (error) => {
      updateReadyToInstall = false;
      setUpdateStatus({
        status: "error",
        info: updateStatus.info,
        error: error.message,
      });
    });
  } catch (error) {
    console.error("[updater] failed to configure autoUpdater:", error);
    setUpdateStatus({
      status: "error",
      error: error instanceof Error ? error.message : "Failed to configure updater",
    });
  }
}

// Squirrel.Mac can only install updates into a code-signed app, and unsigned
// releases are a supported configuration (no Developer ID secrets in CI). An
// ad-hoc signature (what electron-builder applies on arm64 when no identity is
// available) cannot be updated either, so it counts as unsigned here.
//
// `codesign -dv` only DISPLAYS a signature and exits 0 for a broken or foreign
// one, so it was never evidence of anything: verify the seal, then require the
// team identifier to be ours. See macos-code-signature.ts.
let codeSignatureCheck: Promise<boolean> | null = null;

function runCodesign(args: string[]): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    // `codesign` writes its display output to stderr, so both streams matter.
    execFile("/usr/bin/codesign", args, (error, stdout, stderr) => {
      resolve({ ok: !error, output: `${stdout}\n${stderr}` });
    });
  });
}

function isMacAppUpdatable(): Promise<boolean> {
  if (process.platform !== "darwin" || !app.isPackaged) {
    return Promise.resolve(true);
  }

  if (!codeSignatureCheck) {
    const bundlePath = path.resolve(app.getPath("exe"), "..", "..", "..");
    // `--deep` walks every nested helper, which takes a moment on an Electron
    // bundle. It runs at most once per process and only on the update path.
    codeSignatureCheck = (async () => {
      const [verification, display] = await Promise.all([
        runCodesign(["--verify", "--strict", "--deep", bundlePath]),
        runCodesign(["-dv", "--verbose=4", bundlePath]),
      ]);
      const updatable = macAppSignatureIsUpdatable({
        verified: verification.ok,
        displayOutput: display.output,
      });
      if (!updatable) {
        console.warn("[updater] refusing to treat this bundle as updatable", {
          verified: verification.ok,
          teamIdentifier: parseCodesignTeamIdentifier(display.output),
          expectedTeamIdentifier: PLAINSONG_RELEASE_TEAM_ID,
        });
      }
      return updatable;
    })();
  }

  return codeSignatureCheck;
}

async function checkForUpdatesInElectron(): Promise<UpdateInfoPayload | null> {
  if (!app.isPackaged) {
    const error = "Updates are only available in packaged builds.";
    setUpdateStatus({ status: "error", error });
    throw new Error(error);
  }

  updateInstallBlockedReason = (await isMacAppUpdatable()) ? undefined : "unsigned";

  const configuredChannel = await getUpdateChannelFromSidecar();
  const channel = effectiveUpdaterChannel(configuredChannel, app.getVersion());
  // Stable must request `latest-mac.yml` (what electron-builder publishes);
  // requesting `stable-mac.yml` 404s with no fallback. See updater-channel.ts.
  autoUpdater.channel = resolveUpdaterChannel(channel);
  autoUpdater.allowPrerelease = channel === "beta";
  // Set AFTER `channel`: electron-updater's channel setter also sets
  // allowDowngrade to true.
  autoUpdater.allowDowngrade = allowUpdaterDowngrade(channel);
  // The packaged app-update.yml can only name one feed, and it names the beta
  // one. Point the updater at the directory for the channel actually in effect
  // so a stable install never reads a manifest out of the beta bucket.
  autoUpdater.setFeedURL({
    ...updaterFeedOptions(channel),
    ...(qaUpdateFeedUrl === null ? {} : { url: qaUpdateFeedUrl }),
  });

  const result = await autoUpdater.checkForUpdates();
  if (!updaterResultHasAvailableUpdate(result)) {
    return null;
  }
  const info = normalizeUpdateInfo(result?.updateInfo);
  if (!info || !candidateIsMonotonic(info)) {
    const error = updateRollbackError(info?.version ?? "unknown");
    updateReadyToInstall = false;
    setUpdateStatus({ status: "error", info: info ?? undefined, error });
    throw new Error(error);
  }
  return info;
}

async function installUpdateInElectron(): Promise<void> {
  if (!app.isPackaged) {
    throw new Error("Updates are only available in packaged builds.");
  }

  if (updaterInstallBlockedByActiveMeeting(activeMeetingRecordingId)) {
    throw new Error(
      "Finish the active meeting before installing the update so its recording can be finalized safely.",
    );
  }

  if (!updateStatus.info) {
    throw new Error("No downloaded or available update is ready to install.");
  }
  if (!candidateIsMonotonic(updateStatus.info)) {
    const error = updateRollbackError(updateStatus.info.version);
    updateReadyToInstall = false;
    setUpdateStatus({ status: "error", info: updateStatus.info, error });
    throw new Error(error);
  }

  if (!(await isMacAppUpdatable())) {
    const error =
      "This build's code signature is not a verified Plainsong release, so the " +
      "updater cannot install updates. " +
      "Download the new version from GitHub Releases instead.";
    setUpdateStatus({
      status: "error",
      info: updateStatus.info,
      error,
      installBlockedReason: "unsigned",
    });
    throw new Error(error);
  }

  const updateInfo = updateStatus.info;
  const appBundlePath = path.resolve(app.getPath("exe"), "..", "..", "..");
  const readyFilePath = path.join(
    app.getPath("temp"),
    `plainsong-update-relauncher-${process.pid}-${Date.now()}.ready`,
  );

  await runExplicitUpdaterInstallFlow({
    updater: autoUpdater,
    updateReadyToInstall,
    prepareToQuit: async () => {
      if (dictationSessionCanCancel(dictationPhase) || dictationPhase === "delivering") {
        throw new Error("Finish the active dictation before installing the update.");
      }
      if (updaterInstallBlockedByActiveMeeting(activeMeetingRecordingId)) {
        throw new Error("Finish the active meeting before installing the update.");
      }
      return flushRendererDraftsBeforeQuit();
    },
    setDownloading: () => {
      setUpdateStatus({
        status: "downloading",
        info: updateInfo,
        progress: updateStatus.progress,
      });
    },
    setInstalling: () => {
      setUpdateStatus({ status: "installing", info: updateInfo });
    },
    waitForMacosStaging: () =>
      waitForMacosUpdateStaging({
        appBundlePath,
        expectedVersion: updateInfo.version,
        cachePath: path.join(app.getPath("home"), "Library", "Caches"),
      }),
    launchMacosRelauncher: async () => {
      const relauncher = spawn(
        "/bin/sh",
        macosUpdateRelauncherArgs(
          appBundlePath,
          updateInfo.version,
          readyFilePath,
          qaUpdateFeedUrl === null ? undefined : process.argv.slice(1),
        ),
        { detached: true, stdio: "ignore" },
      );
      let cancelled = false;
      const cancel = () => {
        if (cancelled) return;
        if (relauncher.exitCode !== null || relauncher.signalCode !== null || !relauncher.pid) {
          cancelled = true;
          return;
        }
        try {
          process.kill(-relauncher.pid, "SIGTERM");
          cancelled = true;
        } catch (error) {
          if (error instanceof Error && "code" in error && error.code === "ESRCH") {
            cancelled = true;
            return;
          }
          throw error;
        }
      };
      try {
        await new Promise<void>((resolve, reject) => {
          relauncher.once("spawn", resolve);
          relauncher.once("error", reject);
        });
        await awaitMacosUpdateRelauncherReadiness({
          child: relauncher,
          readyFilePath,
        });
        relauncher.unref();
        return cancel;
      } catch (error) {
        try {
          cancel();
        } catch (cleanupError) {
          throw new AggregateError([error, cleanupError], "Update relauncher failed and could not be stopped.");
        }
        throw error;
      } finally {
        try {
          unlinkSync(readyFilePath);
        } catch {
          // The helper may have failed before creating its readiness marker.
        }
      }
    },
    quitApp: () => updaterQuitHandoff.requestQuit(() => app.quit()),
    onFailure: (error, state) => {
      // On macOS downloadUpdate reuses the cached archive and starts native staging again.
      updateReadyToInstall = state.downloaded && (process.platform !== "darwin" || state.staged);
      const message =
        error instanceof Error ? error.message : "Failed to install update";
      setUpdateStatus({
        status: "error",
        info: updateInfo,
        error: state.staged ? `The update is prepared. ${message} Retry installation when ready.` : message,
      });
    },
  });
}

// ── Overlay placement ────────────────────────────────────────────────────────
// The HUD is bottom-anchored: its bottom edge is what stays put, because the
// window is resized from the renderer on every live partial while the user is
// speaking. Anchors are stored as {bottom, left} for that reason — storing a
// top-left would let the pill walk down the screen as the estimate grows.

const OVERLAY_LABELS: Record<OverlayKind, string> = {
  dictation: "dictation-overlay",
  recording: "recording-overlay",
};
const overlayPlacements = new Map<OverlayKind, OverlayPlacement>();
let overlayPlacementSaveTimer: NodeJS.Timeout | null = null;

function getOverlayPlacementPath(): string {
  return path.join(app.getPath("userData"), "overlay-placement.json");
}

function loadOverlayPlacements(): void {
  const placementPath = getOverlayPlacementPath();
  if (!existsSync(placementPath)) {
    return;
  }
  try {
    const parsed = JSON.parse(readFileSync(placementPath, "utf8")) as Record<
      string,
      unknown
    >;
    for (const kind of ["dictation", "recording"] as OverlayKind[]) {
      const entry = parsed[kind];
      if (!entry || typeof entry !== "object") {
        continue;
      }
      const { bottom, left, width, displayMode } = entry as Record<string, unknown>;
      // A dragged anchor and a chosen display mode are saved independently:
      // an entry may legitimately carry only one of them.
      const hasAnchor = typeof bottom === "number" && typeof left === "number";
      const hasDisplayMode = typeof displayMode === "string";
      if (!hasAnchor && !hasDisplayMode) {
        continue;
      }
      overlayPlacements.set(kind, {
        ...(hasAnchor ? { bottom, left } : {}),
        ...(hasAnchor && typeof width === "number" ? { width } : {}),
        ...(hasDisplayMode ? { displayMode } : {}),
      });
    }
  } catch (error) {
    console.error("[main] Failed to read saved overlay placement:", error);
  }
}

function scheduleOverlayPlacementSave(): void {
  // The `moved` event fires continuously while a drag is in progress; only the
  // resting position is worth writing to disk.
  if (overlayPlacementSaveTimer) {
    clearTimeout(overlayPlacementSaveTimer);
  }
  overlayPlacementSaveTimer = setTimeout(() => {
    overlayPlacementSaveTimer = null;
    try {
      writeFileSync(
        getOverlayPlacementPath(),
        JSON.stringify(Object.fromEntries(overlayPlacements)),
        "utf8",
      );
    } catch (error) {
      console.error("[main] Failed to persist overlay placement:", error);
    }
  }, 400);
}

function getOverlayKind(win: BrowserWindow | null): OverlayKind | null {
  const label = getWindowLabel(win);
  if (label === OVERLAY_LABELS.dictation) {
    return "dictation";
  }
  if (label === OVERLAY_LABELS.recording) {
    return "recording";
  }
  return null;
}

function getWorkAreas(): OverlayWorkArea[] {
  return screen.getAllDisplays().map((display) => display.workArea);
}

// Anchor the overlay on the display the user is actually working on (the one
// under the cursor), inside that display's work area — which already excludes
// the menu bar and the notch safe-area on notched Macs. Without this the HUD
// always opens on the primary display even when work is on an external monitor.
// A position the user DRAGGED the HUD to wins over the default anchor as long
// as it is still on a connected display; a placement that only remembers a
// display mode does not count as one (see `resolveSavedOverlayAnchor`).
function resolveOverlayAnchor(
  kind: OverlayKind,
  size: { width: number; height: number },
): { anchor: { bottom: number; left: number }; workArea: OverlayWorkArea } {
  const placement = overlayPlacements.get(kind);
  const savedAnchor = resolveSavedOverlayAnchor(placement, getWorkAreas());
  if (savedAnchor) {
    return {
      anchor: recentreSavedOverlayAnchor(savedAnchor, placement?.width, size.width),
      workArea: screen.getDisplayNearestPoint({
        x: Math.round(savedAnchor.left),
        y: Math.round(savedAnchor.bottom),
      }).workArea,
    };
  }

  const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  return {
    anchor: resolveInitialOverlayAnchor({ workArea, size, kind }),
    workArea,
  };
}

// Bounds this process set, per overlay. `moved` fires for programmatic moves
// too, and treating those as "the user dragged it here" would pin the HUD to
// whichever display it last opened on and stop it following the cursor.
const lastProgrammaticOverlayOrigin = new Map<OverlayKind, { x: number; y: number }>();

function applyOverlayBounds(
  win: BrowserWindow,
  kind: OverlayKind,
  bounds: { x: number; y: number; width: number; height: number },
): void {
  lastProgrammaticOverlayOrigin.set(kind, { x: bounds.x, y: bounds.y });
  win.setBounds(bounds);
}

// Settings > Dictation > Pill position, or the side the user last dropped the
// pill against. Only the minimal pill docks; the compact and full cards keep
// the bottom placement whatever this says.
let dictationPillDock: OverlayDock = "bottom";
// Whether the dictation overlay was last placed docked, so the first resize
// after it stops being docked (a mode toggle, or the setting going back to
// "bottom") moves it to its bottom placement instead of growing in place
// against the side.
let dictationOverlayPlacedDocked = false;
// Where the bottom HUD was last centred; see resolveCentredOverlayResize.
let dictationOverlayCentre: OverlayCentre | null = null;
let dictationDragSettleTimer: NodeJS.Timeout | null = null;
// Overlays the user has started dragging since they were last placed. Set by
// `will-move`, which Electron emits only for a move the user makes: setBounds
// does not emit it, and neither does macOS re-homing a window after a display
// is unplugged or rescaled. Only these moves are saved or can dock the pill,
// so a display change never picks a side the user did not.
const overlayUserDragging = new Set<OverlayKind>();
let overlayDisplayListenersInstalled = false;
let overlayWarmupTimer: ReturnType<typeof setTimeout> | null = null;

function forgetOverlayDrags(): void {
  overlayUserDragging.clear();
  if (dictationDragSettleTimer) {
    clearTimeout(dictationDragSettleTimer);
    dictationDragSettleTimer = null;
  }
}

function activeDictationDock(kind: OverlayKind): "left" | "right" | null {
  if (kind !== "dictation" || dictationPillDock === "bottom") {
    return null;
  }
  // The renderer starts in the pill when nothing has been saved.
  const displayMode = overlayPlacements.get("dictation")?.displayMode ?? "minimal";
  return displayMode === "minimal" ? dictationPillDock : null;
}

function positionOverlayOnActiveDisplay(win: BrowserWindow): void {
  const kind = getOverlayKind(win);
  if (!kind) {
    return;
  }

  // A fresh placement: any earlier drag is over.
  overlayUserDragging.delete(kind);
  try {
    const [width, height] = win.getSize();
    const dock = activeDictationDock(kind);
    if (dock) {
      const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
      dictationOverlayPlacedDocked = true;
      applyOverlayBounds(
        win,
        kind,
        resolveDockedOverlayBounds({ workArea, size: { width, height }, dock }),
      );
      return;
    }
    if (kind === "dictation") {
      dictationOverlayPlacedDocked = false;
    }
    const { anchor, workArea } = resolveOverlayAnchor(kind, { width, height });
    const bounds = resolveOverlayBounds({ workArea, size: { width, height }, anchor });
    if (kind === "dictation") {
      dictationOverlayCentre = { centre: anchor.left + width / 2, x: bounds.x, width: bounds.width };
    }
    applyOverlayBounds(win, kind, bounds);
  } catch (error) {
    console.error("[main] Failed to position overlay on active display:", error);
  }
}

// Pair every renderer-driven size change with a reposition so the pill's bottom
// edge stays fixed and the window can never grow past the bottom of the work
// area. Setting the size alone grows the HUD downward off screen while the user
// is still speaking.
// The requested size is clamped to the per-kind maximum FIRST: resolveOverlayBounds
// only clamps to the work area, which for a renderer asking for 5000x5000 means a
// full-screen always-on-top window rather than an overlay.
function resizeOverlayKeepingBottomEdge(
  win: BrowserWindow,
  kind: OverlayKind,
  size: { width: number; height: number },
): void {
  try {
    const current = win.getBounds();
    const { workArea } = screen.getDisplayNearestPoint({
      x: Math.round(current.x + current.width / 2),
      y: Math.round(current.y + current.height / 2),
    });
    // A docked pill stays centered against its side on the display it is on.
    const dock = activeDictationDock(kind);
    if (dock) {
      dictationOverlayPlacedDocked = true;
      applyOverlayBounds(
        win,
        kind,
        resolveDockedOverlayBounds({
          workArea,
          size: clampOverlaySize(kind, size),
          dock,
        }),
      );
      return;
    }
    if (kind === "dictation" && dictationOverlayPlacedDocked) {
      dictationOverlayPlacedDocked = false;
      const clamped = clampOverlaySize(kind, size);
      const placement = resolveOverlayAnchor(kind, clamped);
      applyOverlayBounds(
        win,
        kind,
        resolveOverlayBounds({ ...placement, size: clamped }),
      );
      return;
    }
    if (kind === "dictation") {
      const resized = resolveCentredOverlayResize({
        workArea,
        size: clampOverlaySize(kind, size),
        current,
        remembered: dictationOverlayCentre,
      });
      dictationOverlayCentre = resized.remembered;
      applyOverlayBounds(win, kind, resized.bounds);
      return;
    }
    applyOverlayBounds(
      win,
      kind,
      resolveOverlayBounds({
        workArea,
        size: clampOverlaySize(kind, size),
        anchor: { bottom: current.y + current.height, left: current.x },
      }),
    );
  } catch (error) {
    console.error("[main] Failed to resize overlay:", error);
  }
}

/**
 * Adopt the ui settings the main process is responsible for.
 *
 * Called at bootstrap and on every `settings-changed` broadcast, so any writer
 * (Settings view, another window, a direct save) takes effect without the
 * renderer having to push each field separately.
 */
function applyUiSettings(settings: AppSettings | null | undefined): void {
  const allowChatGPT = settings?.privacy?.remoteProcessingEnabled === true;
  if (allowChatGPT !== chatgptRemoteProcessingEnabled) {
    chatgptRemoteProcessingEnabled = allowChatGPT;
    chatgptPlanController?.privacyChanged();
  }
  const resolved = resolveWindowUiSettings(settings);
  minimizeToTrayEnabled = resolved.minimizeToTray;
  alwaysOnTopEnabled = resolved.alwaysOnTop;
  showDictationOverlayEnabled = resolved.showDictationOverlay;
  showRecordingOverlayEnabled = resolved.showRecordingOverlay;
  dictationSoundsEnabled = resolved.dictationSounds;
  if (resolved.dictationPillDock !== dictationPillDock) {
    dictationPillDock = resolved.dictationPillDock;
    replaceDictationOverlayForDock();
  }
  const nextMuteEnabled = settings?.ui?.muteMediaWhileDictating === true;
  if (nextMuteEnabled !== muteMediaWhileDictatingEnabled) {
    muteMediaWhileDictatingEnabled = nextMuteEnabled;
    void mediaMute.onPhase(
      dictationPhase,
      nextMuteEnabled && !dictationMeetingAside && !mediaMuteQuitPending && !isQuitting,
    );
  }
  notificationSettings = resolveNotificationSettings(settings);
  localToolsEnabled = settings?.automation?.localToolsEnabled === true;
  const nextCalendarDisconnected = settings?.meetings?.calendarDisconnected === true;
  if (nextCalendarDisconnected !== calendarDisconnected) {
    calendarDisconnected = nextCalendarDisconnected;
    // Drop the events already held, not just stop fetching new ones.
    macosCalendarRuntime?.invalidate();
    syncDictationCalendarNames(true);
  }
  const nextCalendarNamesEnabled = settings?.transcription?.dictationCalendarNames === true;
  if (nextCalendarNamesEnabled !== dictationCalendarNamesEnabled) {
    dictationCalendarNamesEnabled = nextCalendarNamesEnabled;
    syncDictationCalendarNames(true);
  }
  const nextContactNamesEnabled = settings?.transcription?.dictationContactNames === true;
  if (nextContactNamesEnabled !== dictationContactNamesEnabled) {
    dictationContactNamesEnabled = nextContactNamesEnabled;
    syncDictationContactNames(true);
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setAlwaysOnTop(alwaysOnTopEnabled);
  }
}

// Re-place a showing dictation pill after its dock changes. The renderer also
// resizes it into its new shape, which re-places it again through the same
// path; doing it here as well covers a move between two sides, where the size
// does not change.
function replaceDictationOverlayForDock(): void {
  const overlay = findWindowByLabel(OVERLAY_LABELS.dictation);
  if (!overlay || overlay.isDestroyed() || !overlay.isVisible()) {
    return;
  }
  const [width, height] = overlay.getSize();
  resizeOverlayKeepingBottomEdge(overlay, "dictation", { width, height });
}

let mainSettingsWriteTail: Promise<unknown> = Promise.resolve();

function updateMainSettings(
  bridge: IpcBridge,
  mutate: (settings: AppSettings) => void,
): Promise<void> {
  const write = mainSettingsWriteTail.catch(() => undefined).then(async () => {
    const before = (await bridge.invoke("get_settings")) as AppSettings;
    const patch = editSettings(before, mutate);
    if (patch.operations.length > 0) {
      await bridge.invoke("save_settings", { patch: patch.operations, preserveSavedPrompts: true });
    }
  });
  mainSettingsWriteTail = write;
  return write;
}

function persistDictationPillDock(dock: OverlayDock): void {
  if (!ipcBridge) {
    return;
  }
  const bridge = ipcBridge;
  void updateMainSettings(bridge, (settings) => {
    settings.ui ??= {};
    settings.ui.dictationPillDock = dock;
  }).catch((error) => {
    console.error("[main] Failed to save the dictation pill position:", error);
  });
}

// The end of a drag of the dictation pill. Dropped within reach of a side it
// docks there; dropped anywhere else it goes back to the bottom placement at
// the position it was dragged to (which the `moved` handler has already
// saved). macOS reports `moved` all through a drag and nothing at the end, so
// the drag counts as over once the window has been still for a moment. Only
// user drags get here (see `overlayUserDragging`); a drag that pauses and
// carries on keeps its flag, so the drop settles again where it lands.
function settleDictationOverlayDrag(overlay: BrowserWindow): void {
  if (overlay.isDestroyed()) {
    return;
  }
  const placement = overlayPlacements.get("dictation");
  if ((placement?.displayMode ?? "minimal") !== "minimal") {
    return;
  }
  const bounds = overlay.getBounds();
  const { workArea } = screen.getDisplayNearestPoint({
    x: Math.round(bounds.x + bounds.width / 2),
    y: Math.round(bounds.y + bounds.height / 2),
  });
  const dock = resolveOverlayDockOnRelease({ workArea, bounds });
  if (dock !== "bottom") {
    // A docked pill is not a dragged position: going back to "bottom" later
    // should find the default placement, not a spot against the side.
    overlayPlacements.set(
      "dictation",
      placement?.displayMode ? { displayMode: placement.displayMode } : {},
    );
    scheduleOverlayPlacementSave();
  }
  const changed = dock !== dictationPillDock;
  dictationPillDock = dock;
  if (dock !== "bottom") {
    replaceDictationOverlayForDock();
  }
  if (changed) {
    persistDictationPillDock(dock);
  }
}

function dictationOverlayIsVisible(): boolean {
  if (!showDictationOverlayEnabled) {
    return false;
  }
  const overlay = findWindowByLabel("dictation-overlay");
  return Boolean(overlay && !overlay.isDestroyed() && overlay.isVisible());
}

function mainWindowIsFocused(): boolean {
  return Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isFocused());
}

function requestMeetingRecording(call?: CallCaptureRequest): void {
  showAndFocusMainWindow();
  if (call) {
    // App parks this request until Recordings mounts, then opens consent.
    broadcastRendererEvent("meeting-call-capture-requested", call);
    return;
  }
  broadcastRendererEvent("meeting-start-requested", {});
}

/**
 * Show one notification and route its body click or Record action.
 *
 * The first notification an install ever shows is what makes macOS ask the
 * reader whether Plainsong may notify at all; nothing here asks ahead of
 * time. A click brings the main window up and asks the renderer for the view
 * the news is about through `main-view-requested`.
 * The Record action hands the renderer the prefill for the consent dialog.
 */
function presentNotification(notification: PlainsongNotification): void {
  if (recentNotificationKeys.includes(notification.dedupeKey)) {
    return;
  }
  recentNotificationKeys.push(notification.dedupeKey);
  if (recentNotificationKeys.length > RECENT_NOTIFICATION_KEYS_MAX) {
    recentNotificationKeys.shift();
  }
  if (!Notification.isSupported()) {
    return;
  }
  try {
    const note = new Notification({
      title: notification.title,
      body: notification.body,
      ...(process.platform === "darwin" ? { actions: notification.actions } : {}),
    });
    // Held until the banner is done with. Nothing else in the main process
    // refers to a shown notification, so without this the object — and the
    // click handler that is the whole point of a "Zoom call started" banner —
    // is eligible for collection the moment `presentNotification` returns.
    liveNotifications.add(note);
    const release = () => {
      liveNotifications.delete(note);
    };
    bindNotificationActions(note, notification, {
      openView: (focus) => {
        showAndFocusMainWindow();
        broadcastRendererEvent("main-view-requested", {
          view: focus.view,
          recordingId: focus.view === "recordings" ? focus.recordingId : null,
        });
      },
      recordMeeting: requestMeetingRecording,
      release,
    });
    note.show();
  } catch (error) {
    console.warn("[main] could not show a notification", error);
  }
}

function showOverlayWindow(win: BrowserWindow): void {
  positionOverlayOnActiveDisplay(win);
  if (process.platform === "darwin") {
    // To float over full-screen apps Electron flips the whole app to a UI
    // element and back, which briefly hides Plainsong's windows and hands
    // focus to the app behind (Finder, after a DMG install). When a Plainsong
    // window is focused (a dictation started from the app itself) there is no
    // full-screen app to cover, so skip the flip and keep the focus.
    win.setVisibleOnAllWorkspaces(true, {
      visibleOnFullScreen: true,
      skipTransformProcessType: BrowserWindow.getFocusedWindow() !== null,
    });
  }
  win.setAlwaysOnTop(true, "screen-saver");
  win.showInactive();
}

function createOverlayWindow(kind: OverlayKind): BrowserWindow {
  const overlay =
    kind === "dictation"
      ? createDictationOverlayWindow()
      : createRecordingOverlayWindow();
  (overlay as BrowserWindow & { _label?: string })._label = OVERLAY_LABELS[kind];
  configureWindowSecurity(overlay);
  // The dictation HUD is mostly transparent padding around a small card.
  // Without click-through that band swallows clicks meant for the app
  // underneath; hit testing is re-enabled from the renderer only while the
  // pointer is over the card itself (see __window_set_ignore_mouse_events__).
  // The recording chip has no such handler yet, so it stays hit-testable
  // rather than becoming silently uninteractive.
  if (kind === "dictation") {
    overlay.setIgnoreMouseEvents(true, { forward: true });
  }

  overlay.on("will-move", () => {
    overlayUserDragging.add(kind);
  });

  overlay.on("moved", () => {
    if (overlay.isDestroyed()) {
      return;
    }
    const bounds = overlay.getBounds();
    const programmatic = lastProgrammaticOverlayOrigin.get(kind);
    if (programmatic && programmatic.x === bounds.x && programmatic.y === bounds.y) {
      return;
    }
    if (!overlayUserDragging.has(kind)) {
      return;
    }
    overlayPlacements.set(kind, {
      ...overlayPlacements.get(kind),
      bottom: bounds.y + bounds.height,
      left: bounds.x,
      ...(kind === "dictation" ? { width: bounds.width } : {}),
    });
    scheduleOverlayPlacementSave();
    if (kind === "dictation") {
      if (dictationDragSettleTimer) {
        clearTimeout(dictationDragSettleTimer);
      }
      dictationDragSettleTimer = setTimeout(() => {
        dictationDragSettleTimer = null;
        settleDictationOverlayDrag(overlay);
      }, 300);
    }
  });

  const query = { overlay: kind };
  if (devServerUrlIsUsable) {
    void overlay.loadURL(`${devServerUrl}?overlay=${kind}`);
  } else {
    void overlay.loadURL(rendererUrl(query));
  }

  return overlay;
}

// The dictation overlay is created (hidden) at bootstrap so the first hotkey
// press shows an already-mounted React tree instead of waiting on a cold boot
// behind did-finish-load; the meeting overlay is created here on first use.
function getOrCreateOverlayWindow(kind: OverlayKind): BrowserWindow {
  const existing = findWindowByLabel(OVERLAY_LABELS[kind]);
  if (existing && !existing.isDestroyed()) {
    return existing;
  }
  return createOverlayWindow(kind);
}

function prepareOverlayWindows(): void {
  if (overlayWarmupTimer) {
    clearTimeout(overlayWarmupTimer);
    overlayWarmupTimer = null;
  }
  if (isQuitting) return;
  if (!overlayDisplayListenersInstalled) {
    overlayDisplayListenersInstalled = true;
    // macOS moves windows off a display that goes away or changes size. Those
    // moves are not drags, even if a drag flag is still set from earlier.
    screen.on("display-added", forgetOverlayDrags);
    screen.on("display-removed", forgetOverlayDrags);
    screen.on("display-metrics-changed", forgetOverlayDrags);
  }
  // Only the dictation pill is pre-created: it must appear the instant the
  // hotkey is pressed. The meeting chip is created when a meeting first shows
  // it (getOrCreateOverlayWindow), behind the "Preparing meeting audio" phase,
  // so an app that is never used for a meeting does not keep a third renderer
  // resident (about 25 MB in the packaged footprint gate).
  try {
    getOrCreateOverlayWindow("dictation");
  } catch (error) {
    console.error("[main] Failed to pre-create dictation overlay window:", error);
  }
}

/**
 * A file name a reader can recognise a week later, with no account name in it.
 */
function supportBundleFileName(): string {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  return `plainsong-support-bundle-${stamp}.zip`;
}

/** Hardware and OS facts, none of which name the reader. */
function supportBundleHost(): Record<string, unknown> {
  const cpus = os.cpus();
  return {
    platform: process.platform,
    osRelease: os.release(),
    arch: process.arch,
    logicalCpus: cpus.length,
    cpuModel: cpus[0]?.model ?? null,
    memoryGiB: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
  };
}

/**
 * What this build can prove about itself.
 *
 * Not a signed release receipt -- Plainsong does not ship one into the app
 * bundle yet -- so this says only what the running process knows: its version,
 * the runtimes under it, and whether it is a packaged app at all.
 */
function supportBundleBuildIdentity(): Record<string, unknown> {
  return {
    appVersion: app.getVersion(),
    packaged: app.isPackaged,
    electron: process.versions.electron ?? null,
    chrome: process.versions.chrome ?? null,
    node: process.versions.node ?? null,
    note: "Plainsong does not embed a signed release receipt in the app bundle; these are the versions the running process reports.",
  };
}

async function handleLocalCommand(
  event: IpcMainInvokeEvent,
  command: string,
  args: unknown
): Promise<{ handled: boolean; result?: unknown }> {
  const senderWindow = BrowserWindow.fromWebContents(event.sender);
  if (command === "get_dictation_overlay_state" && ipcBridge) {
    const snapshot = await ipcBridge.invoke(command, args);
    if (snapshot && typeof snapshot === "object") {
      return { handled: true, result: { ...snapshot, ...dictationShortcutSignalRuntime.getActivationState() } };
    }
    return { handled: true, result: snapshot };
  }

  /**
   * Gate every native modal this handler can open.
   *
   * A modal is parented to the window that asked for it and blocks that window
   * until it is dismissed, and neither fact was checked here. Any window could
   * ask — including a hidden, non-focusable overlay, which parents a modal to a
   * window the user cannot see or dismiss — and nothing required a user
   * gesture, so a renderer could put an unprompted folder picker carrying
   * Plainsong's name in front of the user at any moment. `begin_meeting_capture`
   * already had both guards; the storage-location commands, which are the ones
   * that hand a directory to a privileged sidecar approval, did not.
   *
   * The gesture is consumed BEFORE the dialog opens, and is single-use: two
   * dialogs need two clicks.
   */
  const requireMainWindowGesture = (action: string): BrowserWindow => {
    if (!senderWindow || senderWindow !== mainWindow) {
      throw new Error(`${action} can only be requested from the main Plainsong window`);
    }
    const route = event.senderFrame?.url ?? senderWindow.webContents.getURL();
    captureAdmission.consume(senderWindow.id, route);
    return senderWindow;
  };

  const chooseDirectory = async (
    parent: BrowserWindow,
    title: string,
  ): Promise<string | null> => {
    const result = await dialog.showOpenDialog(parent, {
      title,
      buttonLabel: "Choose folder",
      properties: ["openDirectory", "createDirectory"],
    });
    return result.canceled ? null : (result.filePaths[0] ?? null);
  };

  switch (command) {
    case "get_sidecar_runtime_status": {
      return { handled: true, result: ipcBridge?.getRuntimeStatus() ?? { ready: false } };
    }
    case "retry_sidecar_with_credential_access": {
      requireMainWindowGesture("Unlocking secure storage");
      if (!ipcBridge) throw new Error("The local engine is not ready to retry.");
      ipcBridge.retryWithCredentialAccess();
      return { handled: true, result: { accepted: true } };
    }
    case "chatgpt_get_status": {
      if (!senderWindow || senderWindow !== mainWindow) throw new Error("ChatGPT account controls require the main Plainsong window.");
      return { handled: true, result: chatgptPlanController?.cachedStatus() ?? { loaded: false, accounts: [], models: [], modelsReady: false } };
    }
    case "chatgpt_refresh":
    case "chatgpt_connect":
    case "chatgpt_select_account":
    case "chatgpt_sign_out":
    case "chatgpt_cancel_connect": {
      requireMainWindowGesture("Managing your ChatGPT account");
      if (!chatgptPlanController) throw new Error("ChatGPT account controls are not ready. Try again.");
      const payload = (args ?? {}) as { clientId?: unknown };
      if (payload.clientId !== undefined && (typeof payload.clientId !== "string" || !/^[A-Za-z0-9_-]{1,256}$/.test(payload.clientId))) throw new Error("Choose a valid saved ChatGPT account.");
      const clientId = payload.clientId as string | undefined;
      let result;
      if (command === "chatgpt_refresh") result = await chatgptPlanController.refresh();
      else if (command === "chatgpt_connect") result = await chatgptPlanController.connect(clientId);
      else if (command === "chatgpt_sign_out") result = await chatgptPlanController.signOut(clientId);
      else if (command === "chatgpt_cancel_connect") result = chatgptPlanController.cancelConnect();
      else { if (!clientId) throw new Error("Choose a saved ChatGPT account."); result = await chatgptPlanController.select(clientId); }
      return { handled: true, result };
    }
    case "transform_selected_text":
    case "capture_selected_text_for_playback": {
      if (!senderWindow || senderWindow !== mainWindow || !senderWindow.isFocused()) {
        throw new Error(
          "Selected text actions require the focused main Plainsong window",
        );
      }
      if (!ipcBridge) {
        throw new Error("Selected text service is not ready");
      }
      const commandKey = args && typeof args === "object" && "commandKey" in args
        ? args.commandKey : undefined;
      if (command === "transform_selected_text" && typeof commandKey !== "string") {
        throw new Error("Choose a selected-text action");
      }
      const route = event.senderFrame?.url ?? senderWindow.webContents.getURL();
      const grant = captureAdmission.consume(senderWindow.id, route);
      await ipcBridge.invoke("register_capture_admission", { nonce: grant.nonce });
      return {
        handled: true,
        result: await ipcBridge.invokeSidecar(command, {
          ...(command === "transform_selected_text" ? { commandKey } : {}),
          admissionNonce: grant.nonce,
        }),
      };
    }
    case "__window_set_size__": {
      if (!senderWindow) {
        return { handled: true, result: null };
      }
      const payload = (args ?? {}) as { width?: unknown; height?: unknown };
      // NaN and Infinity both satisfy `typeof x === "number"`, which was the
      // only guard here.
      if (
        !isFiniteWindowNumber(payload.width) ||
        !isFiniteWindowNumber(payload.height)
      ) {
        return { handled: true, result: null };
      }
      const size = { width: payload.width, height: payload.height };
      const overlayKind = getOverlayKind(senderWindow);
      if (overlayKind) {
        resizeOverlayKeepingBottomEdge(senderWindow, overlayKind, size);
      } else {
        // The main window is resizable and has no persisted bounds, so a size
        // larger than the display it is on cannot be recovered from without a
        // relaunch. Clamp to the work area of the display the window actually
        // occupies, not the primary display.
        const [minWidth, minHeight] = senderWindow.getMinimumSize();
        const { workArea } = screen.getDisplayMatching(senderWindow.getBounds());
        const clamped = clampWindowSizeToWorkArea(size, workArea, {
          width: minWidth,
          height: minHeight,
        });
        senderWindow.setSize(clamped.width, clamped.height, true);
      }
      return { handled: true, result: null };
    }
    case "__window_set_ignore_mouse_events__": {
      // The overlay is a transparent band around a small card; the renderer
      // re-enables hit testing only while the pointer is over the card itself.
      if (!senderWindow || !getOverlayKind(senderWindow)) {
        return { handled: true, result: null };
      }
      const payload = (args ?? {}) as { ignore?: unknown };
      senderWindow.setIgnoreMouseEvents(payload.ignore !== false, { forward: true });
      return { handled: true, result: null };
    }
    case "__overlay_notes_focus__": {
      // Only the meeting overlay has a Live notes box to type into.
      const recordingOverlay = findWindowByLabel(OVERLAY_LABELS.recording);
      if (!senderWindow || senderWindow !== recordingOverlay) {
        return { handled: true, result: false };
      }
      return {
        handled: true,
        result: setOverlayNotesFocus(senderWindow, parseOverlayNotesFocusRequest(args)),
      };
    }
    case "__overlay_copy_text__": {
      const authorizedOverlay = senderWindow !== null && (
        senderWindow === findWindowByLabel(OVERLAY_LABELS.dictation) ||
        senderWindow === findWindowByLabel(OVERLAY_LABELS.recording)
      );
      const result = await copyOverlayText(args, authorizedOverlay, (text) => clipboard.writeText(text));
      return { handled: true, result };
    }
    case "__overlay_placement__": {
      const kind = getOverlayKind(senderWindow);
      return {
        handled: true,
        result: kind ? (overlayPlacements.get(kind) ?? null) : null,
      };
    }
    case "__overlay_set_display_mode__": {
      // Records the mode ONLY. Toggling Compact/Expand is cosmetic; inventing a
      // {bottom,left} from the window's current bounds here would be
      // indistinguishable from a drag afterwards and would pin the HUD to one
      // display permanently.
      const kind = getOverlayKind(senderWindow);
      const payload = (args ?? {}) as { displayMode?: unknown };
      if (kind && typeof payload.displayMode === "string") {
        overlayPlacements.set(
          kind,
          withOverlayDisplayMode(
            overlayPlacements.get(kind),
            payload.displayMode,
          ),
        );
        scheduleOverlayPlacementSave();
      }
      return { handled: true, result: null };
    }
    case "__window_set_position__": {
      // Only the overlays move themselves — they are the windows this process
      // positions programmatically anyway. The main window's position belongs
      // to the user: it is not persisted, so a renderer that could park it
      // off-screen made the app unusable until it was quit and relaunched, and
      // no renderer code has ever needed to move it.
      const overlayKind = senderWindow ? getOverlayKind(senderWindow) : null;
      if (!senderWindow || !overlayKind) {
        return { handled: true, result: null };
      }
      const payload = (args ?? {}) as { x?: unknown; y?: unknown };
      if (!isFiniteWindowNumber(payload.x) || !isFiniteWindowNumber(payload.y)) {
        return { handled: true, result: null };
      }
      // Route through the same bottom-anchored clamp every other overlay move
      // uses, so the window stays inside the work area of the display it is
      // being moved to and `moved` is not mistaken for a user drag.
      const x = Math.round(payload.x);
      const y = Math.round(payload.y);
      const current = senderWindow.getBounds();
      const { workArea } = screen.getDisplayNearestPoint({ x, y });
      applyOverlayBounds(
        senderWindow,
        overlayKind,
        resolveOverlayBounds({
          workArea,
          size: { width: current.width, height: current.height },
          anchor: { bottom: y + current.height, left: x },
        }),
      );
      return { handled: true, result: null };
    }
    case "__window_hide__":
      senderWindow?.hide();
      return { handled: true, result: null };
    case "__window_show__": {
      if (!senderWindow) {
        return { handled: true, result: null };
      }
      // An overlay may only put itself on screen while the main process still
      // believes that overlay is enabled. Honoring the renderer unconditionally
      // made showInactive() an always-on-top, visible-on-full-screen window the
      // user had explicitly turned off — see overlayVisibilityAllowed.
      const overlayKind = getOverlayKind(senderWindow);
      if (
        overlayKind &&
        !overlayVisibilityAllowed(overlayKind, {
          showDictationOverlay: showDictationOverlayEnabled,
          showRecordingOverlay: showRecordingOverlayEnabled,
        })
      ) {
        return { handled: true, result: null };
      }
      senderWindow.showInactive();
      return { handled: true, result: null };
    }
    case "__window_start_drag__":
      // Dragging is handled through CSS app-region on Electron.
      return { handled: true, result: null };
    case "check_for_updates":
      return { handled: true, result: await checkForUpdatesInElectron() };
    case "install_update":
      await installUpdateInElectron();
      return { handled: true, result: null };
    case "get_update_status":
      return {
        handled: true,
        result: { ...updateStatus, pinnedChannel: pinnedUpdaterChannel(app.getVersion()) },
      };
    case "get_dictation_shortcut_capability_status":
      return {
        handled: true,
        result: { nativeShortcutAvailable, bindingIssues: dictationBindingIssues },
      };
    case "get_shortcut_conflicts":
      return {
        handled: true,
        result: { conflicts: shortcutConflicts },
      };
    case "get_calendar_snapshot": {
      // Reads the stored TCC answer and, only if it is already "authorized",
      // the events. It cannot prompt — see macos-calendar-runtime.ts — so it is
      // safe for the Meetings view to call on mount, which is what lets the
      // "Connect your calendar" card know it has something to offer.
      const payload = (args ?? {}) as { forceRefresh?: unknown };
      if (dictationCalendarNamesEnabled) syncDictationCalendarNames(false);
      return {
        handled: true,
        result: await getMacosCalendarRuntime().readSnapshot({
          forceRefresh: payload.forceRefresh === true,
        }),
      };
    }
    case "request_calendar_access": {
      // The one path that can raise the macOS calendar prompt, so it is gated
      // the same way the folder pickers are: it must come from the main window
      // and it consumes a real user gesture. Calendar access is additive
      // convenience; asking for it unprompted at launch is exactly the
      // behaviour this feature was scoped to avoid.
      requireMainWindowGesture("Connecting your calendar");
      // A spelling opt-in may reconnect a previously disconnected calendar.
      // Consume the gesture first; the renderer saves its choice after the answer.
      const reconnect = args !== null && typeof args === "object" &&
        "reconnect" in args && args.reconnect === true;
      const runtime = reconnect && calendarDisconnected
        ? createMacosCalendarRuntime({ platform: process.platform, helperPath: getNativeCalendarHelperPath() })
        : getMacosCalendarRuntime();
      return { handled: true, result: await runtime.requestAccess() };
    }
    case "get_contacts_access_status":
      // Reads the stored Contacts answer only; it cannot prompt.
      return { handled: true, result: await getContactNamesSync().status() };
    case "request_contacts_access": {
      // The one path that can raise the macOS Contacts prompt, gated like the
      // calendar request: the main window and a real click, never at launch.
      requireMainWindowGesture("Using names from Contacts");
      return { handled: true, result: await getContactNamesSync().requestAccess() };
    }
    case "open_calendar_privacy_settings": {
      // Deliberately not routed through the sidecar's open_permission_settings:
      // that helper falls back to the Accessibility pane for a section it does
      // not know, and sending someone looking for the Calendars switch to the
      // Accessibility list is worse than offering no button at all.
      //
      // Gated like the dialogs above it, and for the same reason. This does not
      // open a modal, but it does yank System Settings to the foreground, and
      // an ungated version could be driven from a hidden overlay to do that
      // repeatedly — the unprompted-native-surface failure Wave 1 closed for
      // the folder pickers. It is also the only direct `shell.openExternal`
      // call outside the vetted https egress path (external-url-policy.ts), so
      // it needs to be provably reachable by a person and nothing else.
      requireMainWindowGesture("Opening calendar privacy settings");
      if (process.platform !== "darwin") {
        return { handled: true, result: false };
      }
      await shell.openExternal(
        "x-apple.systempreferences:com.apple.preference.security?Privacy_Calendars",
      );
      return { handled: true, result: true };
    }
    case "get_cli_tool_status":
      return { handled: true, result: currentCliToolStatus() };
    case "install_cli_tool": {
      // Writes outside the app's own data: a real click in the main window,
      // consumed before anything touches /usr/local/bin.
      requireMainWindowGesture("Installing the command-line tool");
      return { handled: true, result: installCliTool() };
    }
    case "select_export_location": {
      // Settings > Meetings asks for a notes folder through the same picker;
      // the sidecar keeps that approval apart from the export default.
      const forNotes =
        typeof args === "object" && args !== null && "forNotes" in args && args.forNotes === true;
      const parent = requireMainWindowGesture(
        forNotes ? "Choosing a notes folder" : "Choosing an export folder",
      );
      const selectedPath = await chooseDirectory(
        parent,
        forNotes ? "Choose a folder for meeting notes" : "Choose a dedicated export folder",
      );
      if (!selectedPath) {
        return { handled: true, result: null };
      }
      if (!ipcBridge) {
        throw new Error("Storage approval service is not ready");
      }
      return {
        handled: true,
        result: await ipcBridge.invokeSidecar("approve_export_location_privileged", {
          path: selectedPath,
          forNotes,
        }),
      };
    }
    case "select_audio_file_to_import": {
      // The renderer never names a path. It asks for the picker; the path the
      // user chooses goes straight from this handler to the sidecar, so a
      // compromised renderer cannot hand the sidecar a file of its choosing.
      const parent = requireMainWindowGesture("Importing an audio file");
      if (!ipcBridge) {
        throw new Error("Audio import service is not ready");
      }
      const selection = await dialog.showOpenDialog(parent, {
        title: "Choose an audio file to transcribe",
        buttonLabel: "Import audio",
        properties: ["openFile"],
        filters: [
          {
            name: "Audio and video",
            extensions: IMPORTABLE_AUDIO_EXTENSIONS,
          },
        ],
      });
      const selectedPath = selection.canceled ? null : (selection.filePaths[0] ?? null);
      if (!selectedPath) {
        return { handled: true, result: null };
      }
      return {
        handled: true,
        result: await ipcBridge.invokeSidecar("import_audio_file", {
          path: selectedPath,
        }),
      };
    }
    case "preview_support_bundle": {
      // Read-only: says what a bundle would contain and how it would be
      // redacted, so the reader decides before a file exists. No gesture is
      // required because nothing is written and no dialog is opened.
      if (!ipcBridge) {
        throw new Error("Diagnostics service is not ready");
      }
      const description = (await ipcBridge.invokeSidecar(
        "describe_support_bundle",
        {},
      )) as Record<string, unknown>;
      return {
        handled: true,
        result: {
          ...description,
          logLineCount: diagnosticLogBuffer.size,
          suggestedFileName: supportBundleFileName(),
        },
      };
    }
    case "create_support_bundle": {
      // Gated like every other native modal in this handler, and for the same
      // reason. The renderer never names the path: it asks for the picker, and
      // the path the reader chooses goes from here straight to the sidecar.
      const parent = requireMainWindowGesture("Creating a support bundle");
      if (!ipcBridge) {
        throw new Error("Diagnostics service is not ready");
      }
      const selection = await dialog.showSaveDialog(parent, {
        title: "Save the support bundle",
        buttonLabel: "Save bundle",
        defaultPath: path.join(app.getPath("desktop"), supportBundleFileName()),
        filters: [{ name: "Zip archive", extensions: ["zip"] }],
        properties: ["createDirectory", "showOverwriteConfirmation"],
      });
      const targetPath = selection.canceled ? null : (selection.filePath ?? null);
      if (!targetPath) {
        return { handled: true, result: null };
      }
      return {
        handled: true,
        result: await ipcBridge.invokeSidecar("write_support_bundle_privileged", {
          targetPath,
          host: supportBundleHost(),
          buildIdentity: supportBundleBuildIdentity(),
          logLines: diagnosticLogBuffer.snapshot(),
        }),
      };
    }
    case "select_backup_location": {
      const parent = requireMainWindowGesture("Choosing a backup folder");
      const selectedPath = await chooseDirectory(
        parent,
        "Choose a dedicated backup folder",
      );
      if (!selectedPath) {
        return { handled: true, result: null };
      }
      if (!ipcBridge) {
        throw new Error("Storage approval service is not ready");
      }
      return {
        handled: true,
        result: await ipcBridge.invokeSidecar("approve_backup_location_privileged", {
          path: selectedPath,
        }),
      };
    }
    case "select_cloud_backup_location": {
      const request = parseCloudLocationRequest(args);
      if (!ipcBridge) {
        throw new Error("Storage approval service is not ready");
      }
      // One gesture for this command, whichever of the two dialogs it opens.
      const parent = requireMainWindowGesture("Choosing a cloud backup destination");
      if (request.provider === "i_cloud") {
        const selectedPath = await chooseDirectory(
          parent,
          "Choose an iCloud backup folder",
        );
        if (!selectedPath) {
          return { handled: true, result: null };
        }
        return {
          handled: true,
          result: await ipcBridge.invokeSidecar(
            "approve_cloud_backup_location_privileged",
            {
              provider: request.provider,
              path: selectedPath,
              folder: request.folder,
            },
          ),
        };
      }

      const messageOptions: Electron.MessageBoxOptions = {
        type: "warning",
        title: "Confirm cloud backup destination",
        message: "Allow this cloud destination?",
        detail: cloudLocationConfirmationDetail(request),
        buttons: ["Cancel", "Allow destination"],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      };
      const confirmation = await dialog.showMessageBox(parent, messageOptions);
      if (confirmation.response !== 1) {
        return { handled: true, result: null };
      }
      return {
        handled: true,
        result: await ipcBridge.invokeSidecar(
          "approve_cloud_backup_location_privileged",
          {
            provider: request.provider,
            remoteName: request.remoteName,
            folder: request.folder,
          },
        ),
      };
    }
    case "begin_calendar_meeting_capture":
    case "begin_meeting_capture": {
      if (!senderWindow || senderWindow !== mainWindow) {
        throw new Error("Meeting capture can only start from the main Plainsong window");
      }
      if (!ipcBridge) {
        throw new Error("Meeting capture service is not ready");
      }
      const calendarPayload = (args ?? {}) as { conferenceUrl?: unknown };
      const joinUrl = command === "begin_calendar_meeting_capture"
        ? calendarConferenceUrl(calendarPayload.conferenceUrl)
        : null;
      if (command === "begin_calendar_meeting_capture" && !joinUrl) {
        throw new Error("The calendar meeting link is invalid");
      }
      const route = event.senderFrame?.url ?? senderWindow.webContents.getURL();
      const grant = captureAdmission.consume(senderWindow.id, route);
      // Registering the nonce is what makes the sidecar's admission check
      // real: from the first registered nonce onward it refuses any proof it
      // did not mint here, single-use, within the TTL.
      await ipcBridge.invoke("register_capture_admission", { nonce: grant.nonce });
      const payload = (args ?? {}) as { options?: unknown };
      const suppliedOptions =
        payload.options && typeof payload.options === "object"
          ? (payload.options as Record<string, unknown>)
          : {};
      const result = (await ipcBridge.invoke("start_recording", {
        options: {
          ...suppliedOptions,
          consentPromptShown: true,
          admissionNonce: grant.nonce,
        },
      })) as { recordingId?: unknown };
      if (typeof result?.recordingId !== "string" || !result.recordingId) {
        throw new Error("Meeting capture did not return a recording ID");
      }
      if (activeMeetingRecordingId !== result.recordingId) {
        // Its lifecycle events normally arrive first and already made it the
        // active meeting; if not, it is starting, whatever the meeting before
        // it (perhaps still transcribing) was doing.
        activeMeetingRecordingId = result.recordingId;
        activeMeetingPhase = "preparing";
      }
      activeMeetingPhase ??= "preparing";
      refreshTray();
      if (joinUrl) {
        let joinOpened = false;
        try {
          if (activeMeetingRecordingId === result.recordingId && !senderWindow.isDestroyed()) {
            await shell.openExternal(joinUrl);
          } else {
            throw new Error("Calendar capture is no longer active");
          }
          joinOpened = true;
        } catch {
          // Capture is already running. A browser failure must not undo it.
        }
        return { handled: true, result: { recordingId: result.recordingId, joinOpened } };
      }
      return { handled: true, result: result.recordingId };
    }
    case "end_meeting_capture": {
      if (!senderWindow) {
        throw new Error("Meeting capture stop requires a Plainsong window");
      }
      if (!ipcBridge) {
        throw new Error("Meeting capture service is not ready");
      }
      const route = event.senderFrame?.url ?? senderWindow.webContents.getURL();
      captureAdmission.consume(senderWindow.id, route);
      const payload = (args ?? {}) as { recordingId?: unknown };
      const requestedRecordingId =
        typeof payload.recordingId === "string" ? payload.recordingId : null;
      const recordingId = resolveMeetingStopId(
        activeMeetingRecordingId,
        requestedRecordingId,
      );
      await ipcBridge.invokeSidecar("stop_recording", { recordingId });
      return { handled: true, result: null };
    }
    case "pause_meeting_capture":
    case "resume_meeting_capture": {
      if (!senderWindow) {
        throw new Error("Changing meeting capture requires a Plainsong window");
      }
      if (!ipcBridge) {
        throw new Error("Meeting capture service is not ready");
      }
      const route = event.senderFrame?.url ?? senderWindow.webContents.getURL();
      captureAdmission.consume(senderWindow.id, route);
      if (!activeMeetingRecordingId) {
        throw new Error("There is no active meeting capture");
      }
      const sidecarCommand =
        command === "pause_meeting_capture" ? "pause_recording" : "resume_recording";
      return {
        handled: true,
        result: await ipcBridge.invokeSidecar(sidecarCommand, {
          recordingId: activeMeetingRecordingId,
        }),
      };
    }
    case "prepare_recording_playback": {
      // Main window only: the overlays have no transcript to play against, and
      // a token minted for a hidden window would be a token nobody can see.
      if (!senderWindow || senderWindow !== mainWindow) {
        throw new Error("Playback can only be prepared from the main Plainsong window");
      }
      if (!ipcBridge) {
        throw new Error("Playback service is not ready");
      }
      const payload = (args ?? {}) as { recordingId?: unknown };
      if (typeof payload.recordingId !== "string" || !payload.recordingId) {
        throw new Error("Playback needs a recording id");
      }
      let prepared;
      try {
        prepared = parsePreparedPlayback(
          await ipcBridge.invoke("prepare_recording_playback", {
            recordingId: payload.recordingId,
          }),
        );
      } catch (error) {
        // The sidecar may have registered a token anyway — a five-minute
        // timeout on a long decrypt is the case that happens — and its id
        // never reached anyone who could release it. Ask for the recording's
        // tokens by name so the plaintext is not pinned until the vault locks.
        void ipcBridge
          .invokeSidecar("release_recording_playback", {
            recordingId: payload.recordingId,
          })
          .catch((releaseError) => {
            console.warn("[playback] abandoned prepare not released", releaseError);
          });
        throw error;
      }
      playbackTokens.register(prepared.token, {
        path: prepared.path,
        recordingId: prepared.recordingId,
        protection: prepared.protection,
      });
      // The path stays in this process. The renderer gets the token and the
      // URL the protocol handler answers for it, nothing else.
      return {
        handled: true,
        result: {
          token: prepared.token,
          url: playbackUrl(prepared.token),
          recordingId: prepared.recordingId,
          protection: prepared.protection,
          durationSeconds: prepared.durationSeconds,
        },
      };
    }
    case "release_recording_playback": {
      const payload = (args ?? {}) as { token?: unknown };
      const released = playbackTokens.release(payload.token);
      if (!released || !ipcBridge) {
        return { handled: true, result: { released: false } };
      }
      return {
        handled: true,
        result: await ipcBridge.invoke("release_recording_playback", { token: payload.token }),
      };
    }
    default:
      return { handled: false };
  }
}

type DictationShortcutPhase =
  | "idle"
  | "primed"
  | "recording"
  | "stopping"
  | "transcribing"
  | "delivering"
  | "done"
  | "error";
type DictationShortcutSignal =
  | "pressed"
  | "released"
  | "cancelled"
  | "emergency_stop"
  | "watchdog_timeout";

// Stateful signal runtime: handles a hold-to-talk release that lands before
// the sidecar's phase "recording" event is observed (rapid tap) and arms a
// max-hold watchdog, so a dropped release can never leave the microphone
// recording forever. Observed dictation phases must be forwarded into
// runtime.onPhase (see ipcBridge.onEvent/onTerminated below) so the watchdog
// tracks the session it guards.
const dictationShortcutSignalRuntime = createDictationShortcutSignalRuntime({
  getPhase: () => dictationPhase as DictationShortcutPhase,
  getSessionId: () => dictationSessionId,
  invoke: (command, args) => {
    if (!ipcBridge) {
      return Promise.reject(new Error("IPC bridge is not ready"));
    }
    return ipcBridge.invoke(command, args);
  },
  log: qaLog,
  onLockChanged: (shortcutLocked) => {
    if (dictationSessionId !== null && dictationSessionCanCancel(dictationPhase)) {
      broadcastRendererEvent("dictation-state-changed", {
        phase: dictationPhase, sessionId: dictationSessionId, shortcutLocked,
        shortcutBindingId: dictationShortcutSignalRuntime.getActivationState().shortcutBindingId,
      });
    }
  },
});

const dictationEscapeFallback = createDictationEscapeFallback({
  register: (accelerator, callback) => globalShortcut.register(accelerator, callback),
  unregister: (accelerator) => globalShortcut.unregister(accelerator),
  cancel: (sessionId) => sessionId === dictationSessionId
    ? dictationShortcutSignalRuntime.handleSignal({ behavior: "toggle", capability: "press_only", signal: "cancelled" })
    : Promise.resolve(),
  onError: (error) => surfaceDictationShortcutFailure("dictation cancel", error),
});

function syncDictationCancelShortcut(): void {
  const active = dictationSessionCanCancel(dictationPhase) && dictationSessionId !== null;
  nativeShortcutController?.setSessionActive(active);
  dictationEscapeFallback.sync(active ? dictationSessionId : null, nativeShortcutAvailable);
}

async function handleDictationShortcutSignal(
  settings: AppSettings,
  signal: DictationShortcutSignal,
  binding?: DictationBinding,
  timing?: Pick<NativeShortcutRawEvent, "pressEpochMs" | "occurrenceEpochMs" | "modifierArmDelayMs">,
): Promise<void> {
  if (!ipcBridge) {
    return;
  }

  const settingsBehavior = resolveDictationShortcutBehavior(settings.transcription ?? {});
  // A binding may pin its own activation behavior (hold / toggle); "inherit"
  // and every non-binding signal (Escape, the VAD watchdog) use the setting.
  const behavior =
    binding?.action.kind === "dictation"
      ? resolveDictationBindingBehavior(binding.action.behavior, settingsBehavior)
      : settingsBehavior;
  const capability = resolveDictationShortcutCapability({
    nativeShortcutAvailable,
    behavior,
  });
  // A per-mode binding runs this one session under its mode; the selected
  // mode in Settings is left alone.
  const modeOverride =
    binding?.action.kind === "dictation"
      ? resolveDictationModeOverride(
          binding.action.modeId,
          settings.transcription?.dictationCustomModes ?? [],
        )
      : null;
  const startOptions = resolveDictationShortcutStartOptions(
    settings.transcription?.dictationProfile,
    modeOverride,
    dictationBindingSubmitsAfterInsert(binding),
  );
  await dictationShortcutSignalRuntime.handleSignal({
    behavior,
    capability,
    signal,
    startOptions,
    bindingId: binding?.id,
    ...timing,
    holdDoubleTapLocks: settings.transcription?.dictationDoubleTapToLock === true,
    holdTapLocks:
      settings.transcription?.dictationTapToLock !== false &&
      dictationBindingAllowsTapToLock(binding),
  });
}

/**
 * The mode a `cycleMode` binding lands on is persisted through the sidecar
 * (it is the same setting the Dictation view's profile tiles write), then
 * announced to the popup for a moment so the user knows what the next
 * dictation will run as.
 */
async function handleCycleDictationModeBinding(settings: AppSettings): Promise<void> {
  if (!ipcBridge) {
    return;
  }
  const transcription = settings.transcription ?? {};
  const next = cycleDictationMode(
    {
      modePreset: transcription.dictationModePreset ?? "voice",
      selectedCustomModeId: transcription.dictationSelectedCustomModeId ?? null,
    },
    transcription.dictationCustomModes ?? [],
  );
  await updateMainSettings(ipcBridge, (draft) => {
    draft.transcription ??= {};
    draft.transcription.dictationModePreset = next.modePreset;
    draft.transcription.dictationSelectedCustomModeId = next.selectedCustomModeId;
  });
  qaLog("dictation mode cycled", next);
  // A dictation overlay that had to be created for this notice has not
  // loaded its renderer yet, so a broadcast in the same tick lands before
  // `listen()` has registered anything and is simply dropped -- the notice
  // never appears, on exactly the launch where the user needs it most.
  let freshOverlay: BrowserWindow | null = null;
  if (showDictationOverlayEnabled) {
    const overlay = getOrCreateOverlayWindow("dictation");
    freshOverlay = overlay.webContents.isLoadingMainFrame() ? overlay : null;
    showOverlayWindow(overlay);
  }
  const payload = {
    modePreset: next.modePreset,
    selectedCustomModeId: next.selectedCustomModeId,
    label: next.label,
  };
  broadcastRendererEvent("dictation-mode-cycled", payload);
  if (freshOverlay) {
    resendOverlayEventWhenReady(freshOverlay, "dictation-mode-cycled", payload);
  }
}

async function handleDictationBindingTransition(
  settings: AppSettings,
  binding: DictationBinding,
  event: "down" | "up",
  timing?: Pick<NativeShortcutRawEvent, "pressEpochMs" | "occurrenceEpochMs" | "modifierArmDelayMs">,
): Promise<void> {
  const route = routeDictationBindingEvent({ binding, event });
  qaLog("dictation binding routed", { bindingId: binding.id, event, route });
  switch (route.kind) {
    case "dictation":
      await handleDictationShortcutSignal(settings, route.signal, binding, timing);
      return;
    case "cycleMode":
      await handleCycleDictationModeBinding(settings);
      return;
    case "cancel":
      await handleDictationShortcutSignal(settings, "cancelled");
      return;
    case "ignore":
      return;
  }
}

/**
 * Adopt a new dictation phase: the sidecar's, or one this process decides
 * (a hotkey failure, the error reset, a sidecar crash). Every change goes
 * through here so the output mute, the menu-bar clock and the tray always
 * follow the phase; a crash that bypassed the mute left the Mac muted.
 *
 * `sound` is the one this transition plays. The start sound plays before the
 * mute is scheduled, so it is heard; the done and error sounds wait until the
 * mute is undone, for the same reason.
 */
function applyDictationPhase(
  nextPhase: string,
  sound: DictationSound | null = null,
  startSoundDelayMs = 0,
): void {
  if (nextPhase === "primed" || nextPhase === "recording") {
    dictationLiveSince ??= Date.now();
  } else {
    dictationLiveSince = null;
  }
  if (nextPhase !== "recording" && pendingStartSound) {
    clearTimeout(pendingStartSound);
    pendingStartSound = null;
  }
  const muteEnabled = () =>
    muteMediaWhileDictatingEnabled && !dictationMeetingAside
      && activeMeetingPhase !== "recording" && activeMeetingPhase !== "stopping"
      && !mediaMuteQuitPending && !isQuitting;
  if (sound === "start" && startSoundDelayMs > 0) {
    // A Bluetooth headset swallows sound while it switches to its
    // microphone profile. Hold the tick until it can be heard, and hold the
    // output mute with it so the mute does not silence it either.
    if (pendingStartSound) clearTimeout(pendingStartSound);
    pendingStartSound = setTimeout(() => {
      pendingStartSound = null;
      if (dictationPhase !== "recording") return;
      playDictationSound("start");
      void mediaMute.onPhase("recording", muteEnabled());
    }, startSoundDelayMs);
  } else if (sound === "start") {
    playDictationSound(sound);
  }
  const restored = pendingStartSound && nextPhase === "recording"
    ? Promise.resolve()
    : mediaMute.onPhase(nextPhase, muteEnabled());
  if (sound && sound !== "start") {
    void restored.then(() => playDictationSound(sound));
  }
  dictationPhase = nextPhase;
  syncDictationCancelShortcut();
  refreshTray();
  dictationQuitGuard.onPhase(nextPhase);
}

function scheduleDictationErrorReset(): void {
  if (dictationShortcutFailureResetTimer) {
    clearTimeout(dictationShortcutFailureResetTimer);
  }
  dictationShortcutFailureResetTimer = setTimeout(() => {
    dictationShortcutFailureResetTimer = null;
    if (dictationPhase !== "error") {
      return;
    }
    applyDictationPhase("idle");
    dictationShortcutSignalRuntime.onPhase("idle");
    broadcastRendererEvent("dictation-state-changed", { phase: "idle" });
    BrowserWindow.getAllWindows()
      .filter((window) => getOverlayKind(window) === "dictation")
      .forEach((window) => window.hide());
  }, DICTATION_SHORTCUT_FAILURE_VISIBLE_MS);
}

function surfaceDictationShortcutFailure(source: string, error: unknown): void {
  console.error(`[shortcuts] ${source} failed`, error);
  // A rejected shortcut command does not end a live sidecar session.
  if (dictationSessionCanCancel(dictationPhase) || dictationPhase === "delivering") {
    if (dictationPhase === "stopping" || dictationPhase === "transcribing" || dictationPhase === "delivering") {
      const message = dictationShortcutFailureMessage(error);
      broadcastRendererEvent("dictation-source-notice", { message, durationMs: DICTATION_SHORTCUT_FAILURE_VISIBLE_MS });
      if (!dictationOverlayIsVisible() && notificationSettings.dictationFailures) {
        presentNotification({
          kind: "dictation_failed", title: "Dictation failed", body: message,
          focus: { view: "dictation" }, dedupeKey: `start:${dictationSessionId}`,
        });
      }
    }
    return;
  }
  const payload = {
    phase: "error",
    message: dictationShortcutFailureMessage(error),
  };
  applyDictationPhase("error");
  dictationShortcutSignalRuntime.onPhase("error");
  if (showDictationOverlayEnabled) {
    showOverlayWindow(getOrCreateOverlayWindow("dictation"));
  }
  broadcastRendererEvent("dictation-state-changed", payload);
  scheduleDictationErrorReset();
}

/**
 * Handle a `dictation-vad-signal` event from the sidecar. Three distinct signals share
 * this event name (see rust-sidecar/src/audio.rs). `max_duration_stop` takes the
 * same stop path as `silence_stop`; see electron/dictation-vad-signal.ts.
 *
 * - `silence_stop`: sustained silence was detected after speech during the active
 *   dictation session (the in-session `StreamingVadGate`/
 *   `drive_dictation_auto_stop_gate`, installed by `start_dictation`). Reuses the
 *   exact same stop path a manual toggle-stop takes (`stop_dictation` over the
 *   JSON-RPC bridge) so auto-stop behaves identically to a user-initiated stop
 *   regardless of activation mode (toggle, hold-to-talk, or hands-free).
 *
 * - `hands_free_start`: sustained speech was detected by the separate, always-on-
 *   when-enabled idle-time monitor (`AudioCapture::start_hands_free_monitor`), which
 *   only ever runs while no dictation session is active. Reuses the exact same start
 *   path the hotkey/native-helper activation flows call (`start_dictation` over the
 *   JSON-RPC bridge), so it passes through the identical `DictationSessionState::Idle`
 *   guard on the Rust side and can't double-start a session.
 */
async function handleDictationVadSignal(payload: unknown): Promise<void> {
  if (!ipcBridge) {
    return;
  }
  const signal =
    payload && typeof payload === "object" && "signal" in payload
      ? (payload as { signal?: unknown }).signal
      : undefined;

  const vadStop = resolveDictationVadStop(payload, {
    phase: dictationPhase,
    sessionId: dictationSessionId,
  });
  if (vadStop) {
    qaLog("dictation vad auto-stop", { phase: dictationPhase, signal });
    await ipcBridge.invoke("stop_dictation", {
      stopReason: vadStop.stopReason,
      ...(vadStop.sessionId !== null ? { sessionId: vadStop.sessionId } : {}),
    });
    return;
  }
  if (signal === "silence_stop" || signal === "max_duration_stop") {
    qaLog("dictation vad auto-stop dropped (not recording or stale session)", {
      phase: dictationPhase,
      signal,
      activeSessionId: dictationSessionId,
    });
    return;
  }

  if (signal === "hands_free_start") {
    // Only start from a genuinely idle-like phase; avoids racing a stale signal
    // (e.g. emitted just before the monitor was stopped for an in-flight start
    // from another activation path) into double-starting a session. The Rust side
    // additionally re-checks `DictationSessionState::Idle` itself, so this is
    // defense-in-depth, not the only guard.
    if (dictationPhase !== "idle" && dictationPhase !== "done" && dictationPhase !== "error") {
      return;
    }
    qaLog("dictation hands-free auto-start", { phase: dictationPhase, signal });
    // `handsFreeTrigger` is what entitles this start — and only this start — to
    // be seeded from the monitor's pre-roll ring. The sidecar stops the monitor
    // on every start, so the ring is always fresh; without the flag a hotkey
    // press would splice the two seconds before the press onto the transcript.
    await dictationShortcutSignalRuntime.startHandsFree({
      ...resolveDictationShortcutStartOptions(latestShortcutSettings.transcription?.dictationProfile, null),
      handsFreeTrigger: true,
    });
    return;
  }
}

async function handleDictationGlobalShortcut(
  settings: AppSettings,
  binding: DictationBinding,
): Promise<void> {
  if (!shouldHandleDictationShortcutSource({ source: "electron", nativeShortcutAvailable })) {
    return;
  }
  // Electron only reports presses, so a fallback registration is press-only.
  await handleDictationBindingTransition(settings, binding, "down");
}

async function handleNativeDictationShortcutEvent(
  settings: AppSettings,
  rawEvent: NativeShortcutRawEvent,
): Promise<void> {
  qaLog("dictation native shortcut event", {
    event: rawEvent.event,
    bindingId: rawEvent.bindingId,
    phase: dictationPhase,
    nativeShortcutAvailable,
  });
  if (!shouldHandleDictationShortcutSource({ source: "native", nativeShortcutAvailable })) {
    return;
  }
  // Tracked before any await: a helper restart between here and the release
  // has to know this binding is owed an `up`.
  nativeShortcutDownBindings = trackNativeShortcutDownBindings(
    nativeShortcutDownBindings,
    rawEvent,
  );
  if (rawEvent.event === "up") {
    applyDeferredNativeShortcutConfig("binding released");
  }

  const { signal, bindingId } = normalizeNativeShortcutEvent(rawEvent);
  if (signal === "cancelled" && bindingId === "escape") {
    await handleDictationShortcutSignal(settings, "cancelled", undefined, rawEvent);
    return;
  }
  if (rawEvent.event === "cancel") {
    await dictationShortcutSignalRuntime.cancelOwned(bindingId, rawEvent.occurrenceEpochMs);
    return;
  }
  const binding = resolveDictationBindings(settings.shortcuts).find(
    (candidate) => candidate.id === bindingId,
  );
  if (!binding) {
    // The helper was spawned with an older table; the next registration pass
    // replaces it. Nothing to act on.
    qaLog("dictation native event for unknown binding", { bindingId });
    return;
  }
  await handleDictationBindingTransition(settings, binding, rawEvent.event, rawEvent);
}

// Keeps the flag and the renderers in sync: Settings copy (e.g. the
// hold-to-talk hint) reflects a helper crash instead of promising a
// release-to-stop that no longer works.
function setNativeShortcutAvailable(next: boolean): void {
  if (nativeShortcutAvailable === next) {
    return;
  }
  nativeShortcutAvailable = next;
  syncDictationCancelShortcut();
  broadcastRendererEvent("dictation-shortcut-capability-changed", {
    nativeShortcutAvailable: next,
  });
}

function disposeNativeShortcutController(): void {
  nativeShortcutController?.dispose();
  nativeShortcutController = null;
  appliedNativeShortcutConfig = null;
  setNativeShortcutAvailable(false);
}

function cancelNativeShortcutOwner(reason: string): void {
  nativeShortcutDownBindings = new Set<string>();
  qaLog("dictation native shortcut ownership cancelled", { reason });
  void dictationShortcutSignalRuntime.cancelOwned().catch((error) => {
    surfaceDictationShortcutFailure("native dictation shortcut", error);
  });
}

/**
 * Apply a helper table that was deferred because a session (or a held
 * binding) was live. Called whenever dictation reaches an idle-ish phase and
 * whenever the last held binding is released.
 */
function applyDeferredNativeShortcutConfig(reason: string): void {
  const pending = pendingNativeShortcutSettings;
  if (!pending) {
    return;
  }
  console.log("[shortcuts] applying deferred native helper table", { reason });
  startNativeShortcutControllerIfNeeded(pending);
}

function refreshNativeShortcutPermission(result: unknown): void {
  if (process.platform !== "darwin" || isQuitting || !result || typeof result !== "object") {
    return;
  }
  const diagnostics = result as { accessibilityTrusted?: boolean; accessibilityReady?: boolean };
  const granted = diagnostics.accessibilityTrusted ?? diagnostics.accessibilityReady ?? false;
  // The first reading is a baseline: the helper may still be starting.
  const newlyGranted = granted && nativeShortcutAccessibilityGranted === false;
  nativeShortcutAccessibilityGranted = granted;
  if (!newlyGranted) {
    return;
  }
  nativeShortcutRetryAttempts = 0;
  if (nativeShortcutRetryTimer) {
    clearTimeout(nativeShortcutRetryTimer);
    nativeShortcutRetryTimer = null;
  }
  if (!nativeShortcutAvailable) {
    void applyElectronGlobalShortcuts("accessibility granted", latestShortcutSettings);
  }
}

function scheduleNativeShortcutRetry(uptimeMs: number): void {
  if (isQuitting || nativeShortcutRetryTimer) {
    return;
  }
  if (uptimeMs >= 30_000) {
    nativeShortcutRetryAttempts = 0;
  }
  if (nativeShortcutRetryAttempts >= 2) {
    return;
  }
  const delay = 1000 * 2 ** nativeShortcutRetryAttempts;
  nativeShortcutRetryAttempts++;
  nativeShortcutRetryTimer = setTimeout(() => {
    nativeShortcutRetryTimer = null;
    if (!isQuitting && !nativeShortcutAvailable) {
      void applyElectronGlobalShortcuts("native helper recovery", latestShortcutSettings);
    }
  }, delay);
  nativeShortcutRetryTimer.unref();
}

function refreshHandsFreeInput(reopen: boolean): void {
  if (!ipcBridge || isQuitting || !latestShortcutSettings.transcription?.dictationHandsFreeEnabled) {
    return;
  }
  if (handsFreeInputRefresh) {
    if (reopen) {
      void handsFreeInputRefresh.then(() => refreshHandsFreeInput(true));
    }
    return;
  }
  if (!ipcBridge.getRuntimeStatus().ready) {
    return;
  }
  handsFreeInputRefresh = ipcBridge.invokeSidecar("refresh_hands_free_input", { reopen })
    .then(() => {})
    .catch((error) => console.warn("[hands-free] input refresh failed", error))
    .finally(() => {
      handsFreeInputRefresh = null;
    });
}

function startNativeShortcutControllerIfNeeded(settings: AppSettings): void {
  // Every binding the helper can watch goes into its table. Validation here
  // assumes the helper is present (that is what is being started); a mouse or
  // lone-modifier binding is only dropped later, by the Electron fallback,
  // when the helper turns out not to run.
  const bindings = registrableDictationBindings(resolveDictationBindings(settings.shortcuts), {
    nativeShortcutAvailable: true,
    customModes: settings.transcription?.dictationCustomModes ?? [],
  });
  const helperTable = buildNativeHelperBindingTable(
    bindings,
    normalizeNativeShortcutHelperShortcut,
  );
  const desiredConfig = JSON.stringify({
    helperTable,
    actions: bindings.map((binding) => binding.action),
    behavior: resolveDictationShortcutBehavior(settings.transcription ?? {}),
    customModes: settings.transcription?.dictationCustomModes ?? [],
    profile: settings.transcription?.dictationProfile,
  });
  // The helper takes its table on argv, so applying a new one means killing
  // it. Only respawn when the table actually changed (or it died), and never
  // in the middle of a session or a held key: every binding edit in Settings
  // saves immediately, and a SIGTERM landing between `down` and `up` left the
  // release unowed and the session running to the watchdog.
  const decision = resolveNativeHelperConfigApplication({
    desiredConfig,
    appliedConfig: appliedNativeShortcutConfig,
    helperAvailable: Boolean(nativeShortcutController?.status.available),
    dictationPhase,
    bindingsDown: nativeShortcutDownBindings.size,
  });
  if (decision.action === "unchanged") {
    pendingNativeShortcutSettings = null;
    return;
  }
  if (decision.action === "defer") {
    // The running helper keeps delivering the OLD table -- the one the
    // in-flight press came from -- so the release lands on the binding that
    // started the session. Applied on the next idle.
    console.log("[shortcuts] deferring native helper table", { reason: decision.reason });
    pendingNativeShortcutSettings = settings;
    return;
  }
  pendingNativeShortcutSettings = null;

  cancelNativeShortcutOwner("helper restart");
  disposeNativeShortcutController();

  const startedAt = Date.now();
  const controller = startNativeMacosShortcutController({
    platform: process.platform,
    helperPath: getNativeShortcutHelperPath(),
    helperBindings: helperTable,
    onEvent: (event) => {
      void handleNativeDictationShortcutEvent(settings, event).catch((error) => {
        surfaceDictationShortcutFailure("native dictation shortcut", error);
      });
    },
    onUnavailable: (status) => {
      // A queued crash-exit from an older, already-replaced helper must not
      // mark the current helper unavailable.
      if (nativeShortcutController !== controller) {
        return;
      }
      console.warn("[shortcuts] native shortcut helper became unavailable", status);
      cancelNativeShortcutOwner("helper unavailable");
      setNativeShortcutAvailable(false);
      scheduleNativeShortcutRetry(Date.now() - startedAt);
    },
  });

  nativeShortcutController = controller;
  controller.setSessionActive(dictationSessionCanCancel(dictationPhase) && dictationSessionId !== null);
  appliedNativeShortcutConfig = desiredConfig;
  setNativeShortcutAvailable(controller.status.available);
}

async function applyElectronGlobalShortcuts(reason: string, startupSettings?: AppSettings): Promise<void> {
  if (!ipcBridge) {
    return;
  }

  let settings: AppSettings;
  try {
    settings = startupSettings ?? (await ipcBridge.invoke("get_settings")) as AppSettings;
  } catch (error) {
    console.error("[shortcuts] failed to load settings", { reason, error });
    return;
  }

  if (isQuitting) {
    return;
  }
  latestShortcutSettings = settings;
  if (settings.transcription?.dictationHandsFreeEnabled && !handsFreeInputCheckTimer) {
    handsFreeInputCheckTimer = setInterval(() => refreshHandsFreeInput(false), 2000);
    handsFreeInputCheckTimer.unref();
  } else if (!settings.transcription?.dictationHandsFreeEnabled && handsFreeInputCheckTimer) {
    clearInterval(handsFreeInputCheckTimer);
    handsFreeInputCheckTimer = null;
  }
  startNativeShortcutControllerIfNeeded(settings);

  // The dictation binding table (B4). Issues are computed against the helper
  // that actually came up, so a mouse-button binding on a machine without
  // Accessibility reads "needs the native helper" in Settings instead of
  // silently doing nothing.
  const allBindings = resolveDictationBindings(settings.shortcuts);
  const bindingContext = {
    nativeShortcutAvailable,
    customModes: settings.transcription?.dictationCustomModes ?? [],
  };
  dictationBindingIssues = validateDictationBindings(allBindings, bindingContext);
  for (const issue of dictationBindingIssues) {
    console.warn("[shortcuts] dictation binding skipped", { reason, ...issue });
  }
  broadcastRendererEvent("dictation-shortcut-capability-changed", {
    nativeShortcutAvailable,
    bindingIssues: dictationBindingIssues,
  });
  const registrableBindings = registrableDictationBindings(allBindings, bindingContext);

  // Conflicts are computed against the bindings that will actually be
  // registered, not just the four legacy shortcut fields. The registration
  // loop below takes the bindings first, so a binding on Open window's keys
  // silently won and left nothing but a `console.error`; now Settings shows
  // Open window losing, and names the binding it lost to.
  const conflicts = findConflictingShortcuts(
    settings.shortcuts ?? {},
    dictationBindingConflictSources(registrableBindings, bindingContext.customModes),
  );
  shortcutConflicts = conflicts;
  if (conflicts.length > 0) {
    for (const conflict of conflicts) {
      console.warn("[shortcuts] conflict detected, skipping registration", {
        reason,
        skipped: conflict.label,
        shortcut: conflict.shortcut,
        keptOwner: conflict.conflictsWith,
      });
    }
  }
  broadcastRendererEvent("shortcut-conflicts-changed", { conflicts });
  const skippedFields = new Set(conflicts.map((conflict) => conflict.field));

  // Electron's globalShortcut stands in for key bindings when the helper is
  // not delivering (press-only, so hold degrades to toggle exactly as
  // before). These are registered whether or not the helper is up, as they
  // always were: `shouldHandleDictationShortcutSource` ignores the Electron
  // press while the helper is delivering, so a helper that dies mid-session
  // leaves a working hotkey behind instead of nothing until the next restart.
  // Mouse buttons and lone modifiers have no Electron equivalent and are
  // filtered out by `electronFallbackDictationBindings`. No conflict filter
  // is applied to them: the bindings are first in the precedence list above,
  // so dictation always wins its keys and it is the other field that gets
  // skipped -- which is the documented rule ("Dictation is the app's primary
  // interaction").
  const fallbackBindings = electronFallbackDictationBindings(registrableBindings);
  const openWindowShortcut = skippedFields.has("openWindow")
    ? null
    : convertShortcutToAccelerator(settings.shortcuts?.openWindow);
  // Recovery bindings: when an insert lands in the wrong app or silently
  // fails, these put the last result back without the user re-speaking it.
  const repasteShortcut = skippedFields.has("repasteLastDictation")
    ? null
    : convertShortcutToAccelerator(settings.shortcuts?.repasteLastDictation);
  const recopyShortcut = skippedFields.has("recopyLastDictation")
    ? null
    : convertShortcutToAccelerator(settings.shortcuts?.recopyLastDictation);
  const behavior = resolveDictationShortcutBehavior(settings.transcription ?? {});
  const usesPressOnlyElectronFallback = behavior === "hold_to_talk";

  dictationEscapeFallback.sync(null, false);
  globalShortcut.unregisterAll();
  syncDictationCancelShortcut();
  const refusedIssues: DictationBindingIssue[] = [];
  const refusedFields: ShortcutConflictInfo[] = [];

  for (const { binding, accelerator } of fallbackBindings) {
    const registered = globalShortcut.register(accelerator, () => {
      void handleDictationGlobalShortcut(latestShortcutSettings, binding).catch((error) => {
        surfaceDictationShortcutFailure("dictation shortcut", error);
      });
    });

    if (!registered) {
      console.error("[shortcuts] failed to register dictation shortcut", {
        reason,
        bindingId: binding.id,
        accelerator,
      });
      // The native helper delivers the shortcut itself when it is running.
      if (!nativeShortcutAvailable) {
        refusedIssues.push({
          bindingId: binding.id,
          code: "refused_by_system",
          message: "macOS didn't accept this shortcut. Another app may be using it. Pick a different one.",
        });
      }
    } else {
      console.log("[shortcuts] registered dictation shortcut", {
        reason,
        bindingId: binding.id,
        accelerator,
        usesPressOnlyElectronFallback,
      });
    }
  }

  if (openWindowShortcut) {
    const registered = globalShortcut.register(openWindowShortcut, () => {
      showAndFocusMainWindow();
    });

    if (!registered) {
      refusedFields.push(refusedShortcutConflict("openWindow", openWindowShortcut));
      console.error("[shortcuts] failed to register open window shortcut", {
        reason,
        openWindowShortcut,
      });
    }
  }

  for (const [field, accelerator, command] of [
    ["repasteLastDictation", repasteShortcut, "repaste_dictation_result"],
    ["recopyLastDictation", recopyShortcut, "recopy_dictation_result"],
  ] as const) {
    if (!accelerator) {
      continue;
    }
    const registered = globalShortcut.register(accelerator, () => {
      void ipcBridge?.invoke(command, { completedOnly: true }).catch((error) => {
        // A missing result (nothing dictated yet) is the common case here and
        // is reported by the sidecar as an error; it is not worth a dialog.
        console.warn("[shortcuts] dictation recovery shortcut failed", {
          command,
          error,
        });
      });
    });

    if (!registered) {
      refusedFields.push(refusedShortcutConflict(field, accelerator));
      console.error("[shortcuts] failed to register dictation recovery shortcut", {
        reason,
        field,
        accelerator,
      });
    }
  }

  if (refusedIssues.length > 0) {
    dictationBindingIssues = [...dictationBindingIssues, ...refusedIssues];
    broadcastRendererEvent("dictation-shortcut-capability-changed", {
      nativeShortcutAvailable,
      bindingIssues: dictationBindingIssues,
    });
  }
  if (refusedFields.length > 0) {
    shortcutConflicts = [...conflicts, ...refusedFields];
    broadcastRendererEvent("shortcut-conflicts-changed", { conflicts: shortcutConflicts });
  }

  refreshTray();
}

function getNativeShortcutHelperBinaryName(): string {
  return "plainsong-native-shortcut-helper";
}

function getNativeShortcutHelperPath(): string {
  const binaryName = getNativeShortcutHelperBinaryName();

  if (isDev) {
    return path.join(__dirname, "../dist-native", binaryName);
  }

  return path.join(process.resourcesPath, "shortcut-helper", binaryName);
}

function getNativeCalendarHelperPath(): string {
  const binaryName = "plainsong-native-calendar-helper";

  if (isDev) {
    return path.join(__dirname, "../dist-native", binaryName);
  }

  return path.join(process.resourcesPath, "calendar-helper", binaryName);
}

/**
 * Lazily built so the helper path is resolved once, and so a build with no
 * calendar helper (or a non-macOS build) answers "unavailable" rather than
 * throwing at import time.
 *
 * Nothing constructs this during bootstrap. It comes into existence the first
 * time the renderer asks about the calendar, which is itself only after the
 * Meetings view is on screen.
 */
let macosCalendarRuntime: MacosCalendarRuntime | null = null;
/**
 * `meetings.calendarDisconnected`, adopted by `applyUiSettings`. Starts true
 * so nothing reads the calendar before the saved settings have been read.
 */
let calendarDisconnected = true;

function getMacosCalendarRuntime(): MacosCalendarRuntime {
  if (!macosCalendarRuntime) {
    macosCalendarRuntime = createMacosCalendarRuntime({
      isDisconnected: () => calendarDisconnected,
      platform: process.platform,
      helperPath: getNativeCalendarHelperPath(),
    });
  }
  return macosCalendarRuntime;
}

/**
 * Optional name sources start off until `applyUiSettings` adopts saved choices.
 */
let dictationCalendarNamesEnabled = false;
let calendarNamesSync: CalendarNamesSync | null = null;
let calendarNamesRefreshTimer: NodeJS.Timeout | null = null;
function syncDictationCalendarNames(force: boolean): void {
  if (!calendarNamesSync) {
    calendarNamesSync = createCalendarNamesSync({
      platform: process.platform, helperPath: getNativeCalendarHelperPath(),
      isEnabled: () => dictationCalendarNamesEnabled && !calendarDisconnected,
      sendNames: async ({ names, meetingNames }) => {
        if (ipcBridge) await ipcBridge.invokeSidecar("set_dictation_calendar_names", { names, meetingNames });
      },
    });
  }
  void calendarNamesSync.sync(force).catch(() => {
    console.warn("[calendar] could not update spelling hints");
  });
  if (dictationCalendarNamesEnabled && !calendarDisconnected && !calendarNamesRefreshTimer) {
    calendarNamesRefreshTimer = setInterval(() => syncDictationCalendarNames(false), CALENDAR_SNAPSHOT_TTL_MS);
    calendarNamesRefreshTimer.unref();
  } else if ((!dictationCalendarNamesEnabled || calendarDisconnected) && calendarNamesRefreshTimer) {
    clearInterval(calendarNamesRefreshTimer);
    calendarNamesRefreshTimer = null;
  }
}

let dictationContactNamesEnabled = false;
let contactNamesSync: ContactNamesSync | null = null;
let contactNamesRefreshTimer: NodeJS.Timeout | null = null;

function getContactNamesSync(): ContactNamesSync {
  if (!contactNamesSync) {
    contactNamesSync = createContactNamesSync({
      platform: process.platform,
      helperPath: getNativeCalendarHelperPath(),
      isEnabled: () => dictationContactNamesEnabled,
      sendNames: async (names) => {
        await ipcBridge?.invokeSidecar("set_dictation_contact_names", { names });
      },
    });
  }
  return contactNamesSync;
}

/**
 * Hand the sidecar the current names (or none). Errors are logged without the
 * names: a failed read leaves dictation spelling as it was.
 */
function syncDictationContactNames(force: boolean): void {
  if (!force && !dictationContactNamesEnabled && !contactNamesSync) return;
  void getContactNamesSync()
    .sync({ force })
    .catch((error) => {
      console.warn(
        "[contacts] could not update dictation names:",
        error instanceof Error ? error.message : String(error),
      );
    });
  if (dictationContactNamesEnabled && !contactNamesRefreshTimer) {
    contactNamesRefreshTimer = setInterval(
      () => syncDictationContactNames(false),
      CONTACT_NAMES_REFRESH_MS,
    );
    contactNamesRefreshTimer.unref();
  } else if (!dictationContactNamesEnabled && contactNamesRefreshTimer) {
    clearInterval(contactNamesRefreshTimer);
    contactNamesRefreshTimer = null;
  }
}

function getCliBinaryName(): string {
  return process.platform === "win32" ? "plainsong-cli.exe" : "plainsong-cli";
}

/** The `plainsong` command-line tool ships beside the sidecar. */
function getCliBinaryPath(): string {
  const binaryName = getCliBinaryName();
  if (isDev) {
    const debugPath = path.join(__dirname, "../rust-sidecar/target/debug", binaryName);
    if (existsSync(debugPath)) {
      return debugPath;
    }
    return path.join(__dirname, "../rust-sidecar/target/release", binaryName);
  }
  return path.join(process.resourcesPath, "sidecar", binaryName);
}

function inspectCliLinkPath(): ExistingLinkPath {
  try {
    const stat = lstatSync(CLI_LINK_PATH);
    if (stat.isSymbolicLink()) {
      return { kind: "symlink", target: readlinkSync(CLI_LINK_PATH) };
    }
    return stat.isDirectory() ? { kind: "directory" } : { kind: "file" };
  } catch {
    return null;
  }
}

function currentCliToolStatus() {
  const binaryPath = getCliBinaryPath();
  return describeCliToolStatus({
    binaryPath,
    binaryExists: existsSync(binaryPath),
    existing: inspectCliLinkPath(),
  });
}

/**
 * Symlink `/usr/local/bin/plainsong` at the packaged CLI. No privilege
 * escalation: when the directory is not writable (root-owned on a stock
 * macOS) the answer is the one-line command for the user to run, not an
 * admin-password prompt carrying Plainsong's name (see cli-install.ts).
 */
function installCliTool(): CliInstallResult {
  const binaryPath = getCliBinaryPath();
  const plan = planCliInstall({
    platform: process.platform,
    binaryPath,
    binaryExists: existsSync(binaryPath),
    existing: inspectCliLinkPath(),
  });
  switch (plan.action) {
    case "already_installed":
      return { status: "installed", linkPath: CLI_LINK_PATH };
    case "refuse":
      if (plan.reason === "path_occupied") {
        return {
          status: "unavailable",
          reason: `${CLI_LINK_PATH} already exists and is not a Plainsong link, so it was left alone.`,
        };
      }
      if (plan.reason === "binary_missing") {
        return {
          status: "unavailable",
          reason: "The command-line tool is not part of this build.",
        };
      }
      return { status: "unavailable", reason: "The command-line tool installs on macOS and Linux only." };
    case "link":
    case "replace_link": {
      // Never unlink-then-symlink. That left two problems: a failure between
      // the two steps leaves the machine with no `plainsong` command at all,
      // and the gap between deciding (lstat) and acting (unlink) is a window
      // where the path can become something else. Writing the link under a
      // temporary name in the same directory and renaming it over the old one
      // closes both: rename(2) replaces a symlink atomically and operates on
      // the link itself, never following it.
      const stagingPath = `${CLI_LINK_PATH}.plainsong-install-${process.pid}`;
      try {
        try {
          unlinkSync(stagingPath);
        } catch {
          // Nothing there, which is the normal case.
        }
        symlinkSync(binaryPath, stagingPath);
        try {
          renameSync(stagingPath, CLI_LINK_PATH);
        } catch (error) {
          try {
            unlinkSync(stagingPath);
          } catch {
            // Best effort; the staging name is ours and unused.
          }
          throw error;
        }
        return { status: "installed", linkPath: CLI_LINK_PATH };
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        const reason =
          code === "EACCES" || code === "EPERM"
            ? `Plainsong cannot write to ${path.dirname(CLI_LINK_PATH)} without administrator rights.`
            : `Plainsong could not create the link (${code ?? "unknown error"}).`;
        return { status: "manual", reason, command: manualInstallCommand(binaryPath) };
      }
    }
  }
}

function getSidecarBinaryName(): string {
  return process.platform === "win32" ? "plainsong-sidecar.exe" : "plainsong-sidecar";
}

function getSidecarPath(): string {
  const binaryName = getSidecarBinaryName();

  if (isDev) {
    const debugPath = path.join(__dirname, "../rust-sidecar/target/debug", binaryName);
    if (existsSync(debugPath)) {
      return debugPath;
    }

    return path.join(__dirname, "../rust-sidecar/target/release", binaryName);
  }

  return path.join(process.resourcesPath, "sidecar", binaryName);
}

function isRendererAppUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);

    if (isRendererUrl(rawUrl)) {
      return true;
    }

    if (devServerUrlIsUsable) {
      return url.origin === new URL(devServerUrl).origin;
    }

    return false;
  } catch {
    return false;
  }
}

// Electron approves renderer permission requests by default. Plainsong's
// renderer processes inherit the app's microphone entitlement, so an
// unexpected origin loaded into a window would otherwise be able to open the
// microphone under the grant the user gave Plainsong. Only the packaged
// renderer origin (or the loopback dev server) may ask, and only for media.
function isTrustedRendererOrigin(rawUrl: string | undefined | null): boolean {
  if (!rawUrl) {
    return false;
  }
  return isRendererAppUrl(rawUrl);
}

function installRendererPermissionHandlers(): void {
  const defaultSession = session.defaultSession;
  const microphonePermissionDependencies = {
    platform: process.platform,
    getStatus: () => systemPreferences.getMediaAccessStatus("microphone"),
    ask: () => systemPreferences.askForMediaAccess("microphone"),
    log: process.env.PLAINSONG_QA_MODE === "1"
      ? (event: string, fields: Readonly<Record<string, unknown>>) => console.info("[qa:microphone-permission]", { event, ...fields })
      : undefined,
  };
  const handleMicrophonePermission = createMicrophonePermissionHandler(microphonePermissionDependencies);
  const requestMicrophoneAccess = createMicrophoneAccessRequest(handleMicrophonePermission);
  ipcMain.handle("microphone:request-access", async (event) => {
    const documentUrl = trustedSenderFrameUrl(event);
    const owner = mainWindow;
    if (!owner || owner.isDestroyed() || event.sender !== owner.webContents ||
        !isTrustedRendererOrigin(documentUrl)) return false;
    let navigated = false;
    const onNavigation = (
      _event: Electron.Event, _url: string, _isInPlace: boolean, isMainFrame: boolean,
    ): void => {
      if (isMainFrame) navigated = true;
    };
    event.sender.on("did-start-navigation", onNavigation);
    try {
      return await requestMicrophoneAccess({
        allowed: true,
        isCurrent: () => mainWindow === owner && !owner.isDestroyed() &&
          !event.sender.isDestroyed() && !navigated &&
          trustedSenderFrameUrl(event) === documentUrl &&
          event.sender.getURL() === documentUrl && isTrustedRendererOrigin(documentUrl),
      });
    } finally {
      event.sender.removeListener("did-start-navigation", onNavigation);
    }
  });


  defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const requestUrl =
      "securityOrigin" in details && typeof details.securityOrigin === "string"
        ? details.securityOrigin
        : details.requestingUrl;
    const allowed = rendererPermissionAllowed(
      permission,
      { requestingOrigin: requestUrl, isMainFrame: details.isMainFrame },
      isTrustedRendererOrigin,
    );

    if (!allowed) {
      console.warn("[security] denied renderer permission request", {
        permission,
        url: requestUrl,
      });
    }

    const mediaTypes = "mediaTypes" in details ? details.mediaTypes : undefined;
    if (!allowed || process.platform !== "darwin" || permission !== "media" ||
        mediaTypes?.length !== 1 || mediaTypes[0] !== "audio") {
      handleMicrophonePermission({ allowed, permission, mediaTypes, isCurrent: () => false, callback });
      return;
    }
    if (webContents.isDestroyed()) {
      callback(false);
      return;
    }
    const documentUrl = webContents.getURL();
    let navigated = false;
    const onNavigation = (
      _event: Electron.Event, _url: string, _isInPlace: boolean, isMainFrame: boolean,
    ): void => {
      if (isMainFrame) navigated = true;
    };
    webContents.on("did-start-navigation", onNavigation);
    handleMicrophonePermission({
      allowed,
      permission,
      mediaTypes,
      isCurrent: () => !webContents.isDestroyed() && !navigated &&
        webContents.getURL() === documentUrl && isTrustedRendererOrigin(webContents.getURL()),
      callback: (granted) => {
        webContents.removeListener("did-start-navigation", onNavigation);
        callback(granted);
      },
    });
  });

  defaultSession.setPermissionCheckHandler(
    (_webContents, permission, requestingOrigin, details) =>
      checkMicrophonePermission(microphonePermissionDependencies, {
        allowed: rendererPermissionAllowed(
          permission,
          {
            requestingOrigin: details.securityOrigin ?? requestingOrigin,
            isMainFrame: details.isMainFrame,
          },
          isTrustedRendererOrigin,
        ),
        permission,
        mediaType: details.mediaType,
      }),
  );
}

function configureWindowSecurity(win: BrowserWindow): void {
  observeCaptureAdmissionForWindow(win, captureAdmission);

  // Both of these hand a renderer-supplied URL to the user's browser, which is
  // the only egress the renderer controls. `isAllowedExternalUrl` is a host
  // allowlist, not a protocol check — see external-url-policy.ts.
  const openExternalIfAllowed = (url: string, source: string): void => {
    if (!isAllowedExternalUrl(url)) {
      console.warn("[security] refused to open an external URL", { source, url });
      return;
    }
    void shell.openExternal(url);
  };

  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternalIfAllowed(url, "window-open");

    return { action: "deny" };
  });

  win.webContents.on("will-navigate", (event, url) => {
    if (isRendererAppUrl(url)) {
      return;
    }

    event.preventDefault();
    openExternalIfAllowed(url, "will-navigate");
  });

  win.webContents.on("will-attach-webview", (event) => {
    event.preventDefault();
  });
}

let suspendedMainBounds: Electron.Rectangle | undefined;

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: process.platform === "darwin" ? 1000 : 1200,
    height: process.platform === "darwin" ? 700 : 800,
    ...suspendedMainBounds,
    backgroundColor: "#080403",
    minWidth: 900,
    minHeight: 600,
    titleBarStyle: "hiddenInset",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: true,
      additionalArguments: [...rendererAdditionalArguments()],
    },
  });
  recordLaunchMilestone("window-created");
  configureWindowSecurity(win);

  const requests = createMainWindowRequests((eventName, payload) => {
    sendRendererEvent(win, `sidecar:event:${eventName}`, payload);
  });
  mainWindowRequests.set(win, requests);
  const idle = createMainWindowIdleController({
    timeoutMs: MAIN_WINDOW_IDLE_MS,
    eligible: () => process.platform === "darwin" && !isQuitting && mainWindow === win &&
      !win.isDestroyed() && !win.isVisible() && !win.isMinimized() &&
      !activeMeetingRecordingId && dictationPhase === "idle" &&
      BrowserWindow.getAllWindows().every((other) => other === win || other.getParentWindow() !== win),
    execute: (script) => win.webContents.executeJavaScript(script),
    flushRendererDrafts: () => prepareMainRendererQuit((script) => win.webContents.executeJavaScript(script)),
    destroy: () => {
      suspendedMainBounds = win.getNormalBounds();
      win.destroy();
    },
  });
  win.on("hide", idle.hidden);
  win.on("show", idle.cancel);
  win.on("closed", () => {
    idle.cancel();
    mainWindow = null;
    releaseAllPlayback("main window closed", true);
    // The overlay windows are created hidden at bootstrap and outlive the main
    // window, so `window-all-closed` never fires; keep the non-macOS "closing
    // the window quits the app" behavior explicit rather than relying on it.
    if (process.platform !== "darwin" && !isQuitting) {
      app.quit();
    }
  });

  // Keep Plainsong alive in the menu-bar tray when the user opts in. A
  // destructive close first lets the mounted editor flush its drafts.
  const guardRendererClose = createRendererCloseGuard(
    win,
    (script) => win.webContents.executeJavaScript(script),
  );
  win.on("close", (event) => {
    guardRendererClose(event, {
      minimizeToTray: process.platform === "darwin" || minimizeToTrayEnabled,
      isQuitting,
    });
  });

  // A reload or an in-app navigation replaces the renderer that holds the
  // tokens: it will never release them, and the decrypted audio behind them
  // would stay on disk until the vault locked. Same for a renderer that dies,
  // which is why that release is registered here rather than beside the dev
  // logging it used to sit in.
  win.webContents.on("did-start-navigation", (details) => {
    if (!details.isMainFrame || details.isSameDocument) {
      return;
    }
    requests.reset();
    releaseAllPlayback("renderer navigated", true);
  });
  const allowAutomaticRendererRecovery = createRendererRecoveryPolicy();
  const trustedMainRendererUrl = devServerUrlIsUsable ? devServerUrl : rendererUrl();
  let rendererFailureNoticeOpen = false;
  const showRendererFailure = async () => {
    if (isQuitting || win.isDestroyed() || rendererFailureNoticeOpen) return;
    rendererFailureNoticeOpen = true;
    try {
      const { response } = await dialog.showMessageBox(win, {
        type: "error",
        title: "Plainsong window stopped responding",
        message: "The Plainsong window could not recover.",
        detail: "Reload the window to reconnect to the recorder. Unsaved edits in the window may have been lost.",
        buttons: ["Reload window", "Dismiss"],
        defaultId: 0,
        cancelId: 1,
      });
      if (response === 0 && !isQuitting && !win.isDestroyed()) {
        await win.loadURL(trustedMainRendererUrl);
      }
    } catch (error) {
      console.error("[renderer] manual recovery failed", error);
      if (!isQuitting && !win.isDestroyed()) {
        dialog.showErrorBox("Plainsong window could not reload", "Try reopening the window to reconnect to the recorder.");
      }
    } finally {
      rendererFailureNoticeOpen = false;
    }
  };
  win.webContents.on("render-process-gone", (_event, details) => {
    requests.reset();
    releaseAllPlayback("renderer process gone", true);
    console.error("[renderer] render-process-gone", details);
    if (isQuitting || win.isDestroyed() || details.reason === "clean-exit") return;
    if (!allowAutomaticRendererRecovery(details.reason)) {
      void showRendererFailure();
      return;
    }
    void win.loadURL(trustedMainRendererUrl).catch((error) => {
      console.error("[renderer] automatic recovery failed", error);
      void showRendererFailure();
    });
  });

  win.webContents.on(
    "console-message",
    ({ level, message, lineNumber, sourceId }) => {
      if (!shouldForwardRendererConsoleMessage(message, isDev)) {
        return;
      }
      if (isDev) {
        console.log("[renderer:console]", {
          level,
          message,
          lineNumber,
          sourceId,
        });
        return;
      }
      console.log(RENDERER_READY_LOG_MESSAGE);
    },
  );

  win.webContents.once("did-finish-load", () => {
    recordLaunchMilestone("did-finish-load");
  });

  if (isDev) {
    win.webContents.on("did-start-loading", () => {
      console.log("[renderer] did-start-loading", win.webContents.getURL());
    });
    win.webContents.on("did-finish-load", () => {
      console.log("[renderer] did-finish-load", win.webContents.getURL());
      win.webContents.openDevTools();
      setTimeout(() => {
        void win.webContents
          .executeJavaScript(`({
            bodyText: document.body.innerText.slice(0, 400),
            bodyHtml: document.body.innerHTML.slice(0, 400),
            headHtml: document.head.innerHTML.slice(0, 400),
            hasElectronApi: typeof window.electronAPI !== "undefined",
            readyState: document.readyState,
            resourceUrls: performance
              .getEntriesByType("resource")
              .map((entry) => entry.name)
              .slice(0, 20),
          })`)
          .then((snapshot) => {
            console.log("[renderer] snapshot", snapshot);
          })
          .catch((error) => {
            console.error("[renderer] snapshot failed", error);
          });
      }, 1500);
    });
    win.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedUrl) => {
      console.error("[renderer] did-fail-load", {
        errorCode,
        errorDescription,
        validatedUrl,
      });
    });
    if (devServerUrlIsUsable) {
      void win.loadURL(devServerUrl);
    } else {
      void win.loadURL(rendererUrl());
    }
  } else {
    void win.loadURL(rendererUrl());
  }

  // Applied here rather than at the bootstrap call site so the setting survives
  // the window being recreated (dock reactivate, and the non-macOS quit path).
  if (alwaysOnTopEnabled) {
    win.setAlwaysOnTop(true);
  }

  return win;
}

process.on("uncaughtException", (error) => {
  console.error("[main] uncaught exception", error);
});

process.on("unhandledRejection", (reason) => {
  console.error("[main] unhandled rejection", reason);
});

// Quitting with a meeting still running used to tear the sidecar down while the
// capture and WAV-writer threads were live, so everything since the last
// five-second header checkpoint was lost and the meeting was left marked
// errored. Stop and finalize first, then continue the normal quit.
async function finalizeActiveMeetingBeforeQuit(): Promise<MeetingFinalizationOutcome> {
  if (!activeMeetingRecordingId || !ipcBridge) {
    return { status: "confirmed" };
  }

  const recordingId = activeMeetingRecordingId;
  console.log("[main] finalizing active meeting before quit", { recordingId });

  const result = await finalizeMeetingWithinBudget(() =>
    ipcBridge!.invokeSidecar("stop_recording", { recordingId }).then(() => undefined),
  );
  if (result.status === "confirmed") {
    console.log("[main] meeting finalized before quit", { recordingId });
  } else if (result.status === "timed_out") {
    console.error("[main] meeting finalization remains recoverable after bounded quit", {
      recordingId,
    });
  } else {
    console.error("[main] meeting finalization failed; cancelling quit", {
      recordingId,
      error: result.error,
    });
  }
  return result;
}

async function flushRendererDraftsBeforeQuit(): Promise<boolean> {
  const draftWindows = [mainWindow, findWindowByLabel(OVERLAY_LABELS.recording)]
    .filter((win): win is BrowserWindow => !!win && !win.isDestroyed());
  for (const win of draftWindows) {
    const allowed = await prepareMainRendererQuit(
      (script) => win.webContents.executeJavaScript(script),
      undefined,
      rendererExitChecks.get(win),
    );
    if (!allowed || win.isDestroyed()) {
      if (!win.isDestroyed()) { win.show(); win.focus(); }
      return false;
    }
  }
  return true;
}

const updaterQuitHandoff = createUpdaterQuitHandoff();
const meetingQuitDraftCoordinator = createMeetingQuitDraftCoordinator({
  flushRendererDrafts: flushRendererDraftsBeforeQuit,
  onQuitCancelled: (error) => {
    meetingTranscriptionQuitGuard.onQuitCancelled();
    updaterQuitHandoff.cancelled(error);
  },
  finalizeMeeting: finalizeActiveMeetingBeforeQuit,
  reissueQuit: () => app.quit(),
  setQuitPending: (pending) => ipcBridge?.setQuitPending(pending),
  onFinalizationFailure: (result) => {
    isQuitting = false;
    const reason =
      result.error instanceof Error
        ? result.error.message
        : "The meeting could not be finalized safely.";
    dialog.showErrorBox(
      "Finish the meeting before quitting",
      `${reason}\n\nPlainsong stayed open so you can retry without losing the meeting.`,
    );
    showAndFocusMainWindow();
  },
});

async function askDictationQuitChoice(prompt: DictationQuitPrompt): Promise<DictationQuitChoice> {
  const content = dictationQuitPromptContent(prompt);
  // The person just asked Plainsong to quit, so bringing it forward to ask is
  // expected. A delivery that follows a Wait brings the dictation target back
  // on its own (`restore_target_after_self_focus`).
  app.focus({ steal: true });
  const options = {
    type: "warning" as const,
    message: content.message,
    detail: content.detail,
    buttons: content.buttons,
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  };
  const parent = mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() ? mainWindow : null;
  const { response } = parent
    ? await dialog.showMessageBox(parent, options)
    : await dialog.showMessageBox(options);
  return content.choices[response] ?? "wait";
}

const dictationQuitGuard = createDictationQuitGuard({
  stop: () => ipcBridge
    ? ipcBridge.invoke("stop_dictation", { stopReason: "app_quit" })
    : Promise.reject(new Error("IPC bridge is not ready")),
  discard: () => ipcBridge
    ? ipcBridge.invoke("force_stop_dictation", dictationSessionId === null ? {} : { sessionId: dictationSessionId })
    : Promise.reject(new Error("IPC bridge is not ready")),
  readText: async () => {
    if (!ipcBridge || dictationSessionId === null) return null;
    const result = await ipcBridge.invoke("get_dictation_session_text", { sessionId: dictationSessionId });
    const text = (result as { text?: unknown } | null)?.text;
    return typeof text === "string" ? text : null;
  },
  copyText: (text) => clipboard.writeText(text),
  ask: askDictationQuitChoice,
  quit: () => app.quit(),
  log: qaLog,
});

const meetingTranscriptionQuitGuard = createMeetingTranscriptionQuitGuard({
  ask: async (timedOut) => {
    const content = meetingTranscriptionQuitPromptContent(timedOut);
    app.focus({ steal: true });
    const options = {
      type: "warning" as const,
      message: content.message,
      detail: content.detail,
      buttons: content.buttons,
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    };
    const parent = mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() ? mainWindow : null;
    const { response } = parent
      ? await dialog.showMessageBox(parent, options)
      : await dialog.showMessageBox(options);
    return content.choices[response] ?? "wait";
  },
  quit: () => app.quit(),
  log: qaLog,
});

function activeMeetingPhaseForQuit(): string | null {
  return activeMeetingRecordingId ? activeMeetingPhase : null;
}

let mediaMuteQuitPending = false;
app.on("before-quit", (event) => {
  // A dictation still recording or transcribing would vanish with the
  // sidecar. The quit stays cancelled until it is resolved or the person
  // chooses Copy or Discard; the guard re-issues the quit. Checked before the
  // meeting coordinator, which marks final shutdown as started once it lets a
  // quit through.
  if (ipcBridge && !dictationQuitGuard.beforeQuit(dictationPhase)) {
    event.preventDefault();
    return;
  }
  // A stopped meeting still being transcribed would lose its transcript the
  // same way. A meeting still recording is stopped by the coordinator below,
  // whose re-issued quit then lands here while it transcribes.
  if (ipcBridge && !meetingTranscriptionQuitGuard.beforeQuit(activeMeetingPhaseForQuit())) {
    event.preventDefault();
    return;
  }

  const hasDraftWindows = [mainWindow, findWindowByLabel(OVERLAY_LABELS.recording)]
    .some((win) => !!win && !win.isDestroyed());
  const mayShutDown = meetingQuitDraftCoordinator.beforeQuit({
    activeMeetingId: ipcBridge && activeMeetingPhase !== "processing" ? activeMeetingRecordingId : null,
    needsRendererFlush: hasDraftWindows,
  });
  if (!mayShutDown) {
    event.preventDefault();
    return;
  }

  if (mediaMute.hasPendingWork) {
    event.preventDefault();
    if (!mediaMuteQuitPending) {
      mediaMuteQuitPending = true;
      void mediaMute.restore().finally(() => {
        mediaMuteQuitPending = false;
        app.quit();
      });
    }
    return;
  }

  updaterQuitHandoff.complete();
  isQuitting = true;
  if (nativeShortcutRetryTimer) clearTimeout(nativeShortcutRetryTimer);
  if (handsFreeInputCheckTimer) clearInterval(handsFreeInputCheckTimer);
  if (overlayWarmupTimer) {
    clearTimeout(overlayWarmupTimer);
    overlayWarmupTimer = null;
  }
  chatgptPlanController?.privacyChanged();
  void chatgptPlanRelay?.close();
  // Electron's graceful quit can remain stuck after every window disappears.
  // Keep the normal lifecycle first so renderers and the sidecar can clean up,
  // then force only this process to exit if macOS never completes the quit.
  if (!forcedQuitTimer) {
    forcedQuitTimer = setTimeout(() => {
      console.error("[main] graceful quit timed out; forcing process exit");
      app.exit(0);
    }, FORCED_QUIT_TIMEOUT_MS);
    forcedQuitTimer.unref();
  }
  // A second instance can lose the single-instance lock and call app.quit()
  // before Electron reaches ready. globalShortcut is unavailable that early,
  // so only touch it after app.whenReady() has resolved.
  if (app.isReady()) {
    globalShortcut.unregisterAll();
  }
  dictationShortcutSignalRuntime.dispose();
  disposeNativeShortcutController();
  ipcBridge?.shutdown();
  tray?.destroy();
  tray = null;
});

app.on("quit", () => {
  if (forcedQuitTimer) {
    clearTimeout(forcedQuitTimer);
    forcedQuitTimer = null;
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", () => {
  if (!bootstrapComplete) {
    // Bootstrap hasn't completed yet, wait for it to finish
    return;
  }
  if (mainWindow === null || mainWindow.isDestroyed()) {
    mainWindow = createMainWindow();
  } else if (!mainWindow.isVisible()) {
    mainWindow.show();
  } else if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
});

// The one ipcMain handler that ran no sender check. It leaks little on its own
// — a window label — but "every ipcMain handler validates its sender" is the
// property worth holding, not "every handler that returns something sensitive".
ipcMain.handle("window:get-label", (event) => {
  const frameUrl = trustedSenderFrameUrl(event);
  if (!isTrustedRendererOrigin(frameUrl)) {
    console.warn("[security] rejected window:get-label from untrusted sender", {
      url: frameUrl,
    });
    return null;
  }
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) {
    return null;
  }
  return getWindowLabel(win);
});

ipcMain.on("launch:renderer-milestone", (event: IpcMainEvent, value: unknown) => {
  const frameUrl = trustedSenderFrameUrl(event);
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!isTrustedRendererOrigin(frameUrl) || !win || getWindowLabel(win) !== "main") {
    console.warn("[security] rejected renderer launch milestone", { url: frameUrl });
    return;
  }
  const milestone = parseRendererLaunchMilestone(value);
  if (!milestone) {
    console.warn("[launch] rejected malformed renderer milestone");
    return;
  }
  recordLaunchMilestone(milestone.name, "renderer", milestone.rendererElapsedMs);
  if (milestone.name === "workspace-or-wizard-interactive") {
    mainWindowRequests.get(win)?.ready();
  }
  if (milestone.name === "workspace-or-wizard-interactive" && overlayWarmupTimer) {
    setImmediate(prepareOverlayWindows);
  }
  if (
    milestone.name === "workspace-or-wizard-interactive" &&
    process.argv.includes("--plainsong-quit-after-launch-metrics")
  ) {
    setImmediate(() => app.quit());
  }
});


const deepLinkLimiter = new DeepLinkRateLimiter();
// Links that arrived before the sidecar was up (a URL that launched the app).
const pendingDeepLinks: string[] = [];
const MAX_PENDING_DEEP_LINKS = 4;

function recordAutomationAudit(action: string, outcome: string): void {
  if (!ipcBridge) {
    return;
  }
  ipcBridge
    .invokeSidecar("record_automation_audit_event", { source: "deep_link", action, outcome })
    .catch((error) => {
      console.warn("[deep-link] audit write failed", { action, outcome, error });
    });
}

/**
 * Put the dictation HUD on screen carrying "Recording from a link" for a
 * second. The overlay is shown here rather than waiting for the sidecar's own
 * show command so the notice is up before the microphone is.
 */
async function announceLinkStartedRecording(): Promise<void> {
  const overlay = getOrCreateOverlayWindow("dictation");
  const wasLoading = overlay.webContents.isLoadingMainFrame();
  showOverlayWindow(overlay);
  const notice = {
    source: "deep_link",
    message: LINK_RECORDING_NOTICE,
    durationMs: LINK_RECORDING_NOTICE_MS,
  };
  if (wasLoading) {
    resendOverlayEventWhenReady(overlay, "dictation-source-notice", notice);
    // A pill that is still loading cannot show the notice. Hold the
    // microphone until it can; a load that stalls does not hold it for long.
    await overlayLoaded(overlay, LINK_NOTICE_LOAD_WAIT_MS);
    await new Promise((resolve) => setTimeout(resolve, OVERLAY_EVENT_SETTLE_MS));
  }
  broadcastRendererEvent("dictation-source-notice", notice);
}

const LINK_NOTICE_LOAD_WAIT_MS = 2_000;

// A record link whose notice is still going up. Another record link joins it
// instead of starting twice, and a stop link cancels it.
let pendingLinkStart: { cancelled: boolean } | null = null;

/** Resolves once the overlay's page has loaded, or after `waitMs` if it stalls. */
function overlayLoaded(overlay: BrowserWindow, waitMs: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, waitMs);
    overlay.webContents.once("did-finish-load", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

async function performDeepLink(command: DeepLinkCommand): Promise<string> {
  switch (command.kind) {
    case "open":
      showAndFocusMainWindow();
      return "performed";
    case "record": {
      if (!ipcBridge) {
        return "failed_no_sidecar";
      }
      // The same toggle the menu-bar item performs: a link never chooses a
      // hold-to-talk or hands-free behaviour on the user's behalf.
      const live = isDictationLive();
      if (deepLinkNeedsRecordingNotice(command, live)) {
        // A `plainsong://` link is reachable from any web page, and this is
        // the one command that opens the microphone. Show the HUD with the
        // reason on it before the capture starts, so the microphone never
        // comes on without something on screen saying why.
        if (pendingLinkStart) {
          return "ignored_already_starting";
        }
        const pending = { cancelled: false };
        pendingLinkStart = pending;
        try {
          await announceLinkStartedRecording();
        } finally {
          if (pendingLinkStart === pending) pendingLinkStart = null;
        }
        if (pending.cancelled) {
          return "cancelled_before_start";
        }
      }
      await ipcBridge.invoke(
        live ? "stop_dictation" : "start_dictation",
        live ? { stopReason: "deep_link" } : {},
      );
      return "performed";
    }
    case "stop": {
      if (!ipcBridge) {
        return "failed_no_sidecar";
      }
      if (pendingLinkStart) {
        pendingLinkStart.cancelled = true;
        return "performed";
      }
      if (!isDictationLive()) {
        return "ignored_not_dictating";
      }
      await ipcBridge.invoke("stop_dictation", { stopReason: "deep_link" });
      return "performed";
    }
    case "mode": {
      if (!ipcBridge) {
        return "failed_no_sidecar";
      }
      const settings = (await ipcBridge.invoke("get_settings")) as AppSettings;
      const resolved = resolveDictationModeSelection(command.key, settings.transcription ?? {});
      if (!resolved) {
        return "ignored_unknown_mode";
      }
      if (!resolved.changed) {
        return "performed";
      }
      await updateMainSettings(ipcBridge, (draft) => {
        draft.transcription ??= {};
        draft.transcription.dictationModePreset = resolved.selection.dictationModePreset;
        draft.transcription.dictationSelectedCustomModeId = resolved.selection.dictationSelectedCustomModeId;
      });
      return "performed";
    }
    case "meeting_start":
      // Opens the consent sheet and nothing more; recording starts only when
      // the person clicks Start there, exactly as with the New meeting button.
      requestMeetingRecording();
      return "performed";
    case "meeting_stop": {
      if (!ipcBridge) {
        return "failed_no_sidecar";
      }
      if (!activeMeetingRecordingId) {
        return "ignored_no_meeting";
      }
      await ipcBridge.invokeSidecar("stop_recording", { recordingId: activeMeetingRecordingId });
      return "performed";
    }
  }
}

/**
 * Act on one `plainsong://` URL. The URL text itself is never logged or
 * written to the audit log — only the parsed action and what became of it.
 */
async function handleDeepLink(rawUrl: string): Promise<void> {
  if (!bootstrapComplete) {
    if (pendingDeepLinks.length < MAX_PENDING_DEEP_LINKS) {
      pendingDeepLinks.push(rawUrl);
    }
    return;
  }
  const parsed = parseDeepLink(rawUrl);
  if (!parsed.ok) {
    console.warn("[deep-link] ignored", { reason: parsed.reason });
    return;
  }
  const action = deepLinkActionName(parsed.command);
  if (!localToolsEnabled) {
    console.warn("[deep-link] refused: command line and MCP access is off in Settings > Advanced", { action });
    recordAutomationAudit(action, "refused_local_tools_off");
    return;
  }
  if (!deepLinkLimiter.admit()) {
    console.warn("[deep-link] dropped: too many links in a short time", { action });
    recordAutomationAudit(action, "rate_limited");
    return;
  }
  let outcome: string;
  try {
    outcome = await performDeepLink(parsed.command);
  } catch (error) {
    console.error("[deep-link] failed", { action, error });
    outcome = "failed";
  }
  console.log("[deep-link]", { action, outcome });
  recordAutomationAudit(action, outcome);
}

function flushPendingDeepLinks(): void {
  for (const url of pendingDeepLinks.splice(0)) {
    void handleDeepLink(url);
  }
}

/** The running .app bundle (…/Plainsong.app), from the main executable. */
function runningAppBundlePath(): string | null {
  const match = /^(.*?\.app)\/Contents\/MacOS\//.exec(process.execPath);
  return match ? match[1] : null;
}

let recordingOverlayTeardownTimer: ReturnType<typeof setTimeout> | null = null;
const RECORDING_OVERLAY_IDLE_DESTROY_MS = 15_000;

function cancelRecordingOverlayTeardown(): void {
  if (recordingOverlayTeardownTimer) {
    clearTimeout(recordingOverlayTeardownTimer);
    recordingOverlayTeardownTimer = null;
  }
}

function scheduleRecordingOverlayTeardown(): void {
  cancelRecordingOverlayTeardown();
  recordingOverlayTeardownTimer = setTimeout(() => {
    recordingOverlayTeardownTimer = null;
    if (isQuitting || activeMeetingRecordingId) return;
    BrowserWindow.getAllWindows()
      .filter((w) => (w as BrowserWindow & { _label?: string })._label === "recording-overlay")
      .forEach((w) => {
        if (!w.isDestroyed() && !w.isVisible()) {
          w.destroy();
        }
      });
  }, RECORDING_OVERLAY_IDLE_DESTROY_MS);
  recordingOverlayTeardownTimer.unref();
}

async function bootstrap() {
  // Mirror this process's own logging into the in-memory tail the support
  // bundle reads. Nothing is written to disk and nothing leaves the Mac;
  // see electron/diagnostic-log-buffer.ts.
  captureMainProcessConsole();
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
    return;
  }

  app.on("second-instance", (_event, argv) => {
    // Windows and Linux deliver a protocol launch as a second instance with
    // the URL in argv; macOS delivers `open-url` below instead.
    const url = deepLinkFromArgv(argv);
    if (url) {
      void handleDeepLink(url);
    } else {
      showAndFocusMainWindow();
    }
  });

  // Registered before `ready` so a URL that launched the app is caught and
  // queued until the sidecar is up.
  app.on("open-url", (event, url) => {
    event.preventDefault();
    void handleDeepLink(url);
  });
  if (process.platform !== "darwin") {
    const url = deepLinkFromArgv(process.argv);
    if (url) void handleDeepLink(url);
  }

  await app.whenReady();
  recordLaunchMilestone("app-ready");
  // Opened straight from the DMG: offer the move before anything else
  // starts, since the move relaunches from /Applications.
  if (
    await offerMoveToApplications({
      isPackaged: app.isPackaged && process.env.PLAINSONG_QA_MODE !== "1",
      platform: process.platform,
      bundlePath: runningAppBundlePath(),
      isInApplicationsFolder: () => app.isInApplicationsFolder(),
      ask: async (options) =>
        (await dialog.showMessageBox({ type: "question", ...options })).response,
      move: () => app.moveToApplicationsFolder(),
      log: (message, error) => console.warn(message, error),
    })
  ) {
    return;
  }
  // A run killed mid-dictation (force quit, crash) could not restore audio.
  void mediaMute.recoverStaleMute();

  if (app.isPackaged && process.env.PLAINSONG_QA_MODE !== "1") {
    // Pairs with `protocols:` in electron-builder.yml (CFBundleURLTypes).
    // Packaged-only: in development this would register the bare Electron
    // binary as the handler for every `plainsong://` link on the machine.
    app.setAsDefaultProtocolClient("plainsong");
  }

  installRendererPermissionHandlers();

  // Registered in every mode: the playback route has to exist when the
  // renderer comes from the dev server too, or the in-app player would only
  // work packaged. Bundle assets are still served only when packaged.
  await protocol.handle(RENDERER_SCHEME, async (request) => {
    const playbackToken = playbackTokenFromUrl(request.url);
    if (playbackToken !== null) {
      return servePlayback(request, playbackToken);
    }
    if (devServerUrlIsUsable) {
      return withRendererSecurityHeaders(rendererNotFoundResponse());
    }
    try {
      const rendererRoot = path.join(__dirname, "../dist");
      const assetPath = resolveRendererAssetPath(rendererRoot, request.url);
      // Headers, not just the index.html meta tag: a meta CSP is parsed by
      // the document that carries it and covers nothing else the handler
      // serves, and `frame-ancestors` has no effect in a meta tag at all.
      return withRendererSecurityHeaders(
        await net.fetch(pathToFileURL(assetPath).toString()),
      );
    } catch (error) {
      console.error("[renderer] refused packaged asset request", {
        host: RENDERER_HOST,
        url: request.url,
        error,
      });
      return withRendererSecurityHeaders(rendererNotFoundResponse());
    }
  });

  if (devServerUrlIsUsable) {
    const timeout = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error("timed out")), 5000);
    });

    try {
      const response = await Promise.race([net.fetch(devServerUrl), timeout]);
      const body = await response.text();
      console.log("[dev] net.fetch ok", {
        status: response.status,
        url: devServerUrl,
        bodyPreview: body.slice(0, 80),
      });
    } catch (error) {
      console.error("[dev] net.fetch failed", { url: devServerUrl, error });
    }
  }

  const sidecarPath = getSidecarPath();

  if (!existsSync(sidecarPath)) {
    const message =
      `The Plainsong sidecar binary was not found at:\n${sidecarPath}\n\n` +
      "Build it from source with:\n  bun run sidecar:build:release";
    console.error("[sidecar] missing binary", { sidecarPath });
    dialog.showErrorBox("Plainsong sidecar not found", message);
    broadcastRendererEvent("sidecar-error", { reason: "missing-binary", path: sidecarPath, message });
  }

  const chatgptSession = createChatGPTPlanSession({
    store: new ChatGPTAccountStore(path.join(app.getPath("userData"), "chatgpt-accounts"), createChatGPTStorageCipher(safeStorage)),
    remoteProcessingEnabled: () => chatgptRemoteProcessingEnabled,
    onAccountsChanged: accounts => chatgptPlanController?.accountsChanged(accounts),
    openAuthorizationURL: async url => {
      const authorization = new URL(url);
      if (authorization.origin !== "https://auth.openai.com" || authorization.pathname !== "/api/accounts/authorize") throw new Error("The ChatGPT sign-in address could not be verified.");
      await shell.openExternal(url);
    },
  });
  chatgptPlanController = createChatGPTPlanController(chatgptSession, () => chatgptRemoteProcessingEnabled,
    status => broadcastRendererEvent("chatgpt-account-changed", status));
  chatgptPlanRelay = await startChatGPTPlanRelay({ session: chatgptSession,
    status: () => chatgptPlanController!.relayStatus(), models: () => chatgptPlanController!.relayModels() });
  ipcBridge = new IpcBridge(sidecarPath, spawn, chatgptPlanRelay.sidecarEnvironment, () =>
    activeMeetingRecordingId !== null || dictationSessionCanCancel(dictationPhase) || dictationPhase === "delivering",
  );
  ipcBridge.onSpawned(() => {
    recordLaunchMilestone("sidecar-spawned");
    refreshTray();
    // A restarted sidecar starts with no names; the first spawn sends none
    // because the saved settings have not been read yet.
    if (dictationContactNamesEnabled) syncDictationContactNames(true);
    if (dictationCalendarNamesEnabled) syncDictationCalendarNames(true);
  });
  ipcBridge.onFirstResponse(() => recordLaunchMilestone("sidecar-first-response"));
  ipcBridge.onValidateSender(isTrustedRendererOrigin);
  ipcBridge.onLocalCommand(handleLocalCommand);
  if (qaUpdateFeedUrl !== null) {
    await restrictQaUpdateSession(autoUpdater.netSession);
    console.info("[updater] using launch-only loopback QA feed");
    for (const event of ["checking-for-update", "update-available", "download-progress", "update-downloaded", "error"] as const) {
      autoUpdater.on(event, () => console.info(`[qa:updater] ${event}`));
    }
    app.on("before-quit", () => {
      if (updateStatus.status === "installing") console.info("[qa:updater] app-before-quit");
    });
  }
  configureAutoUpdater(autoUpdater);

  // A sidecar crash mid-recording would otherwise leave the cached phase at
  // "recording" forever: the restarted sidecar boots Idle, every hotkey press
  // resolves to a failing stop_dictation, and the hotkey is wedged. Reset the
  // mirror and tell renderers so their UI resyncs too.
  ipcBridge.onTerminated(() => {
    // The registry died with the process; its restart sweeps the decrypted
    // temporaries. Tokens minted against it must not resolve any more.
    releaseAllPlayback("sidecar terminated", false);
    // Any hold-to-talk session died with the process: drop its watchdog even
    // if the cached phase never left "idle" (start acked, recording event
    // never observed before the crash).
    dictationSessionId = null;
    dictationMeetingAside = false;
    dictationShortcutSignalRuntime.onPhase("idle");
    // The restarted sidecar starts with an empty recent-results list, so the
    // menu must not offer to re-paste entries it no longer has.
    recentDictationResults = [];
    // Unconditional: undoes any mute and refreshes the tray for the cleared
    // list even when the phase already looked idle.
    applyDictationPhase("idle");
    broadcastRendererEvent("dictation-state-changed", { phase: "idle", sidecarReset: true });

    // A meeting dies with the process too. Reporting it as "error" rather than
    // "idle" is deliberate: idle would silently reset the UI as though the user
    // had stopped, and the whole point is that they did not. Audio written
    // before the crash survives — the WAV writer checkpoints its header every
    // five seconds — so the message says recovery is possible.
    if (activeMeetingRecordingId) {
      const interruptedRecordingId = activeMeetingRecordingId;
      broadcastRendererEvent("meeting-recording-state-changed", {
        phase: "recoverable",
        recordingId: interruptedRecordingId,
        message: interruptedMeetingMessage(activeMeetingPhase),
      });
      activeMeetingRecordingId = nextActiveMeetingRecordingId(
        activeMeetingRecordingId,
        { phase: "recoverable", recordingId: interruptedRecordingId },
      );
      activeMeetingPhase = nextActiveMeetingPhase(activeMeetingPhase, activeMeetingRecordingId, {
        phase: "recoverable",
        recordingId: interruptedRecordingId,
      });
      meetingTranscriptionQuitGuard.onMeetingPhase(activeMeetingPhaseForQuit());
      refreshTray();
    }
    meetingTranscriptionQuitGuard.onSidecarLost();
  });

  powerMonitor.on("resume", () => refreshHandsFreeInput(true));
  ipcBridge.onEvent((eventName: string, payload: unknown) => {
    if (eventName === "sidecar-runtime-changed") {
      refreshTray();
    }
    if (
      eventName === "recording-playback-revoked" &&
      payload &&
      typeof payload === "object"
    ) {
      // Vault locked: the sidecar already deleted the plaintext, so the token
      // must stop resolving here as well. The renderer gets the same event.
      playbackTokens.release((payload as { token?: unknown }).token);
    }

    if (eventName === "recording-status-changed" && payload && typeof payload === "object") {
      const { recordingId, status } = payload as { recordingId?: unknown; status?: unknown };
      if (typeof recordingId === "string" && typeof status === "string") {
        meetingTranscriptionQuitGuard.onRecordingStatus(recordingId, status);
        const finished = lifecycleEventForFinishedTranscription(
          activeMeetingRecordingId,
          activeMeetingPhase,
          recordingId,
          status,
        );
        if (finished) {
          activeMeetingRecordingId = nextActiveMeetingRecordingId(
            activeMeetingRecordingId,
            finished,
            activeMeetingPhase,
          );
          activeMeetingPhase = nextActiveMeetingPhase(activeMeetingPhase, activeMeetingRecordingId, finished);
          meetingTranscriptionQuitGuard.onMeetingPhase(activeMeetingPhaseForQuit());
          refreshTray();
        }
      }
    }

    if (eventName === "settings-changed" && payload && typeof payload === "object") {
      applyUiSettings(payload as AppSettings);
      // The sidecar emits this after both normal saves and backup restores.
      // Re-read its now-live settings before re-registering so restored global
      // and native hotkeys take effect without a restart or another save.
      void applyElectronGlobalShortcuts("settings-changed");
    }

    if (
      eventName === "meeting-recording-state-changed" &&
      payload &&
      typeof payload === "object" &&
      "phase" in payload
    ) {
      const lifecycle = payload as {
        phase?: unknown;
        recordingId?: unknown;
        paused?: unknown;
        closedPausedMs?: unknown;
      };
      if (typeof lifecycle.phase === "string") {
        const lifecycleEvent: MeetingLifecycleEvent = {
          phase: lifecycle.phase as MeetingLifecycleEvent["phase"],
          recordingId:
            typeof lifecycle.recordingId === "string" ? lifecycle.recordingId : null,
        };
        activeMeetingRecordingId = nextActiveMeetingRecordingId(
          activeMeetingRecordingId,
          lifecycleEvent,
          activeMeetingPhase,
        );
        activeMeetingPhase = nextActiveMeetingPhase(
          activeMeetingPhase,
          activeMeetingRecordingId,
          lifecycleEvent,
        );
        if (
          typeof lifecycle.paused === "boolean" &&
          lifecycleEvent.recordingId === activeMeetingRecordingId &&
          activeMeetingPhase === "recording"
        ) {
          const now = Date.now();
          const reportedClosed =
            typeof lifecycle.closedPausedMs === "number" && Number.isFinite(lifecycle.closedPausedMs)
              ? Math.max(0, lifecycle.closedPausedMs)
              : null;
          if (lifecycle.paused) {
            trayMeetingPausedSince ??= now;
            trayMeetingClosedPausedMs = reportedClosed ?? trayMeetingClosedPausedMs;
          } else {
            trayMeetingClosedPausedMs =
              reportedClosed ??
              trayMeetingClosedPausedMs + (trayMeetingPausedSince === null ? 0 : now - trayMeetingPausedSince);
            trayMeetingPausedSince = null;
          }
        } else if (activeMeetingPhase !== "recording") {
          trayMeetingPausedSince = null;
        }
        meetingTranscriptionQuitGuard.onMeetingPhase(activeMeetingPhaseForQuit());
        refreshTray();
      }
    }

    if (
      eventName === "dictation-state-changed" &&
      payload &&
      typeof payload === "object" &&
      "phase" in payload &&
      typeof (payload as { phase?: unknown }).phase === "string"
    ) {
      const id = (payload as { sessionId?: unknown }).sessionId;
      // Older stops still publish text and history. Only the newest session
      // can change the pill, shortcut ownership, sounds and output mute.
      if (typeof id === "number" && dictationSessionId !== null && id < dictationSessionId) return;
      const nextPhase = (payload as { phase: string }).phase;
      const sound = dictationSoundsEnabled
        ? dictationSoundForTransition(
            dictationPhase,
            nextPhase,
            (payload as { outcome?: unknown }).outcome,
            (payload as { captureReady?: unknown }).captureReady,
          )
        : null;
      if (dictationShortcutFailureResetTimer) {
        clearTimeout(dictationShortcutFailureResetTimer);
        dictationShortcutFailureResetTimer = null;
      }
      const meetingAside = (payload as { meetingAside?: unknown }).meetingAside;
      if (typeof meetingAside === "boolean") {
        dictationMeetingAside = meetingAside;
      } else if (nextPhase === "idle") {
        dictationMeetingAside = false;
      }
      applyDictationPhase(
        nextPhase,
        sound,
        dictationStartSoundDelayMs((payload as { startSoundDelayMs?: unknown }).startSoundDelayMs),
      );
      // A helper table held back while this session was live can go in now.
      applyDeferredNativeShortcutConfig(`phase ${nextPhase}`);
      const sessionId = (payload as { sessionId?: unknown }).sessionId;
      if (typeof sessionId === "number") {
        dictationSessionId = sessionId;
      }
      // Keep the hold-to-talk watchdog in lockstep with the observed phase:
      // it is cleared as soon as the guarded session leaves "primed"/
      // "recording" through any path (VAD auto-stop, overlay stop, Escape).
      dictationShortcutSignalRuntime.onPhase(dictationPhase);
      syncDictationCancelShortcut();
      if (dictationPhase === "error" && electronClosesDictationError(payload)) {
        scheduleDictationErrorReset();
      }
    }

    if (eventName === "dictation-recovery-results-changed") {
      dictationQuitGuard.onWordsChanged();
    }
    const nextRecoveryResults = nextTrayRecoveryResults(recentDictationResults, eventName, payload);
    if (nextRecoveryResults !== recentDictationResults) {
      recentDictationResults = nextRecoveryResults;
      refreshTray();
    }

    if (eventName === "dictation-vad-signal") {
      void handleDictationVadSignal(payload).catch((error) => {
        surfaceDictationShortcutFailure("dictation voice activation", error);
      });
    }

    // Decide against the memory as it was BEFORE this event, then advance it:
    // "meeting started" is the edge into `recording`, not the state.
    const notification = notificationForSidecarEvent(eventName, payload, {
      settings: notificationSettings,
      mainWindowFocused: mainWindowIsFocused(),
      dictationOverlayVisible: dictationOverlayIsVisible(),
      ...notificationMemory,
    });
    notificationMemory = nextMeetingNotificationMemory(eventName, payload, notificationMemory);
    if (notification) {
      presentNotification(notification);
    }
    if (eventName === "meeting-call-detected") {
      // Never starts anything: the click opens the consent dialog, and the
      // reader decides there. `activeMeetingRecordingId` was already advanced
      // above for this event's ordering, and a meeting in progress has
      // nothing to be offered.
      const offer = notificationForCallDetected(payload, {
        activeMeetingRecordingId,
        mainWindowFocused: mainWindowIsFocused(),
      });
      if (offer) {
        presentNotification(offer);
      }
    }

    broadcastRendererEvent(eventName,
      eventName === "dictation-state-changed" && payload && typeof payload === "object"
        ? { ...payload, ...dictationShortcutSignalRuntime.getActivationState() }
        : payload);
  });

  ipcBridge.onWindowCommand((command: string, payload: unknown) => {
    if (command === "show-dictation-overlay") {
      if (showDictationOverlayEnabled) {
        showOverlayWindow(getOrCreateOverlayWindow("dictation"));
      }
    } else if (command === "show-recording-overlay") {
      cancelRecordingOverlayTeardown();
      if (showRecordingOverlayEnabled) {
        showOverlayWindow(getOrCreateOverlayWindow("recording"));
      }
    } else if (command === "open-main") {
      showAndFocusMainWindow();
    } else if (command === "open-main-to") {
      showAndFocusMainWindow();
      broadcastRendererEvent("main-view-requested", payload ?? {});
    } else if (command === "hide-dictation-overlay") {
      BrowserWindow.getAllWindows()
        .filter((w) => (w as BrowserWindow & { _label?: string })._label === "dictation-overlay")
        .forEach((w) => w.hide());
    } else if (command === "hide-recording-overlay") {
      BrowserWindow.getAllWindows()
        .filter((w) => (w as BrowserWindow & { _label?: string })._label === "recording-overlay")
        .forEach((w) => w.hide());
      scheduleRecordingOverlayTeardown();
    }
  });

  ipcBridge.onCommandResolved((command, args, result) => {
    if (command === "apply_global_shortcuts_now") {
      void applyElectronGlobalShortcuts(command);
    } else if (command === "get_permission_diagnostics" || command === "request_dictation_permissions") {
      refreshNativeShortcutPermission(result);
    } else if (
      command === "update_recording_notes"
      && typeof args === "object"
      && args !== null
      && "recordingId" in args
      && typeof args.recordingId === "string"
      && args.recordingId.trim().length > 0
    ) {
      broadcastRendererEvent("recording-notes-updated", { recordingId: args.recordingId });
    }
  });

  ipcBridge.start();

  // Overlap main window + renderer startup with sidecar initialization and the
  // first `get_settings` round-trip instead of serializing Chromium creation
  // behind Rust startup. `applyUiSettings` updates the live window once ready.
  const startupSettingsPromise = ipcBridge
    .invoke("get_settings")
    .then((result) => result as AppSettings)
    .catch((error) => {
      console.error("[main] Failed to read window ui settings:", error);
      return undefined;
    });

  if (!mainWindow || mainWindow.isDestroyed()) {
    mainWindow = createMainWindow();
  }
  loadOverlayPlacements();
  createTray();

  const startupSettings = await startupSettingsPromise;
  if (startupSettings) {
    applyUiSettings(startupSettings);
  }
  // A hotkey can still create the pill on demand. Warming its hidden renderer
  // waits for the main view, with a fallback if that view fails to load.
  overlayWarmupTimer = setTimeout(prepareOverlayWindows, 3000);
  overlayWarmupTimer.unref();
  await applyElectronGlobalShortcuts("startup", startupSettings);
  bootstrapComplete = true;
  refreshTray();
  flushPendingDeepLinks();
}

void bootstrap();
