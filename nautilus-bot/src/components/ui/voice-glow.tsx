import { useMemo, type ReactNode } from "react";
import { VoiceBeam, type VoiceBeamLevel } from "voice-glow";
import { useDocumentTheme } from "@/hooks/use-document-theme";
import { DecorativeBoundary } from "@/components/ui/decorative-boundary";

// House gold comes from the theme's hex glow tokens, centre first then outward.
// The band's defaults carry teal and rose fringes, so it is set in gold too.
function houseGolds() {
  const style = getComputedStyle(document.documentElement);
  const [core, first, second, third, fourth] = ["core", "1", "2", "3", "4"].map((step) =>
    style.getPropertyValue(`--voice-glow-${step}`).trim(),
  );
  return {
    colors: [first, second, third, fourth],
    bandColors: { core, above: first, mid: second, below: fourth },
  };
}

function forcedColorsActive(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(forced-colors: active)").matches
  );
}

interface GoldVoiceGlowProps {
  children: ReactNode;
  /** Whether a voice is being captured or processed right now. */
  active: boolean;
  /** Level getter (0-1) or a live stream; a stream wins. */
  level?: VoiceBeamLevel;
  stream?: MediaStream | null;
  /** After speech: the glow gathers into a slow travelling beam. */
  processing?: boolean;
  className?: string;
}

/**
 * The live-voice glow (voice-glow's VoiceBeam) in Plainsong's burnished gold,
 * reserved for the moments STYLE.md lets gold move: the microphone is live or
 * the words are being set down. Wraps exactly one element that carries its own
 * border radius; content that must stay crisp above the bloom needs
 * `relative z-[5]`. Decorative only: the wrapped surface keeps its text status.
 * The library drops its sweep and breathing under reduced motion; under forced
 * colors the glow stays off.
 */
export function GoldVoiceGlow({
  children,
  active,
  level,
  stream,
  processing = false,
  className,
}: GoldVoiceGlowProps) {
  const theme = useDocumentTheme();
  const { colors, bandColors } = useMemo(houseGolds, [theme]);
  return (
    <DecorativeBoundary fallback={<div className={className}>{children}</div>}>
      <VoiceBeam
        className={className}
        active={active && !forcedColorsActive()}
        level={level}
        stream={stream}
        processing={processing}
        theme={theme}
        colorVariant="gold"
        colors={colors}
        bandColors={bandColors}
        staticColors
      >
        {children}
      </VoiceBeam>
    </DecorativeBoundary>
  );
}
