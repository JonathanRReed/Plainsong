import { describe, expect, it } from "vitest";
import {
  meetingCapturePrefillFromCalendarEvent,
  meetingCapturePrefillFromDetectedCall,
} from "@/lib/meeting-capture-prefill";

describe("meetingCapturePrefillFromCalendarEvent", () => {
  it("carries the title and the service, and binds no call", () => {
    expect(
      meetingCapturePrefillFromCalendarEvent({
        eventId: "event-1",
        title: "Design review",
        videoService: "zoom",
        attendees: [{ name: "Alice Brown", email: "alice@example.com", isOrganizer: true }],
      }),
    ).toEqual({
      title: "Design review",
      videoService: "zoom",
      detectedCallId: null,
      attendees: [{ name: "Alice Brown", email: "alice@example.com", isOrganizer: true }],
    });
  });
});

describe("meetingCapturePrefillFromDetectedCall", () => {
  it("carries the call id so the sidecar binds this meeting to that call", () => {
    expect(
      meetingCapturePrefillFromDetectedCall({
        callId: 7,
        title: "Zoom call, 14:05",
        videoService: "zoom",
      }),
    ).toEqual({
      title: "Zoom call, 14:05",
      videoService: "zoom",
      detectedCallId: 7,
      attendees: [],
    });
  });
});
