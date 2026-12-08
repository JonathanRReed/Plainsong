type MainWindowRequest = "main-view-requested" | "meeting-call-capture-requested" | "meeting-start-requested";

/** Retain the latest destination and any meeting consent request while a renderer mounts. */
export function createMainWindowRequests(send: (event: MainWindowRequest, payload: unknown) => void) {
  let ready = false;
  let pending: { event: MainWindowRequest; payload: unknown } | undefined;
  let pendingMeetingStart: { payload: unknown } | undefined;
  return {
    request(event: MainWindowRequest, payload: unknown) {
      if (ready) send(event, payload);
      else if (event === "meeting-start-requested") pendingMeetingStart = { payload };
      else pending = { event, payload };
    },
    ready() {
      ready = true;
      const request = pending;
      const meetingStart = pendingMeetingStart;
      pending = undefined;
      pendingMeetingStart = undefined;
      if (request) send(request.event, request.payload);
      if (meetingStart && request?.event !== "meeting-call-capture-requested") {
        send("meeting-start-requested", meetingStart.payload);
      }
    },
    reset() { ready = false; },
  };
}
