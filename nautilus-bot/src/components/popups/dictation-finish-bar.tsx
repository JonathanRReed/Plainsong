import { useEffect, useRef, useState } from "react";
import {
  dictationProgressFraction,
  DICTATION_PROGRESS_CEILING,
  type DictationProcessingStage,
  type DictationProgressPlan,
} from "@/lib/dictation-progress";
import { cn } from "@/lib/utils";

export type DictationFinishStage = DictationProcessingStage | "delivering";

const STAGE_LABEL: Record<DictationFinishStage, string> = {
  stopping: "Finishing audio",
  transcribing: "Transcribing",
  polishing: "Polishing",
  delivering: "Inserting",
};

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * The finishing bar shown between "stop speaking" and "text inserted". It
 * fills toward the sidecar's estimate and slows near the end; `complete`
 * is the only thing that fills it. The fill moves by transform, not width,
 * and reduced motion drops the per-frame updates for a slow step.
 */
export function DictationFinishBar({
  stage,
  plan,
  complete = false,
  stageStartedAt,
  className,
}: {
  stage: DictationFinishStage;
  plan: DictationProgressPlan;
  complete?: boolean;
  /**
   * `performance.now()` when this stage began. Owned by the caller so a
   * remount (display-mode switch, reduced-motion change) resumes the stage
   * instead of restarting it from zero.
   */
  stageStartedAt?: number;
  className?: string;
}) {
  const fillRef = useRef<HTMLDivElement | null>(null);
  const [fraction, setFraction] = useState(() =>
    complete
      ? 1
      : stage === "delivering"
        ? DICTATION_PROGRESS_CEILING
        : dictationProgressFraction(stage, 0, plan),
  );
  const reducedMotion = prefersReducedMotion();
  const { expectedTranscribeMs, expectedPolishMs } = plan;

  useEffect(() => {
    if (complete) {
      setFraction(1);
      if (fillRef.current) {
        fillRef.current.style.transform = "scaleX(1)";
      }
      return;
    }
    if (stage === "delivering") {
      setFraction(DICTATION_PROGRESS_CEILING);
      if (fillRef.current) {
        fillRef.current.style.transform = `scaleX(${DICTATION_PROGRESS_CEILING})`;
      }
      return;
    }
    const startedAt = stageStartedAt ?? performance.now();
    const currentPlan = { expectedTranscribeMs, expectedPolishMs };
    const computeNext = () =>
      dictationProgressFraction(stage, performance.now() - startedAt, currentPlan);
    const initial = computeNext();
    setFraction(initial);
    if (fillRef.current) {
      fillRef.current.style.transform = `scaleX(${initial})`;
    }
    if (reducedMotion) {
      const interval = setInterval(() => {
        const next = computeNext();
        setFraction(next);
        if (fillRef.current) {
          fillRef.current.style.transform = `scaleX(${next})`;
        }
      }, 500);
      return () => clearInterval(interval);
    }
    // Mutate the bar transform directly inside rAF so the progress animation
    // runs at display refresh rate with zero React re-renders per frame.
    let frame = requestAnimationFrame(function loop() {
      const next = computeNext();
      if (fillRef.current) {
        fillRef.current.style.transform = `scaleX(${next})`;
      }
      frame = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(frame);
  }, [stage, expectedTranscribeMs, expectedPolishMs, complete, reducedMotion, stageStartedAt]);

  return (
    <div
      role="progressbar"
      aria-label="Dictation progress"
      // An estimate, so it is announced as a stage rather than a percentage.
      aria-valuetext={complete ? "Done" : STAGE_LABEL[stage]}
      data-testid="dictation-finish-bar"
      data-stage={complete ? "done" : stage}
      className={cn("h-1 w-full overflow-hidden rounded-full bg-foreground/8", className)}
    >
      <div
        ref={fillRef}
        className="h-full w-full origin-left rounded-full bg-gold-ambient"
        style={{
          transform: `scaleX(${fraction})`,
          transition: reducedMotion ? "none" : "transform 200ms var(--ease-settle)",
        }}
      />
    </div>
  );
}
