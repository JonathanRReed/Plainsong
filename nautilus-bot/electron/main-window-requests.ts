type MainWindowRequest = "main-view-requested" | "meeting-call-capture-requested" | "meeting-start-requested";

/**
 * Retain the latest destination and any meeting consent request while a
 * renderer mounts. A call's consent request carries who is on the call, so
 * nothing that arrives after it may replace it.
 */
export function createMainWindowRequests(send: (event: MainWindowRequest, payload: unknown) => void) {
  let ready = false;
  let pendingView: { payload: unknown } | undefined;
  let pendingCall: { payload: unknown } | undefined;
  let pendingMeetingStart: { payload: unknown } | undefined;
  return {
    request(event: MainWindowRequest, payload: unknown) {
      if (ready) send(event, payload);
      else if (event === "meeting-start-requested") pendingMeetingStart = { payload };
      else if (event === "meeting-call-capture-requested") pendingCall = { payload };
      else pendingView = { payload };
    },
    ready() {
      ready = true;
      const view = pendingView;
      const call = pendingCall;
      const meetingStart = pendingMeetingStart;
      pendingView = undefined;
      pendingCall = undefined;
      pendingMeetingStart = undefined;
      if (call) {
        send("meeting-call-capture-requested", call.payload);
        return;
      }
      if (view) send("main-view-requested", view.payload);
      if (meetingStart) send("meeting-start-requested", meetingStart.payload);
    },
    reset() { ready = false; },
  };
}
