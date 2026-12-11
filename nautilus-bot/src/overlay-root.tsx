import { lazy, Suspense } from "react";
import { ThemeProvider } from "@/components/theme-provider";

const DictationPopup = lazy(async () => ({
  default: (await import("@/components/popups/dictation-popup")).DictationPopup,
}));

const RecordingPopup = lazy(async () => ({
  default: (await import("@/components/popups/recording-popup")).RecordingPopup,
}));

export type OverlayMode = "dictation" | "recording";

export function OverlayRoot({ overlayMode }: { overlayMode: OverlayMode }) {
  return (
    <ThemeProvider>
      <Suspense fallback={null}>
        {overlayMode === "dictation" ? <DictationPopup /> : <RecordingPopup />}
      </Suspense>
    </ThemeProvider>
  );
}
