import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Sidebar } from "@/components/sidebar";

vi.mock("@/components/theme-provider", () => ({
  useTheme: () => ({ theme: "dark", setTheme: vi.fn(), isDark: true }),
}));
vi.mock("@/features/readiness/product-readiness-context", () => ({
  useProductReadinessStatus: () => ({
    loading: true,
    settings: null,
    productReadiness: {
      overall: { domain: "overall", state: "ready", cause: null },
    },
  }),
}));
vi.mock("@/hooks/use-recording", () => ({
  useRecordingSession: () => ({ isRecording: false, recordingMode: "dictation" }),
  RecordingDurationText: () => "0:00",
}));
vi.mock("@/lib/backend/settings", () => ({
  getSettings: vi.fn(() => new Promise(() => {})),
}));

const sidebar = (isCollapsed: boolean) => (
  <Sidebar
    activeView="dashboard"
    isCollapsed={isCollapsed}
    onToggleCollapse={vi.fn()}
    onViewChange={vi.fn()}
  />
);

describe("Sidebar theme row", () => {
  it("opens the theme menu from the Theme label", async () => {
    render(sidebar(false));
    await userEvent.setup().click(screen.getByText("Theme"));
    expect(screen.getByRole("menuitemradio", { name: "Light" })).toBeInTheDocument();
  });

  it("is one button with one name, expanded or collapsed", () => {
    const { rerender } = render(sidebar(false));
    const row = screen.getByRole("button", { name: "Toggle theme" });
    expect(within(row).getByText("Theme")).toBeInTheDocument();
    expect(within(row).queryByRole("button")).not.toBeInTheDocument();

    rerender(sidebar(true));
    expect(screen.getAllByRole("button", { name: "Toggle theme" })).toHaveLength(1);
    expect(screen.queryByText("Theme")).not.toBeInTheDocument();
  });

  it("opens from the keyboard", () => {
    render(sidebar(false));
    fireEvent.keyDown(screen.getByRole("button", { name: "Toggle theme" }), { key: "Enter" });
    expect(screen.getByRole("menuitemradio", { name: "System" })).toBeInTheDocument();
  });
});
