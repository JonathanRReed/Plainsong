import type { DictationPhase } from "@/features/dictation/runtime";

export type DictationPopupDisplayMode = "full" | "compact" | "minimal";

type DictationPillSize = "small" | "default" | "large" | "xlarge";
export type DictationPillDock = "bottom" | "left" | "right";

/** Settings > Dictation > Pill size. Absent or unrecognized reads as "default". */
const DICTATION_PILL_SCALE: Record<DictationPillSize, number> = {
  small: 0.85,
  default: 1,
  large: 1.15,
  xlarge: 1.3,
};

export function resolveDictationPillScale(value: unknown): number {
  return typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(DICTATION_PILL_SCALE, value)
    ? DICTATION_PILL_SCALE[value as DictationPillSize]
    : 1;
}

/** Settings > Dictation > Pill position. Absent or unrecognized reads as "bottom". */
export function resolveDictationPillDock(value: unknown): DictationPillDock {
  return value === "left" || value === "right" ? value : "bottom";
}

/**
 * The pill at 1x, in CSS pixels. Docked against a side of the screen it turns
 * upright (glyph, trace and label stacked in a column), and the window's
 * margins turn with it: 16px along the pill's length, 12px across it, so the
 * soft shadow is never clipped. The sizes fit the small preset's content,
 * which needs the most CSS pixels to render at the text and button floors.
 */
export const DICTATION_PILL_SIZE = {
  horizontal: { width: 300, height: 40 },
  vertical: { width: 96, height: 236 },
  // Wider while a finished pill shows Paste here and Copy.
  horizontalActions: { width: 400, height: 40 },
  verticalActions: { width: 116, height: 260 },
} as const;
const DICTATION_PILL_WINDOW_SIZE = {
  horizontal: { width: 332, height: 64 },
  vertical: { width: 120, height: 268 },
  horizontalActions: { width: 432, height: 64 },
  verticalActions: { width: 140, height: 292 },
} as const;

export function dictationPillShape(
  dock: DictationPillDock,
  actions: boolean,
): keyof typeof DICTATION_PILL_SIZE {
  const upright = dock !== "bottom";
  return actions
    ? upright ? "verticalActions" : "horizontalActions"
    : upright ? "vertical" : "horizontal";
}

/** The window the pill asks for at `scale`, upright when docked to a side. */
function getPillWindowSize(
  dock: DictationPillDock,
  scale: number,
  actions = false,
): { width: number; height: number } {
  const base = DICTATION_PILL_WINDOW_SIZE[dictationPillShape(dock, actions)];
  return {
    width: Math.round(base.width * scale),
    height: Math.round(base.height * scale),
  };
}

// The height estimate below is what the overlay window is actually resized to,
// so it must agree with what the DOM renders. Every preview/message paragraph
// is line-clamped; without the same cap here a long partial (they arrive every
// 700ms while the user speaks) grows the window hundreds of pixels past the
// text it can ever show. Keep these in lockstep with the `line-clamp-*` classes
// in dictation-popup.tsx.
const POPUP_PREVIEW_LINE_CLAMP = 4;
const POPUP_MESSAGE_LINE_CLAMP = 6;

export function estimatePopupTextLines(
  value: string | null,
  charsPerLine: number,
  maxLines: number,
) {
  if (!value) {
    return 0;
  }

  const lines = value
    .split("\n")
    .reduce(
      (total, line) =>
        total + Math.max(1, Math.ceil(line.length / charsPerLine)),
      0,
    );

  return Math.min(lines, maxLines);
}

// ── Rendered chrome, in CSS pixels ───────────────────────────────────────────
// The card is bottom-anchored inside a window sized to exactly the estimate
// below, so the two failure modes are not symmetric: an estimate that is SHORT
// clips the bottom of the card (the "Live text" box goes first, which is the
// one thing the user is reading while speaking), while an estimate that is long
// only leaves transparent padding above the card. Bias long, never short.
//
// Every number is measured from the resolved styles — Tailwind `text-sm` =
// 14/20, `text-xs` = 12/16, `leading-6` = 24, `leading-relaxed` = 1.625,
// `space-y-3` = 12, `h-7` = 28, `h-8` = 32, `py-3.5` = 14, `py-3` = 12,
// `py-2.5` = 10, `py-2` = 8, `p-3` = 12 — plus index.css's `p { line-height:
// 1.6 }`, which is what the arbitrary `text-[11px]` labels fall back to (17.6px,
// rounded up here).
const WINDOW_PADDING = 24; // outer p-3, top + bottom
const CARD_CHROME = 30; // 1px border x2 + py-3.5 x2
const CARD_HEADER = 40; // h-7 controls + mb-3
const CARD_FRAME = WINDOW_PADDING + CARD_CHROME + CARD_HEADER;

const STACK_GAP = 12; // space-y-3 between capture rows
const CAPTURE_BAR = 52; // h-8 mic/stop buttons + py-2.5 x2
const CAPTURE_STATUS_LINE = 20; // text-sm runtime status paragraph
const CAPTURE_HINT_LINE = 16; // text-xs "… to stop · Esc to cancel"
const CAPTURE_PREVIEW_CHROME = 52; // border x2 + py-3 x2 + 11px label + mt-2
const CAPTURE_PREVIEW_LINE = 24; // text-sm leading-6, line-clamp-4

