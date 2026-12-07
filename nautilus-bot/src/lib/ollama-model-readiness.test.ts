import { describe, expect, it } from "vitest";
import {
  DEFAULT_OLLAMA_MODEL_ID,
  probeOllamaModelReadiness,
} from "@/lib/ollama-model-readiness";

const catalogEntry = (overrides: Record<string, unknown> = {}) => ({
  id: DEFAULT_OLLAMA_MODEL_ID,
  displayName: "Qwen 3.5 4B",
  provider: "Alibaba via Ollama",
  diskSizeBytes: 1,
  contextTokens: 1,
  minimumMemoryBytes: null,
  recommendedMemoryBytes: null,
  license: "Apache-2.0",
  disclosure: null,
  lanes: ["dictation", "meetings"],
  expectedManifestDigest: null,
  installed: true,
  installedDigest: null,
  installedSizeBytes: 1,
  ready: true,
  ...overrides,
});

describe("Ollama model readiness", () => {
  const installed = {
    getRuntimeStatus: async () => true,
    listInstalledModels: async () => [DEFAULT_OLLAMA_MODEL_ID],
    listCatalog: async () => [catalogEntry()],
  };
  it("keeps local busy and unknown model locality unresolved", async () => {
    expect(await probeOllamaModelReadiness(null, { ...installed,
      getRuntimeHealth: async () => ({ localGateApplies: true, runtimeHealth: { state: "busy", message: "Another local text operation is running." } }),
    })).toMatchObject({ executionReady: null, executionMessage: "Another local text operation is running." });
    expect(await probeOllamaModelReadiness(null, { ...installed,
      getRuntimeHealth: async () => ({ localGateApplies: null, runtimeHealth: { state: "available", message: null } }),
    })).toMatchObject({ executionReady: null });
  });
  it("distinguishes runtime loss, missing models, and unknown probes", async () => {
    await expect(
      probeOllamaModelReadiness(null, {
        getRuntimeStatus: async () => false,
        listInstalledModels: async () => [],
        listCatalog: async () => [],
      }),
    ).resolves.toEqual({
      modelId: DEFAULT_OLLAMA_MODEL_ID,
      runtimeReady: false,
      modelReady: null,
      executionReady: null,
      executionMessage: null,
    });
  });
});
