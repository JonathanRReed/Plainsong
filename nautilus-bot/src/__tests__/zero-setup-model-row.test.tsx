import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  AppleLanguageModelRow,
  BundledCleanupModelRow,
} from "@/components/models/zero-setup-model-row";
import type {
  AppleLanguageModelAvailability,
  BundledCleanupModelStatus,
} from "@/lib/backend/ai";

function statusFixture(
  overrides: Partial<BundledCleanupModelStatus> = {},
): BundledCleanupModelStatus {
  return {
    provider: "bundled_local",
    modelId: "s1-mini",
    displayName: "S1-mini",
    vendor: "Superwhisper",
    downloadBytes: 495_654_965,
    bytesOnDisk: 0,
    ready: false,
    missingFiles: ["s1-mini-q4_k_m.gguf", "tokenizer.json", "LICENSE", "NOTICE"],
    path: "/models/bundled_cleanup",
    backend: "metal",
    backendMeetsBudget: true,
    backendPresent: true,
    residentBytes:
      484_219_808 + 151_936 * 1_024 * 4 + 11_422_654 + 128 * 1_024 * 1_024,
    ...overrides,
  };
}

describe("the built-in cleanup model row", () => {
  it("names the model exactly as its license requires", () => {
    render(
      <BundledCleanupModelRow
        status={statusFixture()}
        busy={false}
        progressPercent={null}
        error={null}
        onDownload={() => {}}
        onDelete={() => {}}
      />,
    );
    // Apache-2.0 + naming clause: this exact capitalization, wherever used.
    expect(screen.getByText("S1-mini by Superwhisper")).toBeTruthy();
  });

  it("offers delete once every pinned file verifies", () => {
    const onDelete = vi.fn();
    render(
      <BundledCleanupModelRow
        status={statusFixture({
          ready: true,
          bytesOnDisk: 495_654_965,
          missingFiles: [],
        })}
        busy={false}
        progressPercent={null}
        error={null}
        onDownload={() => {}}
        onDelete={onDelete}
      />,
    );
    expect(screen.getByText(/On this Mac · 496 MB/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("says how many files failed verification rather than saying 'not ready'", () => {
    // Bytes on disk that failed this session's check: the model will not load, and the
    // row has to say so and what fixes it, without printing file names.
    render(
      <BundledCleanupModelRow
        status={statusFixture({
          bytesOnDisk: 400_000_000,
          missingFiles: ["s1-mini-q4_k_m.gguf"],
        })}
        busy={false}
        progressPercent={null}
        error={null}
        onDownload={() => {}}
        onDelete={() => {}}
      />,
    );
    const region = screen.getByRole("region", {
      name: "Built-in dictation cleanup model",
    });
    expect(region.textContent).toContain(
      "1 model file is missing or didn't pass verification, so the model won't load. Downloading again replaces it.",
    );
    expect(region.textContent).not.toContain(".gguf");
  });

  it("explains the slow fallback without promising hardware-specific timing", () => {
    render(
      <BundledCleanupModelRow
        status={statusFixture({
          ready: true,
          bytesOnDisk: 495_654_965,
          missingFiles: [],
          backend: "cpu",
          backendMeetsBudget: false,
          backendPresent: true,
        })}
        busy={false}
        progressPercent={null}
        error={null}
        onDownload={() => {}}
        onDelete={() => {}}
      />,
    );
    const region = screen.getByRole("region", {
      name: "Built-in dictation cleanup model",
    });
    expect(region.textContent).not.toMatch(/\b(?:CPU|GPU)\b/);
    expect(region.textContent).toContain("longer dictations");
    expect(region.textContent).toContain("cleanup time limit");
    expect(region.textContent).toContain("basic formatting");
    expect(region.textContent).not.toMatch(/\b(?:two|five|11 to 13) seconds?\b/i);
    // Rust is the "not yet / cannot" color; there is no amber in this app.
    const warning = Array.from(region.querySelectorAll("p")).find((node) =>
      node.textContent?.includes("longer dictations"),
    );
    expect(warning?.className).toContain("text-rust");
  });

  it("says when this Mac cannot run the cleanup model at all", () => {
    // Different sentence from the CPU one: "this build cannot run it" is not
    // "this Mac is slow", and only one of them is fixed by a faster Mac.
    render(
      <BundledCleanupModelRow
        status={statusFixture({
          ready: true,
          missingFiles: [],
          backend: "unavailable",
          backendMeetsBudget: false,
          backendPresent: false,
        })}
        busy={false}
        progressPercent={null}
        error={null}
        onDownload={() => {}}
        onDelete={() => {}}
      />,
    );
    const region = screen.getByRole("region", {
      name: "Built-in dictation cleanup model",
    });
    expect(region.textContent).toContain(
      "The built-in cleanup model isn't available on this Mac, so AI cleanup is skipped",
    );
    expect(region.textContent).not.toMatch(/\b(?:two|five|11 to 13) seconds?\b/i);
  });

  it("distinguishes the download size from conservative warm-memory needs", () => {
    render(
      <BundledCleanupModelRow
        status={statusFixture()}
        busy={false}
        progressPercent={null}
        error={null}
        onDownload={() => {}}
        onDelete={() => {}}
      />,
    );
    const region = screen.getByRole("region", {
      name: "Built-in dictation cleanup model",
    });
    expect(region.textContent).toContain("496 MB to download");
    expect(region.textContent).toContain(
      "Estimated memory while kept warm: 1.3 GB, plus working memory during cleanup.",
    );
    expect(region.textContent).toContain(
      "Plainsong checks free memory first and skips AI cleanup",
    );
    expect(region.textContent).toContain("Keep the model");
    expect(region.textContent).not.toMatch(/measured RAM|uses exactly/i);
  });
});

function availability(
  overrides: Partial<AppleLanguageModelAvailability> = {},
): AppleLanguageModelAvailability {
  return {
    provider: "apple_language_model",
    displayName: "Apple on-device model",
    available: false,
    reason: "apple_intelligence_not_enabled",
    detail:
      "Apple Intelligence is turned off. Turn it on in System Settings to use the Apple on-device model.",
    operatingSystemVersion: "27.0.0",
    ...overrides,
  };
}

describe("the Apple on-device model row", () => {
  it("reports availability and offers a re-check", () => {
    const onRecheck = vi.fn();
    render(
      <AppleLanguageModelRow
        availability={availability({
          available: true,
          reason: null,
          detail: null,
        })}
        checking={false}
        onRecheck={onRecheck}
      />,
    );
    expect(screen.getByText("Available")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Check again" }));
    expect(onRecheck).toHaveBeenCalledTimes(1);
  });

  it("calls a downloading model a wait, not a verdict", () => {
    // "Not available" reads as "this Mac cannot", which is wrong and sends the
    // user to buy a different Mac instead of waiting ten minutes.
    render(
      <AppleLanguageModelRow
        availability={availability({
          reason: "model_not_ready",
          detail:
            "Apple Intelligence is still downloading its model. Try again once it has finished.",
        })}
        checking={false}
        onRecheck={() => {}}
      />,
    );
    expect(screen.getByText("Still downloading")).toBeTruthy();
    expect(screen.queryByText("Not available")).toBeNull();
    const region = screen.getByRole("region", {
      name: "Apple on-device model",
    });
    expect(region.textContent).toContain(
      "Apple Intelligence is still downloading its model",
    );
  });

  it("still says 'Not available' when this Mac genuinely cannot run it", () => {
    render(
      <AppleLanguageModelRow
        availability={availability({ reason: "device_not_eligible" })}
        checking={false}
        onRecheck={() => {}}
      />,
    );
    expect(screen.getByText("Not available")).toBeTruthy();
  });

  it("does not claim a verdict while it is still probing", () => {
    render(
      <AppleLanguageModelRow
        availability={null}
        checking
        onRecheck={() => {}}
      />,
    );
    expect(screen.getByText("Checking…")).toBeTruthy();
    expect(screen.queryByText(/Not available/)).toBeNull();
  });
});
