import { useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { getRecordings } from "@/lib/backend/recordings";
import { formatNumber } from "@/lib/format-locale";
import type { TranscriptionSettings } from "@/types/settings";

interface Retention {
  preset: NonNullable<TranscriptionSettings["dictationRetentionPreset"]>;
  customHours: number;
}

/** How old a dictation gets before the sweep takes it (`dictation_retention_cutoff`). */
function retentionHours({ preset, customHours }: Retention): number {
  if (preset === "immediate") return 0;
  if (preset === "24h") return 24;
  if (preset === "72h") return 72;
  if (preset === "custom") return Math.max(1, customHours);
  return Number.POSITIVE_INFINITY;
}

/** The sweep's own candidates; `null` when the history cannot be read. */
async function countDictationsOlderThan(hours: number): Promise<number | null> {
  try {
    const cutoff = Date.now() - hours * 3_600_000;
    return (await getRecordings()).filter((recording) =>
      recording.sourceType === "dictation" && recording.status === "completed" &&
      Date.parse(recording.createdAt) <= cutoff).length;
  } catch {
    return null;
  }
}

function question(hours: number, count: number | null) {
  const dictations = `${formatNumber(count ?? 0)} dictation${count === 1 ? "" : "s"}`;
  const age = `${hours} hour${hours === 1 ? "" : "s"}`;
  if (hours === 0) {
    const after = "Their text and any kept audio are removed, and new dictations are no longer kept. This can't be undone.";
    if (count === null) return { title: "Delete all dictations now?", description: after, confirmLabel: "Delete dictations" };
    if (count === 0) {
      return { title: "Stop keeping dictations?", description: "None are saved right now. New dictations won't be kept.", confirmLabel: "Stop keeping" };
    }
    return { title: count === 1 ? "Delete 1 dictation now?" : `Delete all ${dictations} now?`, description: after, confirmLabel: "Delete dictations" };
  }
  if (count === 0) {
    return {
      title: `Delete dictations after ${age}?`,
      description: `None are that old yet. From now on each one is deleted, text and audio, once it is ${age} old.`,
      confirmLabel: "Turn on auto-delete",
    };
  }
  return {
    title: `Delete ${count === null ? "dictations" : dictations} older than ${age}?`,
    description: `Their text and any kept audio are removed, and newer ones follow once they are ${age} old. This can't be undone.`,
    confirmLabel: "Delete dictations",
  };
}

/**
 * Asks before a shorter dictation auto-delete period is saved. A longer one
 * deletes nothing, so it is applied straight away.
 */
export function useDictationRetentionConfirm() {
  const [pending, setPending] = useState<(ReturnType<typeof question> & { apply: () => void }) | null>(null);
  // Remounts a number field that still shows a value the reader cancelled.
  const [cancelledCount, setCancelledCount] = useState(0);
  const requestRef = useRef(0);
  const askingRef = useRef(false);

  const requestRetentionChange = (current: Retention, next: Retention, apply: () => void) => {
    const request = ++requestRef.current;
    const hours = retentionHours(next);
    askingRef.current = hours < retentionHours(current);
    if (!askingRef.current) {
      setPending(null);
      apply();
      return;
    }
    void countDictationsOlderThan(hours).then((count) => {
      // The menu that made this choice hands focus back one tick after it
      // closes; opening after that leaves focus on Cancel.
      window.setTimeout(() => {
        if (requestRef.current === request) setPending({ ...question(hours, count), apply });
      });
    });
  };

  const close = () => {
    requestRef.current += 1;
    askingRef.current = false;
    setPending(null);
  };

  return {
    requestRetentionChange,
    /** True while a shorter period is waiting for an answer. */
    isAskingAboutRetention: () => askingRef.current,
    cancelledCount,
    retentionConfirmDialog: (
      <ConfirmDialog
        open={pending !== null}
        title={pending?.title}
        description={pending?.description}
        confirmLabel={pending?.confirmLabel ?? "Delete dictations"}
        onCancel={() => { close(); setCancelledCount((count) => count + 1); }}
        onConfirm={() => { const apply = pending?.apply; close(); apply?.(); }}
      />
    ),
  };
}
