import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AsrProviderManager } from "@/components/asr-provider-manager";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  getInventory: vi.fn(),
  getSettings: vi.fn(),
  updateSettings: vi.fn(),
  getPermissionDiagnostics: vi.fn(),
  requestAppleSpeechPermission: vi.fn(),
  listen: vi.fn(async (_event: string, _handler: (event: unknown) => void) => () => {}),
}));

vi.mock("@/lib/electron", () => ({
  invoke: (...args: unknown[]) => mocks.invoke(...args),
  listen: (event: string, handler: (event: unknown) => void) => mocks.listen(event, handler),
}));

vi.mock("@/lib/backend/asr", () => ({
  refreshAsrRuntimeProbes: vi.fn(async () => {}),
  repairLocalModelCache: vi.fn(async () => ({ repairedCount: 0, removedPaths: [], notes: [] })),
  getAsrProviderInventory: (...args: unknown[]) => mocks.getInventory(...args),
}));

vi.mock("@/lib/backend/settings", () => ({
  getSettings: (...args: unknown[]) => mocks.getSettings(...args),
  updateSettings: (...args: unknown[]) => mocks.updateSettings(...args),
  getPermissionDiagnostics: (...args: unknown[]) => mocks.getPermissionDiagnostics(...args),
  requestAppleSpeechPermission: (...args: unknown[]) =>
    mocks.requestAppleSpeechPermission(...args),
  openPermissionSettings: vi.fn(async () => {}),
  cancelAppleSpeechLanguageInstall: vi.fn(async () => {}),
  installAppleSpeechLanguage: vi.fn(async () => ({ notes: [] })),
  openInstalledPlainsongApp: vi.fn(async () => {}),
  repairCursorInsertPermissions: vi.fn(async () => ({})),
}));

vi.mock("@/lib/asr-benchmark-audio", () => ({
  readAsrBenchmarkAudio: vi.fn(),
}));

const appleSettings = {
  transcription: {
    defaultProvider: "macos_apple_speech",
    selectedModelId: "macos_apple_speech",
    useSharedAsrSelection: true,
    dictationProvider: "macos_apple_speech",
    dictationModelId: "macos_apple_speech",
    meetingProvider: "distil_whisper",
    meetingModelId: "distil-large-v3.5",
    meetingRoutePolicy: "prefer_local",
    platformOptimization: {
      mode: "auto",
      fallbackPolicy: "local_only",
      macos: { appleNativeEnabled: true, mlxEnabled: true },
      windows: { foundryEnabled: false, windowsSdkDictationEnabled: false },
      manualEnginePriority: [],
    },
  },
};

function appleInventory(status: string | null) {
  return [
    {
      providerType: "macos_apple_speech",
      name: "Apple Speech (On-Device)",
      description: "On-device Apple Speech",
      isAvailable: true,
      inferenceEnabled: true,
      selectedModelId: "macos_apple_speech",
      modelOptions: [
        { id: "macos_apple_speech", label: "Apple Speech · on-device dictation" },
      ],
      downloadStatus: "Downloaded",
      platformReadiness:
        status === null
          ? null
          : {
              status,
              ready: status === "authorized",
              platformSupported: true,
              helperPresent: true,
              authorization:
                status === "authorized"
                  ? "authorized"
                  : status === "authorization_denied"
                    ? "denied"
                    : "not_determined",
              locale: "en_US",
              localeSupported: true,
              onDeviceAvailable: status === "authorized",
              recognizerAvailable: status === "authorized",
              message: `Apple Speech status: ${status}`,
              setupAction: status === "authorized" ? null : "Allow Speech Recognition.",
            },
    },
  ];
}

