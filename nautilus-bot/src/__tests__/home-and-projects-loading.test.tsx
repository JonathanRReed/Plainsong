import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DashboardView } from "@/components/views/dashboard-view";
import { ProjectsView } from "@/components/views/projects-view";
import { DataCacheProvider } from "@/hooks/data-cache-context";

const mocks = vi.hoisted(() => ({
  getRecordings: vi.fn(),
  getProjects: vi.fn(),
  getRelationshipMemory: vi.fn(),
  listeners: new Map<string, () => void>(),
}));

vi.mock("@/lib/electron", () => ({
  invoke: vi.fn(),
  listen: vi.fn(async (event: string, handler: () => void) => {
    mocks.listeners.set(event, handler);
    return () => mocks.listeners.delete(event);
  }),
}));
vi.mock("@/lib/backend/recordings", () => ({ getRecordings: mocks.getRecordings }));
vi.mock("@/lib/backend/projects", () => ({
  getProjects: mocks.getProjects,
  createProject: vi.fn(),
}));
vi.mock("@/lib/backend/ai", () => ({
  analyzeRecordings: vi.fn(),
  askMemory: vi.fn(),
  getRelationshipMemory: mocks.getRelationshipMemory,
  searchTranscripts: vi.fn(),
}));
vi.mock("@/lib/backend/settings", () => ({
  getSettings: vi.fn(() => new Promise(() => {})),
}));
vi.mock("@/lib/backend/dictation", () => ({
  getDictationInsights: vi.fn(() => new Promise(() => {})),
}));
vi.mock("@/components/memory/search-model-hint", () => ({ SearchModelHint: () => null }));
vi.mock("@/components/prompts/use-saved-prompt-chat", () => ({
  useSavedPromptChat: () => ({
    inputProps: {},
    onInputKeyDown: () => {},
    picker: null,
    pickerOpen: false,
    saveTextAsPrompt: () => {},
  }),
}));
vi.mock("@/features/readiness/product-readiness-context", () => ({
  useProductReadinessStatus: () => ({
    loading: false,
    meetingNotesRoute: { state: "ready", reason: null },
    productReadiness: {
      dictation: { state: "ready", cause: null },
      meetingsCapture: { state: "ready", cause: null },
      fullCapture: { state: "ready", cause: null },
    },
  }),
}));

const meeting = {
  id: "rec-1",
  title: "Pricing review",
  projectId: "project-1",
  duration: 1800,
  createdAt: "2026-03-10T15:00:00.000Z",
  updatedAt: "2026-03-10T15:00:00.000Z",
  sourceType: "meeting",
  audioPath: "/tmp/rec-1.wav",
  status: "completed",
};
const project = {
  id: "project-1",
  name: "Client calls",
  createdAt: "2026-03-01T10:00:00.000Z",
  updatedAt: "2026-03-01T10:00:00.000Z",
  encrypted: false,
};
const never = () => new Promise<never>(() => {});

function renderCached(view: ReactNode) {
  return render(<DataCacheProvider>{view}</DataCacheProvider>);
}

async function refresh() {
  await act(async () => mocks.listeners.get("dictation-history-changed")?.());
}

beforeEach(() => {
  mocks.listeners.clear();
  mocks.getRecordings.mockReset().mockResolvedValue([meeting]);
  mocks.getProjects.mockReset().mockResolvedValue([project]);
  mocks.getRelationshipMemory.mockReset().mockResolvedValue({ people: [], companies: [] });
});
afterEach(() => vi.restoreAllMocks());

