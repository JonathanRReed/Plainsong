import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useDetectedCall } from "@/hooks/use-detected-call";
import type { MeetingCallStatus } from "@/lib/backend/recordings";

const mocks = vi.hoisted(() => ({
  getMeetingCallStatus: vi.fn(),
  dismissDetectedCall: vi.fn(),
  listeners: new Map<string, (event: { payload: unknown }) => void>(),
}));

vi.mock("@/lib/electron", () => ({
  listen: async (event: string, handler: (event: { payload: unknown }) => void) => {
    mocks.listeners.set(event, handler);
    return () => { mocks.listeners.delete(event); };
  },
}));

vi.mock("@/lib/backend/recordings", () => ({
  getMeetingCallStatus: mocks.getMeetingCallStatus,
  dismissDetectedCall: mocks.dismissDetectedCall,
}));

const firstCall = { callId: 1, appLabel: "Zoom" } as NonNullable<MeetingCallStatus["activeCall"]>;
const secondCall = { ...firstCall, callId: 2 };
const status = (activeCall: MeetingCallStatus["activeCall"]): MeetingCallStatus => ({
  supported: true, enabled: true, accessibilityGranted: true, activeCall,
});

beforeEach(() => {
  mocks.getMeetingCallStatus.mockReset();
  mocks.dismissDetectedCall.mockReset();
  mocks.listeners.clear();
});

it("does not restore a call that ended while a status read was pending", async () => {
  let resolveStatus!: (value: MeetingCallStatus) => void;
  mocks.getMeetingCallStatus.mockReturnValue(new Promise((resolve) => { resolveStatus = resolve; }));
  const { result } = renderHook(() => useDetectedCall());

  act(() => { mocks.listeners.get("meeting-call-detected")?.({ payload: firstCall }); });
  expect(result.current.call).toEqual(firstCall);
  act(() => { mocks.listeners.get("meeting-call-ended")?.({ payload: firstCall }); });
  await act(async () => { resolveStatus(status(firstCall)); });

  expect(result.current.call).toBeNull();
});

it("keeps a newer call when an older dismissal response arrives", async () => {
  mocks.getMeetingCallStatus.mockResolvedValue(status(firstCall));
  let resolveDismiss!: (value: MeetingCallStatus) => void;
  mocks.dismissDetectedCall.mockReturnValue(new Promise((resolve) => { resolveDismiss = resolve; }));
  const { result } = renderHook(() => useDetectedCall());
  await act(async () => {});

  act(() => { void result.current.dismiss(firstCall.callId); });
  act(() => { mocks.listeners.get("meeting-call-detected")?.({ payload: secondCall }); });
  await act(async () => { resolveDismiss(status({ ...firstCall, dismissed: true })); });

  expect(result.current.call).toEqual(secondCall);
});