describe("AsrProviderManager Apple Speech permission", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSettings.mockResolvedValue(appleSettings);
    mocks.updateSettings.mockResolvedValue(undefined);
    mocks.getPermissionDiagnostics.mockResolvedValue({
      microphoneReady: true,
      speechRecognitionReady: false,
      accessibilityReady: true,
      accessibilityTrusted: true,
      postEventReady: true,
      automationReady: false,
      notes: [],
    });
    mocks.requestAppleSpeechPermission.mockResolvedValue({});
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === "list_asr_benchmarks") return [];
      return null;
    });
  });

  it.each([
    ["not determined", "authorization_not_determined"],
    ["authorized", "authorized"],
  ] as const)("keeps %s readiness passive on mount and refresh", async (_label, status) => {
    mocks.getInventory.mockResolvedValue(appleInventory(status));
    render(<AsrProviderManager />);

    expect(await screen.findByText("Apple Speech setup")).toBeInTheDocument();
    expect(mocks.requestAppleSpeechPermission).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getAllByRole("button", { name: "Re-check readiness" })[0],
    );
    await waitFor(() => expect(mocks.getInventory.mock.calls.length).toBeGreaterThan(1));
    expect(mocks.requestAppleSpeechPermission).not.toHaveBeenCalled();
  });

  it("requests permission once only from the explicit control, then refreshes", async () => {
    mocks.getInventory.mockResolvedValue(
      appleInventory("authorization_not_determined"),
    );
    render(<AsrProviderManager />);
    const button = await screen.findByRole("button", {
      name: "Request Apple permissions",
    });
    const inventoryCallsBefore = mocks.getInventory.mock.calls.length;
    const diagnosticCallsBefore = mocks.getPermissionDiagnostics.mock.calls.length;

    fireEvent.click(button);

    await waitFor(() =>
      expect(mocks.requestAppleSpeechPermission).toHaveBeenCalledTimes(1),
    );
    await waitFor(() =>
      expect(mocks.getInventory.mock.calls.length).toBeGreaterThan(
        inventoryCallsBefore,
      ),
    );
    expect(mocks.getPermissionDiagnostics.mock.calls.length).toBeGreaterThan(
      diagnosticCallsBefore,
    );
  });
});

describe("AsrProviderManager model download", () => {
  it("explains a failed download without the request text", async () => {
    mocks.getSettings.mockResolvedValue(appleSettings);
    mocks.getPermissionDiagnostics.mockResolvedValue({ notes: [] });
    const whisper = {
      providerType: "whisper", name: "Whisper", description: "Local",
      isAvailable: false, inferenceEnabled: true, selectedModelId: "base.en",
      modelOptions: [{ id: "base.en", label: "Whisper Base (English)" }],
      downloadStatus: "not_downloaded", platformReadiness: null,
      runtimeStatus: "missing_model", runtimeMessage: null,
      runtimeDetails: { setupAction: null }, engineDiagnostics: null,
      modelInfo: { name: "base.en", size: "142 MB", languages: ["en"], speed: "fast", accuracy: "good" },
    };
    mocks.getInventory.mockResolvedValue([whisper]);
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === "download_asr_models") {
        throw new Error(
          "Error invoking remote method 'sidecar:invoke': Error: error sending request for url (https://example.test/ggml-base.en.bin)",
        );
      }
      if (command === "get_asr_providers") return [whisper];
      return command === "list_asr_benchmarks" ? [] : null;
    });
    render(<AsrProviderManager />);

    fireEvent.click(await screen.findByText("Repair speech models"));
    fireEvent.click(await screen.findByRole("button", { name: /^download/i }));

    expect(await screen.findByText(/couldn't reach the download server/i)).toBeInTheDocument();
    expect(screen.queryByText(/sending request/i)).not.toBeInTheDocument();
  });
});