describe("Home when recordings cannot be loaded", () => {
  it("says so with a Retry instead of the first-run copy", async () => {
    mocks.getRecordings.mockRejectedValue(new Error("database is locked"));
    renderCached(<DashboardView />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load recordings");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.queryByText("Your first dictation")).not.toBeInTheDocument();
    expect(screen.queryByText("Nothing recorded yet")).not.toBeInTheDocument();

    const calls = mocks.getRecordings.mock.calls.length;
    mocks.getRecordings.mockResolvedValue([meeting]);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("30 min")).toBeInTheDocument();
    expect(mocks.getRecordings.mock.calls.length).toBe(calls + 1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("Refreshing keeps what is already on screen", () => {
  it("keeps Home's counts while recordings refetch", async () => {
    renderCached(<DashboardView />);
    expect(await screen.findByText("30 min")).toBeInTheDocument();

    mocks.getRecordings.mockImplementation(never);
    await refresh();

    expect(screen.getByText("30 min")).toBeInTheDocument();
    expect(screen.queryByText("–")).not.toBeInTheDocument();
  });

  it("keeps a new user's first-dictation card while recordings refetch", async () => {
    mocks.getRecordings.mockResolvedValue([]);
    renderCached(<DashboardView />);
    await waitFor(() => expect(screen.getByText("Your first dictation")).toBeInTheDocument());

    mocks.getRecordings.mockImplementation(never);
    await refresh();

    expect(screen.getByText("Your first dictation")).toBeInTheDocument();
    expect(screen.queryByText("Stored on this Mac")).not.toBeInTheDocument();
  });

  it("keeps the Projects grid while projects refetch on a return visit", async () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000);
    const view = renderCached(<ProjectsView />);
    expect(await screen.findByText("Client calls")).toBeInTheDocument();

    view.rerender(<DataCacheProvider>{null}</DataCacheProvider>);
    now.mockReturnValue(120_000);
    mocks.getProjects.mockImplementation(never);
    view.rerender(<DataCacheProvider><ProjectsView /></DataCacheProvider>);

    await waitFor(() => expect(mocks.getProjects).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Client calls")).toBeInTheDocument();
    expect(screen.queryByText("Loading projects…")).not.toBeInTheDocument();
  });
});

describe("A failed refresh after a successful load", () => {
  const lock = () => Promise.reject(new Error("database is locked"));

  it("keeps Home's counts and rows, and says so until a refresh succeeds", async () => {
    renderCached(<DashboardView />);
    expect(await screen.findByText("30 min")).toBeInTheDocument();
    expect(screen.queryByText("Couldn't refresh")).not.toBeInTheDocument();

    mocks.getRecordings.mockImplementation(lock);
    await refresh();

    expect(await screen.findByText("Couldn't refresh")).toBeInTheDocument();
    expect(screen.getByText("30 min")).toBeInTheDocument();
    expect(screen.getByText("Pricing review")).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load recordings")).not.toBeInTheDocument();

    let finish!: (value: unknown) => void;
    mocks.getRecordings.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(screen.getByText("Couldn't refresh")).toBeInTheDocument();

    await act(async () => finish([meeting]));
    expect(screen.queryByText("Couldn't refresh")).not.toBeInTheDocument();
    expect(screen.getByText("Pricing review")).toBeInTheDocument();
  });

  async function failProjectsRefreshOnReturn(view: ReactNode) {
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000);
    const rendered = renderCached(view);
    await waitFor(() => expect(mocks.getProjects).toHaveBeenCalledTimes(1));
    await act(async () => {});
    rendered.rerender(<DataCacheProvider>{null}</DataCacheProvider>);
    now.mockReturnValue(120_000);
    mocks.getProjects.mockImplementation(lock);
    rendered.rerender(<DataCacheProvider>{view}</DataCacheProvider>);
    await waitFor(() => expect(mocks.getProjects).toHaveBeenCalledTimes(2));
  }

  async function retryClearsNotice() {
    mocks.getProjects.mockResolvedValue([project]);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.queryByText("Couldn't refresh")).not.toBeInTheDocument());
    expect(screen.getByText("Client calls")).toBeInTheDocument();
  }

  it("keeps Home's project cards and offers a Retry", async () => {
    await failProjectsRefreshOnReturn(<DashboardView />);
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Projects" }), { button: 0 });

    expect(await screen.findByText("Couldn't refresh")).toBeInTheDocument();
    expect(screen.getByText("Client calls")).toBeInTheDocument();
    await retryClearsNotice();
  });

  it("keeps the Projects grid and offers a Retry", async () => {
    await failProjectsRefreshOnReturn(<ProjectsView />);

    expect(await screen.findByText("Couldn't refresh")).toBeInTheDocument();
    expect(screen.getByText("Client calls")).toBeInTheDocument();
    expect(screen.queryByText("Projects could not be loaded.")).not.toBeInTheDocument();
    await retryClearsNotice();
  });

  it("says the Projects counts could not be refreshed", async () => {
    renderCached(<ProjectsView />);
    expect(await screen.findByText("1 recordings")).toBeInTheDocument();

    mocks.getRecordings.mockImplementation(lock);
    await refresh();

    expect(await screen.findByText("Couldn't refresh")).toBeInTheDocument();
    expect(screen.getByText("1 recordings")).toBeInTheDocument();
    mocks.getRecordings.mockResolvedValue([meeting]);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.queryByText("Couldn't refresh")).not.toBeInTheDocument());
  });
});

describe("Projects before the first load finishes", () => {
  it("does not claim a project has no recordings", async () => {
    mocks.getRecordings.mockImplementation(never);
    renderCached(<ProjectsView />);

    expect(await screen.findByText("Client calls")).toBeInTheDocument();
    expect(screen.queryByText("0 recordings")).not.toBeInTheDocument();
  });

  it("does not claim a count after recordings fail to load", async () => {
    mocks.getRecordings.mockRejectedValue(new Error("database is locked"));
    renderCached(<ProjectsView />);

    expect(await screen.findByText("Recording count unavailable")).toBeInTheDocument();
    expect(screen.queryByText("0 recordings")).not.toBeInTheDocument();
  });
});

describe("Home's Projects tab", () => {
  async function openProjectsTab() {
    renderCached(<DashboardView />);
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Projects" }), { button: 0 });
  }

  it("says it is loading, not that there are no projects", async () => {
    mocks.getProjects.mockImplementation(never);
    await openProjectsTab();

    expect(await screen.findByText("Loading projects…")).toBeInTheDocument();
    expect(screen.queryByText("No projects yet")).not.toBeInTheDocument();
  });

  it("offers a Retry after a failed load", async () => {
    mocks.getProjects.mockRejectedValue(new Error("database is locked"));
    await openProjectsTab();

    expect(await screen.findByText("Couldn't load projects")).toBeInTheDocument();
    expect(screen.queryByText("No projects yet")).not.toBeInTheDocument();

    mocks.getProjects.mockResolvedValue([project]);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Client calls")).toBeInTheDocument();
  });
});

describe("Home people memory", () => {
  it("offers a Retry in plain words after a failure", async () => {
    mocks.getRelationshipMemory
      .mockRejectedValueOnce(new Error("Error invoking remote method: SQLite failure"))
      .mockResolvedValue({
        people: [{
          id: "person-1",
          name: "Sam Lee",
          recordingCount: 2,
          lastSeenAt: "2026-03-10T15:00:00.000Z",
          relatedCompanies: [],
          recentMeetings: [],
        }],
        companies: [],
      });
    renderCached(<DashboardView />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't load people and companies.",
    );
    expect(screen.queryByText(/SQLite/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Sam Lee")).toBeInTheDocument();
    expect(mocks.getRelationshipMemory).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
