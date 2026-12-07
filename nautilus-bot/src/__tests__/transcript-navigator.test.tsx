import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TranscriptNavigator } from "@/components/meetings/transcript-navigator";
import type { TranscriptSegment } from "@/types";
const segments = [
  { id: "first", text: "Discuss release dates", startTime: 2, endTime: 15, speakerId: "a", confidence: 1 },
  { id: "second", text: "Review support plan", startTime: 320, endTime: 340, speakerId: "b", confidence: 1 },
] as TranscriptSegment[];
describe("TranscriptNavigator", () => {
  it("keeps a valid speaker selection and recovers when its source speaker disappears", () => {
    const onNavigate = vi.fn();
    const { rerender } = render(<TranscriptNavigator segments={segments} speakerNames={{}} onNavigate={onNavigate} />);
    fireEvent.click(screen.getByText("Browse transcript"));
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "b" } });
    rerender(<TranscriptNavigator segments={[...segments]} speakerNames={{}} onNavigate={onNavigate} />);
    expect(screen.getByRole("combobox")).toHaveValue("b");
    expect(screen.queryByText("Discuss release dates")).not.toBeInTheDocument();
    rerender(<TranscriptNavigator segments={[segments[0]]} speakerNames={{}} onNavigate={onNavigate} />);
    expect(screen.getByRole("combobox")).toHaveValue("");
    fireEvent.click(screen.getByRole("button", { name: /Discuss release dates/ }));
    expect(onNavigate).toHaveBeenCalledWith(2, "first");
    rerender(<TranscriptNavigator segments={segments} speakerNames={{}} onNavigate={onNavigate} />);
    expect(screen.getByRole("combobox")).toHaveValue("");
  });
});
