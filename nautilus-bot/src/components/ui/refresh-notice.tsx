import { Button } from "@/components/ui/button";

/** Shown beside rows that are still on screen but may be out of date. */
export function RefreshNotice({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
      <span>Couldn't refresh</span>
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}
