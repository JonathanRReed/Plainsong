import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { describe, expect, it, vi } from "vitest";
import { resolveDictationShortcutStartOptions } from "../../electron/dictation-shortcut-controller";
import {
  dictationBindingConflictSources,
  electronFallbackDictationBindings,
  registrableDictationBindings,
  resolveDictationBindings,
  validateDictationBindings,
} from "../../electron/dictation-bindings";
import {
  convertShortcutToAccelerator,
  findConflictingShortcuts,
  refusedShortcutConflict,
} from "../../electron/shortcut-registration";
import { describeTrayStatus } from "../../electron/tray-status";
import { dictationSessionCanCancel } from "../../electron/native-macos-shortcut";
import { updaterInstallBlockedByActiveMeeting } from "../../electron/updater-channel";
import { deepLinkFromArgv, deepLinkNeedsRecordingNotice, LINK_RECORDING_NOTICE, LINK_RECORDING_NOTICE_MS } from "../../electron/deep-link-policy";
import { createMainWindowRequests } from "../../electron/main-window-requests";

const main = readFileSync(process.env.PLAINSONG_TEST_MAIN_SOURCE ?? "electron/main.ts", "utf8");

function functionSource(name: string): string {
  const start = main.search(new RegExp(`^(?:async )?function ${name}\\(`, "m"));
  expect(start).toBeGreaterThanOrEqual(0);
  const end = main.indexOf("\n}", start) + 2;
  return main.slice(start, end);
}

function evaluate(source: string, name: string, dependencies: Record<string, unknown>) {
  const code = stripTypeScriptTypes(source);
  return new Function(...Object.keys(dependencies), `${code}\nreturn ${name};`)(...Object.values(dependencies));
}

