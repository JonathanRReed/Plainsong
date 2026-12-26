export function formatTimeWithMs(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  // Multiplication alone can put 0.29 just below 29. Compare in seconds
  // so only a genuinely later hundredth gets dropped.
  const nearest = Math.round(seconds * 100);
  const hundredths = (nearest / 100 > seconds ? nearest - 1 : nearest) % 100;
  return `${mins}:${secs.toString().padStart(2, "0")}.${hundredths.toString().padStart(2, "0")}`;
}
