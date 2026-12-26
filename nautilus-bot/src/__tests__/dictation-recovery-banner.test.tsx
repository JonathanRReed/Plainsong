import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DictationRecoveryBanner,
  describePendingDictationRecovery,
} from "@/components/dictation-recovery-banner";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  listen: vi.fn(),
}));

vi.mock("@/lib/electron", () => ({ invoke: mocks.invoke, listen: mocks.listen }));

const pending = { stage: "recognized" as const, savedAtMs: Date.UTC(2026, 9, 21, 15, 4), bytes: 64_000 };

describe("Recover last dictation", () => {
  beforeEach(() => {
    mocks.invoke.mockReset();
    mocks.listen.mockResolvedValue(() => {});
    Object.assign(navigator, { clipboard: { writeText: vi.fn(async () => undefined) } });
  });

  it("offers a failed live dictation immediately without restarting", async () => {
    mocks.invoke.mockResolvedValue(null);
    await act(async () => { render(<DictationRecoveryBanner />); });
    expect(screen.queryByText("Recover last dictation")).not.toBeInTheDocument();
    mocks.invoke.mockResolvedValue({ ...pending, stage: "stopped" });
    await act(async () => { mocks.listen.mock.calls[0][1]({ payload: {} }); });
    expect(await screen.findByRole("button", { name: "Recover last dictation" })).toBeInTheDocument();
    expect(screen.getByText(/could not finish a dictation/)).toHaveTextContent("not inserted anywhere");
  });

  it("offers recovery when the replacement engine is ready in the open view", async () => {
    mocks.invoke.mockResolvedValue(null);
    await act(async () => { render(<DictationRecoveryBanner />); });
    const runtime = mocks.listen.mock.calls.find(([name]) => name === "sidecar-runtime-changed")?.[1];
    await act(async () => { runtime?.({ payload: { ready: false, reason: "killed" } }); });
    expect(mocks.invoke).toHaveBeenCalledTimes(1);
    mocks.invoke.mockResolvedValue(pending);
    await act(async () => { runtime?.({ payload: { ready: true } }); });
    expect(screen.getByRole("button", { name: "Recover last dictation" })).toBeEnabled();
  });

  it("keeps words under review when the engine restarts with another recovery", async () => {
    mocks.invoke.mockResolvedValueOnce(pending).mockResolvedValueOnce({ ...pending, text: "Keep these words." });
    render(<DictationRecoveryBanner />);
    fireEvent.click(await screen.findByRole("button", { name: "Recover last dictation" }));
    await screen.findByLabelText("Recovered words");
    mocks.invoke.mockResolvedValue({ ...pending, savedAtMs: pending.savedAtMs + 1 });
    await act(async () => {
      for (const [, listener] of mocks.listen.mock.calls) listener({ payload: { ready: true } });
    });
    expect(screen.getByLabelText("Recovered words")).toHaveTextContent("Keep these words.");
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    await waitFor(() => expect(mocks.invoke).toHaveBeenCalledWith("discard_pending_dictation_recovery", {
      savedAtMs: pending.savedAtMs,
    }));
  });

  it("re-transcribes on request and offers Copy and Discard, never inserting", async () => {
    let saved = true;
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === "get_pending_dictation_recovery") return saved ? pending : null;
      if (command === "recover_pending_dictation") return { text: "Meet at 3, not 4.", stage: "recognized", savedAtMs: pending.savedAtMs };
      if (command === "discard_pending_dictation_recovery") saved = false;
      return null;
    });
    await act(async () => {
      render(<DictationRecoveryBanner />);
    });
    fireEvent.click(await screen.findByRole("button", { name: "Recover last dictation" }));
    expect(await screen.findByLabelText("Recovered words")).toHaveTextContent("Meet at 3, not 4.");
    const commands = mocks.invoke.mock.calls.map(([command]) => command);
    expect(commands).not.toContain("repaste_dictation_result");
    expect(commands.some((command) => /paste|insert/.test(String(command)))).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith("Meet at 3, not 4."));
    await waitFor(() =>
      expect(mocks.invoke).toHaveBeenCalledWith("discard_pending_dictation_recovery", { savedAtMs: pending.savedAtMs }),
    );
    expect(await screen.findByText("Recovered dictation copied")).toBeInTheDocument();
  });

  it.each(["rejects", "leaves the checkpoint"] as const)("keeps the recovered words available when cleanup %s", async (failure) => {
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === "get_pending_dictation_recovery") return pending;
      if (command === "recover_pending_dictation") return { ...pending, text: "Keep these words." };
      if (failure === "rejects" && command === "discard_pending_dictation_recovery") {
        throw new Error("Could not remove the saved audio");
      }
      return null;
    });
    render(<DictationRecoveryBanner />);
    fireEvent.click(await screen.findByRole("button", { name: "Recover last dictation" }));
    fireEvent.click(await screen.findByRole("button", { name: "Copy" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/copied.*couldn't confirm/i);
    expect(screen.getByLabelText("Recovered words")).toHaveTextContent("Keep these words.");
    expect(screen.getByRole("button", { name: "Discard" })).toBeEnabled();
    expect(screen.queryByText(/kept audio was deleted/)).not.toBeInTheDocument();
  });

  it("discards without transcribing", async () => {
    let saved = true;
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === "discard_pending_dictation_recovery") saved = false;
      return command === "get_pending_dictation_recovery" && saved ? pending : null;
    });
    await act(async () => {
      render(<DictationRecoveryBanner />);
    });
    fireEvent.click(await screen.findByRole("button", { name: "Discard" }));
    await waitFor(() => expect(screen.queryByText("Recover last dictation")).not.toBeInTheDocument());
    expect(mocks.invoke).toHaveBeenCalledWith("discard_pending_dictation_recovery", { savedAtMs: pending.savedAtMs });
    expect(mocks.invoke).not.toHaveBeenCalledWith("recover_pending_dictation");
  });

  it("offers a retry when Discard leaves the same audio pending", async () => {
    mocks.invoke.mockImplementation(async (command: string) =>
      command === "get_pending_dictation_recovery" ? pending : null,
    );
    render(<DictationRecoveryBanner />);
    fireEvent.click(await screen.findByRole("button", { name: "Discard" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't discard the dictation. Try again.");
    expect(screen.getByRole("button", { name: "Discard" })).toBeEnabled();
  });

  it("offers the next saved dictation after discarding one", async () => {
    const savedRecoveries = [{ ...pending, savedAtMs: pending.savedAtMs + 1 }, pending];
    let saved = 2;
    mocks.invoke.mockImplementation(async (command: string) => {
      if (command === "discard_pending_dictation_recovery") saved -= 1;
      return command === "get_pending_dictation_recovery" ? savedRecoveries[saved - 1] ?? null : null;
    });
    await act(async () => { render(<DictationRecoveryBanner />); });
    fireEvent.click(await screen.findByRole("button", { name: "Discard" }));
    await waitFor(() => expect(saved).toBe(1));
    expect(screen.getByRole("button", { name: "Recover last dictation" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    await waitFor(() => expect(screen.queryByText("Recover last dictation")).not.toBeInTheDocument());
  });

  it("warns that a dictation killed after a delivery attempt may already be in the app", () => {
    expect(describePendingDictationRecovery({ ...pending, stage: "delivering" })).toMatch(/may already have been inserted/);
    expect(describePendingDictationRecovery(pending)).toMatch(/not inserted anywhere/);
  });
});