describe("AsrProviderManager download progress", () => {
  it("shows a download's progress only on the model being downloaded", async () => {
    let selectedModelId = "base.en";
    const whisper = () => ({
      providerType: "whisper", name: "Whisper", description: "Local",
      isAvailable: false, inferenceEnabled: true, selectedModelId,
      modelOptions: [
        { id: "base.en", label: "Whisper Base (English)" },
        { id: "small", label: "Whisper Small" },
      ],
      downloadStatus: "not_downloaded", platformReadiness: null,
      runtimeStatus: "missing_model", runtimeMessage: null,
      runtimeDetails: { setupAction: null }, engineDiagnostics: null,
      modelInfo: { name: selectedModelId, sizeMb: 142, languages: ["en"] },
    });
    mocks.getSettings.mockResolvedValue(appleSettings);
    mocks.getPermissionDiagnostics.mockResolvedValue({ notes: [] });
    mocks.getInventory.mockImplementation(async () => [whisper()]);
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === "download_asr_models") return new Promise(() => {});
      if (command === "get_asr_providers") return [whisper()];
      return command === "list_asr_benchmarks" ? [] : null;
    });
    mocks.listen.mockClear();
    render(<AsrProviderManager />);
    fireEvent.click(await screen.findByText("Repair speech models"));
    fireEvent.click(await screen.findByRole("button", { name: /^download/i }));
    const progress = mocks.listen.mock.calls.find(
      ([event]) => event === "asr-download-progress",
    )![1];
    // Reloads the model list, which is how a changed model reaches the card.
    const show = async (modelId: string) => {
      selectedModelId = modelId;
      fireEvent.click(screen.getByRole("button", { name: "Repair" }));
      await screen.findByText(modelId);
    };

    act(() => progress({ payload: ["whisper", 40, "base.en"] }));
    expect(screen.getByText("40%")).toBeInTheDocument();

    await show("small");
    expect(screen.queryByText("40%")).not.toBeInTheDocument();
    expect(screen.getByText("Download Required")).toBeInTheDocument();
    act(() => progress({ payload: ["whisper", 41, "base.en"] }));
    expect(screen.queryByText("41%")).not.toBeInTheDocument();

    await show("base.en");
    expect(screen.getByText("41%")).toBeInTheDocument();
  });
});

describe("AsrProviderManager cloud speech disclosure", () => {
  it("says what the active cloud dictation service receives", async () => {
    mocks.getSettings.mockResolvedValue({
      transcription: {
        ...appleSettings.transcription,
        defaultProvider: "groq",
        selectedModelId: "whisper-large-v3",
        dictationProvider: "groq",
        dictationModelId: "whisper-large-v3",
      },
    });
    mocks.getPermissionDiagnostics.mockResolvedValue({ notes: [] });
    mocks.getInventory.mockResolvedValue([
      {
        providerType: "groq", name: "Groq", description: "Cloud",
        isAvailable: true, inferenceEnabled: true, selectedModelId: "whisper-large-v3",
        modelOptions: [{ id: "whisper-large-v3", label: "Whisper Large v3" }],
        downloadStatus: "Downloaded", platformReadiness: null,
      },
    ]);
    mocks.invoke.mockImplementation(async (command: string) =>
      command === "list_asr_benchmarks" ? [] : null,
    );
    render(<AsrProviderManager />);

    expect(
      await screen.findByText(/dictionary terms and snippet triggers are sent with the audio/),
    ).toBeInTheDocument();
  });
});

describe("AsrProviderManager download errors", () => {
  it("shows a failed download only on the model that failed", async () => {
    let selectedModelId = "base.en";
    const whisper = () => ({
      providerType: "whisper", name: "Whisper", description: "Local",
      isAvailable: false, inferenceEnabled: true, selectedModelId,
      modelOptions: [
        { id: "base.en", label: "Whisper Base (English)" },
        { id: "small", label: "Whisper Small" },
      ],
      downloadStatus: "not_downloaded", platformReadiness: null,
      runtimeStatus: "missing_model", runtimeMessage: null,
      runtimeDetails: { setupAction: null }, engineDiagnostics: null,
      modelInfo: { name: selectedModelId, sizeMb: 142, languages: ["en"] },
    });
    mocks.getSettings.mockResolvedValue(appleSettings);
    mocks.getPermissionDiagnostics.mockResolvedValue({ notes: [] });
    mocks.getInventory.mockImplementation(async () => [whisper()]);
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === "download_asr_models") throw new Error("The disk is full");
      if (command === "get_asr_providers") return [whisper()];
      return command === "list_asr_benchmarks" ? [] : null;
    });
    render(<AsrProviderManager />);
    fireEvent.click(await screen.findByText("Repair speech models"));
    fireEvent.click(await screen.findByRole("button", { name: /^download/i }));
    expect(await screen.findByText(/disk is full/i)).toBeInTheDocument();

    const show = async (modelId: string) => {
      selectedModelId = modelId;
      fireEvent.click(screen.getByRole("button", { name: "Repair" }));
      await screen.findByText(modelId);
    };
    await show("small");
    expect(screen.queryByText(/disk is full/i)).not.toBeInTheDocument();
    await show("base.en");
    expect(screen.getByText(/disk is full/i)).toBeInTheDocument();
  });
});
