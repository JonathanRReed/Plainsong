import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { describe, expect, it, vi } from "vitest";
import { createMainWindowRequests } from "../../electron/main-window-requests";

describe("requests while the main window mounts", () => {
  it("delivers the latest destination once the renderer is interactive", () => {
    const send = vi.fn();
    const requests = createMainWindowRequests(send);
    requests.request("main-view-requested", { view: "settings" });
    const call = { appName: "Fixture call" };
    requests.request("meeting-call-capture-requested", call);
    expect(send).not.toHaveBeenCalled();
    requests.ready();
    requests.ready();
    expect(send).toHaveBeenCalledExactlyOnceWith("meeting-call-capture-requested", call);
    requests.request("main-view-requested", { view: "dictation" });
    expect(send).toHaveBeenLastCalledWith("main-view-requested", { view: "dictation" });
  });

  it("waits for the recovered renderer after a reload or crash", () => {
    const send = vi.fn();
    const requests = createMainWindowRequests(send);
    requests.ready();
    requests.reset();
    requests.request("main-view-requested", { view: "settings" });
    expect(send).not.toHaveBeenCalled();
    requests.ready();
    expect(send).toHaveBeenCalledExactlyOnceWith("main-view-requested", { view: "settings" });
  });

  it("keeps just the prefilled consent request when a call request arrives last", () => {
    const send = vi.fn();
    const requests = createMainWindowRequests(send);
    requests.request("main-view-requested", { view: "recordings" });
    requests.request("meeting-start-requested", {});
    const call = { appName: "Fixture call" };
    requests.request("meeting-call-capture-requested", call);
    requests.ready();
    expect(send).toHaveBeenCalledExactlyOnceWith("meeting-call-capture-requested", call);
  });

  it("never lets a later request replace a call's consent request", () => {
    const send = vi.fn();
    const requests = createMainWindowRequests(send);
    const call = { appName: "Fixture call" };
    requests.request("meeting-call-capture-requested", call);
    requests.request("meeting-start-requested", {});
    requests.request("main-view-requested", { view: "settings" });
    requests.ready();
    expect(send).toHaveBeenCalledExactlyOnceWith("meeting-call-capture-requested", call);
  });

  it.each(["cold launch", "reload"])("delivers one meeting consent request after %s", (startup) => {
    const send = vi.fn();
    const win = {};
    const requests = createMainWindowRequests((event, payload) => send(win, `sidecar:event:${event}`, payload));
    if (startup === "reload") {
      requests.ready();
      requests.reset();
    }
    const main = readFileSync(process.env.PLAINSONG_TEST_MAIN_SOURCE ?? "electron/main.ts", "utf8");
    const functions = ["broadcastRendererEvent", "requestMeetingRecording"].map((name) => {
      const start = main.indexOf(`function ${name}(`);
      return main.slice(start, main.indexOf("\n}", start) + 2);
    });
    const requestMeeting = new Function(
      "BrowserWindow", "mainWindowRequests", "sendRendererEvent", "showAndFocusMainWindow",
      `${stripTypeScriptTypes(functions.join("\n"))}\nreturn requestMeetingRecording;`,
    )({ getAllWindows: () => [win] }, new WeakMap([[win, requests]]), send, () => {});

    requestMeeting();
    requestMeeting();
    expect(send).not.toHaveBeenCalled();
    requests.ready();
    requests.ready();
    // The renderer opens Meetings itself when it receives the consent request.
    expect(send.mock.calls).toEqual([[win, "sidecar:event:meeting-start-requested", {}]]);
  });
});