// The runtime status paragraph is assembled from settings this module never
// sees (the hands-free variant is several times longer than the plain "Sending
// to Mail" line), so it gets a wrap budget instead of a measurement — three
// lines at the narrower compact width.
const CAPTURE_STATUS_LINES = { full: 2, compact: 3 } as const;

const PROCESSING_HEAD = 16; // my-1.5 finish bar (the header carries the phase)
const PROCESSING_DETAIL_LINE = 20; // text-sm detail paragraph, line-clamp-6
const PROCESSING_ACTIVATION = 36; // mt-1 + the line-clamp-2 activation detail
const PROCESSING_PREVIEW_CHROME = 48; // mt-2 + border x2 + py-2 x2 + label + mt-1
const PROCESSING_PREVIEW_LINE = 20; // text-xs leading-relaxed, line-clamp-4

const ERROR_CHROME = 98; // text-sm title + the two-line advice + button row
const ERROR_MESSAGE_LINE = 23; // text-sm leading-relaxed, line-clamp-6

const CHARS_PER_LINE = { full: 48, compact: 32 } as const;

type CardMode = "full" | "compact";

/**
 * Height of the primed/recording card: the capture bar, the runtime status
 * line, the stop/cancel hint, and (full mode only) the live-text box.
 */
function captureCardHeight(mode: CardMode, previewLines: number): number {
  const previewBox =
    mode === "full" && previewLines > 0
      ? STACK_GAP +
        CAPTURE_PREVIEW_CHROME +
        previewLines * CAPTURE_PREVIEW_LINE
      : 0;

  return (
    CARD_FRAME +
    CAPTURE_BAR +
    STACK_GAP +
    CAPTURE_STATUS_LINES[mode] * CAPTURE_STATUS_LINE +
    STACK_GAP +
    CAPTURE_HINT_LINE +
    previewBox
  );
}

/**
 * Height of the stopping/transcribing/delivering card. All three share one
 * shape; the tallest (transcribing, which adds the settled waveform) sets the
 * constants, so the shorter two carry a little slack rather than needing their
 * own branch.
 */
function processingCardHeight(
  mode: CardMode,
  messageLines: number,
  previewLines: number,
): number {
  const previewBox =
    mode === "full" && previewLines > 0
      ? PROCESSING_PREVIEW_CHROME + previewLines * PROCESSING_PREVIEW_LINE
      : 0;

  return (
    CARD_FRAME +
    PROCESSING_HEAD +
    Math.max(1, messageLines) * PROCESSING_DETAIL_LINE +
    PROCESSING_ACTIVATION +
    previewBox
  );
}

export function getPopupSize(
  displayMode: DictationPopupDisplayMode,
  phase: DictationPhase,
  message: string | null,
  preview: string | null,
  pill: { dock: DictationPillDock; scale: number; actions?: boolean } = { dock: "bottom", scale: 1 },
) {
  if (displayMode === "minimal") {
    // The pill is a fixed size per preset and dock (see the minimal branch of
    // DictationPopup), so the window is the same size in every state until a
    // finished pill shows recovery actions and widens. The compact and full
    // cards below ignore both settings: they stay horizontal at 1x.
    return getPillWindowSize(pill.dock, pill.scale, pill.actions === true);
  }

  const mode: CardMode = displayMode === "compact" ? "compact" : "full";
  const charsPerLine = CHARS_PER_LINE[mode];
  const messageLines = estimatePopupTextLines(
    message,
    charsPerLine,
    POPUP_MESSAGE_LINE_CLAMP,
  );
  const previewLines = estimatePopupTextLines(
    preview,
    charsPerLine,
    POPUP_PREVIEW_LINE_CLAMP,
  );

  if (displayMode === "compact") {
    // Only the capture and processing branches are derived from the rendered
    // card here. Compact `done`/`error` hide everything but their title, so
    // their long-standing allowances already over-cover the card and are left
    // alone rather than shrunk as a side effect of this fix.
    return {
      width: 336,
      height:
        phase === "idle"
          ? 204
          : phase === "error"
            ? Math.max(188, 144 + messageLines * 18)
            : phase === "done"
              ? Math.max(188, 146 + Math.max(messageLines, previewLines) * 16)
              : phase === "primed" || phase === "recording"
                ? captureCardHeight("compact", previewLines)
                : processingCardHeight("compact", messageLines, previewLines),
    };
  }

  if (phase === "idle") {
    // Nothing is rendered at idle (the card returns an empty transparent div)
    // and the window is hidden, so this is only a resting size.
    return { width: 432, height: 308 };
  }

  if (phase === "error") {
    return {
      width: 432,
      height: CARD_FRAME + ERROR_CHROME + messageLines * ERROR_MESSAGE_LINE,
    };
  }

  if (phase === "primed" || phase === "recording") {
    return { width: 432, height: captureCardHeight("full", previewLines) };
  }

  if (phase === "done") {
    // The full result is scrollable instead of line-clamped. Recovery states
    // can also carry a six-line explanation and several metadata rows, so use
    // the host's 480px cap. The card itself scrolls within that viewport when
    // all of those elements appear together.
    return { width: 432, height: 480 };
  }

  return {
    width: 432,
    height: processingCardHeight("full", messageLines, previewLines),
  };
}
