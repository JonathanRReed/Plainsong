import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MeetingAsides } from "./meeting-asides";
import { deleteRecordingAside } from "@/lib/backend/meeting-asides";

vi.mock("@/lib/backend/meeting-asides", () => ({
  deleteRecordingAside: vi.fn(),
}));
const asides = [{ asideId: "aside", startTime: 12, endTime: 18, rows: [{ id: "row", startTime: 12, endTime: 18, text: "Private canary", confidence: 1 }] }];

describe("MeetingAsides", () => {
  beforeEach(() => vi.resetAllMocks());
  it("removes text only after deletion succeeds", async () => {
    const onDelete = vi.fn();
    vi.mocked(deleteRecordingAside).mockRejectedValueOnce(new Error("disk"));
    render(<MeetingAsides recordingId="meeting" asides={asides} onSeek={vi.fn()} onDelete={onDelete} />);
    fireEvent.click(screen.getByRole("button", { name: "Show asides (1)" }));
    fireEvent.click(screen.getByRole("button", { name: /Delete aside at/ }));
    fireEvent.click(screen.getByRole("button", { name: "Delete aside" }));
    await screen.findByText("Could not delete this aside. Try again.");
    expect(onDelete).not.toHaveBeenCalled();
    vi.mocked(deleteRecordingAside).mockResolvedValueOnce();
    fireEvent.click(screen.getByRole("button", { name: /Delete aside at/ }));
    fireEvent.click(screen.getByRole("button", { name: "Delete aside" }));
    await waitFor(() => expect(onDelete).toHaveBeenCalledWith("aside"));
    expect(deleteRecordingAside).toHaveBeenLastCalledWith("meeting", "aside");
  });
  it("asks before deleting and keeps the aside on cancel", () => {
    render(<MeetingAsides recordingId="meeting" asides={asides} onSeek={vi.fn()} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Show asides (1)" }));
    fireEvent.click(screen.getByRole("button", { name: /Delete aside at/ }));
    const ask = screen.getByRole("dialog", { name: "Delete the aside at 0:12?" });
    expect(ask).toHaveTextContent("Transcribing the meeting again will not bring it back.");
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(deleteRecordingAside).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