describe("main-process lifecycle handoffs", () => {
  it("resets renderer dictation session IDs when the sidecar dies while main is idle", () => {
    const start = main.indexOf('ipcBridge.onTerminated(() => {');
    const end = main.indexOf("    // A meeting dies", start);
    const callbackBody = main.slice(start + 'ipcBridge.onTerminated(() => {'.length, end);
    const broadcastRendererEvent = vi.fn();
    const reset = evaluate("function reset() {\n" + callbackBody + "\nreturn dictationSessionId;\n}", "reset", {
      dictationPhase: "idle", dictationSessionId: 42, dictationMeetingAside: false,
      recentDictationResults: [],
      releaseAllPlayback: vi.fn(),
      dictationShortcutSignalRuntime: { onPhase: vi.fn() },
      applyDictationPhase: vi.fn(),
      broadcastRendererEvent,
    });

    expect(reset()).toBeNull();
    expect(broadcastRendererEvent).toHaveBeenCalledExactlyOnceWith("dictation-state-changed", {
      phase: "idle", sidecarReset: true,
    });
  });

  it.each(["stopping", "transcribing", "delivering"])("shows a refused start without replacing %s", (dictationPhase) => {
    const broadcastRendererEvent = vi.fn();
    const surfaceFailure = evaluate(functionSource("surfaceDictationShortcutFailure"), "surfaceDictationShortcutFailure", {
      dictationPhase, dictationSessionCanCancel,
      console: { error: vi.fn() },
      dictationShortcutFailureMessage: () => "Dictation is running. Finish it, then try again.",
      dictationOverlayIsVisible: () => true,
      DICTATION_SHORTCUT_FAILURE_VISIBLE_MS: 2000,
      broadcastRendererEvent,
    });
    surfaceFailure("dictation shortcut", new Error("busy"));
    expect(broadcastRendererEvent).toHaveBeenCalledExactlyOnceWith("dictation-source-notice", {
      message: "Dictation is running. Finish it, then try again.", durationMs: 2000,
    });
  });

  it("preserves live dictation controls after a shortcut request fails", () => {
    const applyDictationPhase = vi.fn();
    const scheduleDictationErrorReset = vi.fn();
    const surfaceFailure = evaluate(functionSource("surfaceDictationShortcutFailure"), "surfaceDictationShortcutFailure", {
      dictationPhase: "recording",
      dictationSessionCanCancel,
      console: { error: vi.fn() },
      dictationShortcutFailureMessage: () => "Could not stop",
      applyDictationPhase,
      dictationShortcutSignalRuntime: { onPhase: vi.fn() },
      showDictationOverlayEnabled: false,
      broadcastRendererEvent: vi.fn(),
      scheduleDictationErrorReset,
    });

    surfaceFailure("dictation cancel", new Error("Could not stop"));

    expect(applyDictationPhase).not.toHaveBeenCalled();
    expect(scheduleDictationErrorReset).not.toHaveBeenCalled();
  });

  it.each(["win32", "linux", "darwin"] as const)("routes initial protocol arguments on %s", (platform) => {
    const bootstrap = functionSource("bootstrap");
    const registration = bootstrap.slice(bootstrap.indexOf('  app.on("second-instance"'), bootstrap.indexOf("  await app.whenReady();"));
    const handleDeepLink = vi.fn();
    evaluate("function register() {\n" + registration + "\n}", "register", {
      app: { on: vi.fn() },
      process: { platform, argv: ["Plainsong", "plainsong://meeting/start"] },
      deepLinkFromArgv,
      handleDeepLink,
    })();

    expect(handleDeepLink.mock.calls).toEqual(platform === "darwin" ? [] : [["plainsong://meeting/start"]]);
  });

  it("routes a second-instance record link without focusing the main window", () => {
    const bootstrap = functionSource("bootstrap");
    const start = bootstrap.indexOf('  app.on("second-instance"');
    const handler = bootstrap.slice(start, bootstrap.indexOf("\n  });", start) + 6);
    const handleDeepLink = vi.fn();
    const focus = vi.fn();
    evaluate("function register() {\n" + handler + "\n}", "register", {
      app: { on: (_event: string, callback: (event: unknown, args: string[]) => void) => {
        callback(null, ["Plainsong", "plainsong://record"]);
      } },
      deepLinkFromArgv,
      handleDeepLink,
      showAndFocusMainWindow: focus,
    })();

    expect(handleDeepLink).toHaveBeenCalledExactlyOnceWith("plainsong://record");
    expect(focus).not.toHaveBeenCalled();
  });

  it("reuses a main window opened by a second launch while startup settings are pending", async () => {
    const bootstrap = functionSource("bootstrap");
    const handlerStart = bootstrap.indexOf('app.on("second-instance"');
    const handler = bootstrap.slice(handlerStart, bootstrap.indexOf("\n  });", handlerStart) + 6);
    const startup = bootstrap.slice(bootstrap.indexOf("  ipcBridge.start();"), bootstrap.lastIndexOf("\n}"));
    const window = {
      isDestroyed: () => false,
      isMinimized: () => false,
      show: vi.fn(),
      focus: vi.fn(),
    };
    const createMainWindow = vi.fn(() => ({ ...window }));
    const applyUiSettings = vi.fn();
    let finishSettings: (settings: object) => void = () => { throw new Error("settings were not requested"); };
    const settings = new Promise<object>((resolve) => { finishSettings = resolve; });
    let secondInstance: ((_event: unknown, args: string[]) => void) | undefined;
    const run = evaluate(`
      let mainWindow = null;
      let overlayWarmupTimer;
      let bootstrapComplete = false;
      ${functionSource("showAndFocusMainWindow")}
      ${handler}
      async function finishBootstrap() {
        ${startup}
        return mainWindow;
      }
    `, "finishBootstrap", {
      app: {
        on: (_event: string, callback: typeof secondInstance) => { secondInstance = callback; },
        focus: vi.fn(),
      },
      deepLinkFromArgv: () => null,
      createMainWindow,
      ipcBridge: { start: () => {}, invoke: () => settings },
      applyUiSettings,
      loadOverlayPlacements: () => {},
      prepareOverlayWindows: () => {},
      setTimeout: () => ({ unref: () => {} }),
      applyElectronGlobalShortcuts: async () => {},
      createTray: () => {},
      refreshTray: () => {},
      flushPendingDeepLinks: () => {},
    });
    const bootstrapped = run();
    secondInstance!(null, []);
    const firstWindow = createMainWindow.mock.results[0]?.value;
    finishSettings({ ui: { alwaysOnTop: true } });

    expect(await bootstrapped).toBe(firstWindow);
    expect(createMainWindow).toHaveBeenCalledOnce();
    expect(firstWindow?.focus).toHaveBeenCalledOnce();
    expect(applyUiSettings).toHaveBeenCalledWith({ ui: { alwaysOnTop: true } });
  });

  it("shows an inactive pill before a record link starts with the usual pill disabled", async () => {
    const actions: string[] = [];
    const overlay = {
      webContents: {
        isLoadingMainFrame: () => true,
        once: (event: string, loaded: () => void) => {
          actions.push(`wait for ${event}`);
          loaded();
        },
      },
    };
    const resend = vi.fn();
    const perform = evaluate(
      ["overlayLoaded", "announceLinkStartedRecording", "performDeepLink"].map(functionSource).join("\n"),
      "performDeepLink",
      {
        LINK_NOTICE_LOAD_WAIT_MS: 50,
        OVERLAY_EVENT_SETTLE_MS: 0,
        pendingLinkStart: null,
        showDictationOverlayEnabled: false,
        getOrCreateOverlayWindow: () => overlay,
        showOverlayWindow: () => actions.push("show pill"),
        broadcastRendererEvent: (event: string) => actions.push(event),
        resendOverlayEventWhenReady: resend,
        LINK_RECORDING_NOTICE, LINK_RECORDING_NOTICE_MS, deepLinkNeedsRecordingNotice,
        isDictationLive: () => false,
        ipcBridge: { invoke: async (command: string) => actions.push(command) },
      },
    );
    await perform({ kind: "record" });
    // The microphone waits for a cold pill to load, so the notice is up first.
    expect(actions).toEqual([
      "show pill",
      "wait for did-finish-load",
      "dictation-source-notice",
      "start_dictation",
    ]);
    expect(resend).toHaveBeenCalledWith(overlay, "dictation-source-notice", {
      source: "deep_link", message: "Recording from a link", durationMs: 1000,
    });
  });

  it("starts once for two record links, and not at all when a stop link arrives first", async () => {
    const run = async (second: "record" | "stop") => {
      const started: string[] = [];
      let loaded: () => void = () => {};
      const overlay = {
        webContents: {
          isLoadingMainFrame: () => true,
          once: (_event: string, done: () => void) => { loaded = done; },
        },
      };
      const perform = evaluate(
        ["overlayLoaded", "announceLinkStartedRecording", "performDeepLink"].map(functionSource).join("\n"),
        "performDeepLink",
        {
          LINK_NOTICE_LOAD_WAIT_MS: 5_000,
          OVERLAY_EVENT_SETTLE_MS: 0,
          pendingLinkStart: null,
          getOrCreateOverlayWindow: () => overlay,
          showOverlayWindow: () => {},
          broadcastRendererEvent: () => {},
          resendOverlayEventWhenReady: () => {},
          LINK_RECORDING_NOTICE, LINK_RECORDING_NOTICE_MS, deepLinkNeedsRecordingNotice,
          isDictationLive: () => false,
          ipcBridge: { invoke: async (command: string) => started.push(command) },
        },
      );
      const first = perform({ kind: "record" });
      const other = await perform({ kind: second });
      loaded();
      return { first: await first, other, started };
    };

    expect(await run("record")).toEqual({
      first: "performed",
      other: "ignored_already_starting",
      started: ["start_dictation"],
    });
    expect(await run("stop")).toEqual({
      first: "cancelled_before_start",
      other: "performed",
      started: [],
    });
  });

  it("focuses the main window and asks for meeting consent when a link requests a meeting", async () => {
    const actions: string[] = [];
    const perform = evaluate(
      `${functionSource("requestMeetingRecording")}\n${functionSource("performDeepLink")}`,
      "performDeepLink",
      {
        showAndFocusMainWindow: () => actions.push("focus main"),
        broadcastRendererEvent: (event: string) => actions.push(event),
        ipcBridge: { invoke: async (command: string) => actions.push(command) },
      },
    );
    await perform({ kind: "meeting_start" });
    expect(actions).toEqual(["focus main", "meeting-start-requested"]);
  });

  it("delivers the meeting consent request after a suspended renderer remounts", async () => {
    const received: string[] = [];
    const window = {};
    const mailbox = createMainWindowRequests((event) => received.push(event));
    const perform = evaluate(
      ["broadcastRendererEvent", "requestMeetingRecording", "performDeepLink"].map(functionSource).join("\n"),
      "performDeepLink",
      {
        showAndFocusMainWindow: vi.fn(),
        BrowserWindow: { getAllWindows: () => [window] },
        mainWindowRequests: new Map([[window, mailbox]]),
        sendRendererEvent: vi.fn(),
      },
    );
    await perform({ kind: "meeting_start" });
    expect(received).toEqual([]);
    mailbox.ready();
    expect(received).toContain("meeting-start-requested");
  });

  it.each(["power_rewrite", "normal_speed"])("starts hands-free dictation with the selected %s profile", async (profile) => {
    const startHandsFree = vi.fn();
    const handle = evaluate(functionSource("handleDictationVadSignal"), "handleDictationVadSignal", {
      ipcBridge: {}, dictationPhase: "idle", dictationSessionId: null,
      resolveDictationVadStop: () => null, qaLog: vi.fn(),
      latestShortcutSettings: { transcription: { dictationProfile: profile } },
      resolveDictationShortcutStartOptions, dictationShortcutSignalRuntime: { startHandsFree },
    });
    await handle({ signal: "hands_free_start" });
    expect(startHandsFree).toHaveBeenCalledWith({ profile, handsFreeTrigger: true });
  });

  it("reapplies shortcuts after the wizard observes an accessibility grant", () => {
    const commandResolved = main.match(/ipcBridge\.onCommandResolved\(\(([\s\S]+?)\) => \{([\s\S]+?)\n  \}\);/);
    expect(commandResolved).not.toBeNull();
    const refreshNativeShortcutPermission = vi.fn();
    const onCommandResolved = evaluate(
      `function onCommandResolved(${commandResolved![1]}) {${commandResolved![2]}\n}`,
      "onCommandResolved",
      { refreshNativeShortcutPermission },
    );
    onCommandResolved("get_permission_diagnostics", {}, { accessibilityReady: true });
    expect(refreshNativeShortcutPermission).toHaveBeenCalledWith({ accessibilityReady: true });
  });

  it("retries a degraded helper once when accessibility permission becomes available", () => {
    const applyElectronGlobalShortcuts = vi.fn();
    const latestShortcutSettings = { shortcuts: { toggleDictation: "Ctrl+Shift+D" } };
    const onPermission = evaluate(functionSource("refreshNativeShortcutPermission"), "refreshNativeShortcutPermission", {
      process: { platform: "darwin" }, isQuitting: false,
      nativeShortcutAccessibilityGranted: false, nativeShortcutRetryAttempts: 2,
      nativeShortcutRetryTimer: null, nativeShortcutAvailable: false,
      latestShortcutSettings, applyElectronGlobalShortcuts,
    });
    onPermission({ accessibilityTrusted: false });
    expect(applyElectronGlobalShortcuts).not.toHaveBeenCalled();
    onPermission({ accessibilityTrusted: true });
    onPermission({ accessibilityTrusted: true });
    expect(applyElectronGlobalShortcuts).toHaveBeenCalledExactlyOnceWith("accessibility granted", latestShortcutSettings);
  });

  it("schedules bounded recovery when the current native helper crashes", () => {
    let options: { onUnavailable: (status: unknown) => void } | undefined;
    const scheduleNativeShortcutRetry = vi.fn();
    const start = evaluate(functionSource("startNativeShortcutControllerIfNeeded"), "startNativeShortcutControllerIfNeeded", {
      registrableDictationBindings: (bindings: unknown) => bindings, resolveDictationBindings,
      buildNativeHelperBindingTable: () => [], normalizeNativeShortcutHelperShortcut: (value: string) => value,
      resolveDictationShortcutBehavior: () => "hold_to_talk",
      appliedNativeShortcutConfig: null, nativeShortcutController: null, dictationPhase: "idle",
      nativeShortcutDownBindings: new Set(), resolveNativeHelperConfigApplication: () => ({ action: "apply" }),
      pendingNativeShortcutSettings: null, cancelNativeShortcutOwner: vi.fn(), disposeNativeShortcutController: () => {},
      startNativeMacosShortcutController: (input: typeof options) => {
        options = input;
        return { status: { available: true }, setSessionActive: () => {} };
      },
      process: { platform: "darwin" }, getNativeShortcutHelperPath: () => "/fake/helper",
      dictationSessionCanCancel, dictationSessionId: null, setNativeShortcutAvailable: () => {},
      scheduleNativeShortcutRetry,
    });
    start({});
    options!.onUnavailable({ available: false, reason: "helper_unavailable" });
    expect(scheduleNativeShortcutRetry).toHaveBeenCalledTimes(1);
  });

  it("stops respawning after two quick failures and resets the budget after a healthy run", () => {
    vi.useFakeTimers();
    try {
      const applyElectronGlobalShortcuts = vi.fn();
      const retry = evaluate(functionSource("scheduleNativeShortcutRetry"), "scheduleNativeShortcutRetry", {
        isQuitting: false, nativeShortcutRetryTimer: null, nativeShortcutRetryAttempts: 0,
        nativeShortcutAvailable: false, latestShortcutSettings: {}, applyElectronGlobalShortcuts,
      });
      retry(0);
      vi.advanceTimersByTime(1_000);
      retry(1);
      vi.advanceTimersByTime(2_000);
      retry(1);
      vi.advanceTimersByTime(60_000);
      expect(applyElectronGlobalShortcuts).toHaveBeenCalledTimes(2);
      retry(30_000);
      vi.advanceTimersByTime(1_000);
      expect(applyElectronGlobalShortcuts).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("queues a resume reopen behind an in-flight hands-free device check", async () => {
    expect(main.includes('powerMonitor.on("resume",')).toBe(true);
    const invokeSidecar = vi.fn(async () => null);
    const refresh = evaluate(functionSource("refreshHandsFreeInput"), "refreshHandsFreeInput", {
      ipcBridge: { invokeSidecar, getRuntimeStatus: () => ({ ready: true }) },
      latestShortcutSettings: { transcription: { dictationHandsFreeEnabled: true } },
      isQuitting: false, handsFreeInputRefresh: null,
    });
    refresh(false);
    refresh(false);
    refresh(true);
    expect(invokeSidecar).toHaveBeenCalledExactlyOnceWith("refresh_hands_free_input", { reopen: false });
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(invokeSidecar).toHaveBeenNthCalledWith(2, "refresh_hands_free_input", { reopen: true });
  });

  it("reports a shortcut macOS refuses to register to Settings", async () => {
    const broadcast = vi.fn();
    const apply = evaluate(functionSource("applyElectronGlobalShortcuts"), "applyElectronGlobalShortcuts", {
      ipcBridge: {}, latestShortcutSettings: null, startNativeShortcutControllerIfNeeded: () => {}, isQuitting: false, handsFreeInputCheckTimer: null,
      nativeShortcutAvailable: false, dictationBindingIssues: [], shortcutConflicts: [],
      resolveDictationBindings, validateDictationBindings, registrableDictationBindings,
      findConflictingShortcuts, dictationBindingConflictSources, electronFallbackDictationBindings,
      convertShortcutToAccelerator, refusedShortcutConflict,
      broadcastRendererEvent: broadcast, resolveDictationShortcutBehavior: () => "toggle",
      dictationEscapeFallback: { sync: () => {} }, syncDictationCancelShortcut: () => {},
      globalShortcut: { unregisterAll: () => {}, register: () => false }, refreshTray: () => {},
      console: { log: () => {}, warn: () => {}, error: () => {} },
    });

    await apply("test", {
      shortcuts: { toggleDictation: "Alt+D", openWindow: "Cmd+Shift+O" },
      transcription: {},
    });

    const last = (event: string) => broadcast.mock.calls.filter(([name]) => name === event).at(-1)?.[1];
    expect(last("dictation-shortcut-capability-changed").bindingIssues).toEqual([
      expect.objectContaining({ bindingId: "primary", code: "refused_by_system" }),
    ]);
    expect(last("shortcut-conflicts-changed").conflicts).toEqual([
      expect.objectContaining({ field: "openWindow", refused: true }),
    ]);
  });

  it("P1: routes a deferred helper's release using its original settings", async () => {
    const original = { shortcuts: { dictationBindings: [{ id: "held", trigger: { kind: "key", accelerator: "Ctrl+Shift+D" }, action: { kind: "dictation", behavior: "hold", modeId: null } }] } };
    const latest = { shortcuts: { dictationBindings: [] } };
    let options: { onEvent: (event: unknown) => void } | undefined;
    const transitions = vi.fn();
    const handleNative = evaluate(functionSource("handleNativeDictationShortcutEvent"), "handleNativeDictationShortcutEvent", {
      qaLog: () => {}, dictationPhase: "recording", nativeShortcutAvailable: true,
      shouldHandleDictationShortcutSource: () => true, nativeShortcutDownBindings: new Set(["held"]),
      trackNativeShortcutDownBindings: () => new Set(), applyDeferredNativeShortcutConfig: () => {},
      normalizeNativeShortcutEvent: () => ({ signal: "released", bindingId: "held" }),
      resolveDictationBindings, handleDictationBindingTransition: transitions,
    });
    const start = evaluate(functionSource("startNativeShortcutControllerIfNeeded"), "startNativeShortcutControllerIfNeeded", {
      registrableDictationBindings: (bindings: unknown) => bindings, resolveDictationBindings,
      buildNativeHelperBindingTable: () => [], normalizeNativeShortcutHelperShortcut: (value: string) => value,
      resolveDictationShortcutBehavior: () => "hold_to_talk",
      appliedNativeShortcutConfig: null, nativeShortcutController: null, dictationPhase: "idle",
      nativeShortcutDownBindings: new Set(), resolveNativeHelperConfigApplication: () => ({ action: "apply" }),
      pendingNativeShortcutSettings: null, cancelNativeShortcutOwner: () => {}, disposeNativeShortcutController: () => {},
      startNativeMacosShortcutController: (input: typeof options) => {
        options = input;
        return { status: { available: true }, setSessionActive: () => {} };
      },
      process: { platform: "darwin" }, getNativeShortcutHelperPath: () => "/fake/helper",
      latestShortcutSettings: latest, handleNativeDictationShortcutEvent: handleNative,
      surfaceDictationShortcutFailure: vi.fn(), dictationSessionCanCancel,
      dictationSessionId: null, setNativeShortcutAvailable: () => {},
    });
    start(original);
    expect(options).toBeDefined();
    options!.onEvent({ event: "up", bindingId: "held" });
    await Promise.resolve();
    expect(transitions).toHaveBeenCalledWith(original, original.shortcuts.dictationBindings[0], "up", { event: "up", bindingId: "held" });
  });

  it("P1: refuses an update restart while dictation is recording", async () => {
    const start = main.indexOf("prepareToQuit: async () => {");
    expect(start).toBeGreaterThan(0);
    const bodyStart = main.indexOf("{", start) + 1;
    const bodyEnd = main.indexOf("\n    },", bodyStart);
    const prepare = evaluate(`async function prepare() {${main.slice(bodyStart, bodyEnd)}\n}`, "prepare", {
      activeMeetingRecordingId: null, updaterInstallBlockedByActiveMeeting,
      dictationPhase: "recording", dictationSessionCanCancel,
      flushRendererDraftsBeforeQuit: async () => true,
    });
    await expect(prepare()).rejects.toThrow(/dictation/i);
  });

  it("P2: shows unavailable audio instead of Ready after a sidecar crash", () => {
    const status = evaluate(functionSource("currentTrayStatus"), "currentTrayStatus", {
      activeMeetingRecordingId: null, trayMeetingId: null, trayMeetingStartedAt: null,
      trayMeetingPausedSince: null, trayMeetingClosedPausedMs: 0, activeMeetingPhase: null,
      dictationPhase: "idle", dictationLiveSince: null, describeTrayStatus,
      ipcBridge: { getRuntimeStatus: () => ({ ready: false, reason: "crash" }) },
    });
    expect(status()).toMatchObject({ statusLine: "Audio service unavailable", ticking: false, meetingControl: "busy" });
  });
});
