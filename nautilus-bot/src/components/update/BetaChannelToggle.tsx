import { useState, useEffect } from "react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { AlertTriangle } from "lucide-react";
import {
  getUpdateChannel,
  getUpdateStatus,
  setUpdateChannel,
  type UpdateChannel,
} from "@/lib/backend/updates";

interface BetaChannelToggleProps {
  disabled?: boolean;
}

export function BetaChannelToggle({ disabled }: BetaChannelToggleProps) {
  const [channel, setChannelState] = useState<UpdateChannel>("stable");
  const [isLoading, setIsLoading] = useState(false);
  const [pinned, setPinned] = useState<UpdateChannel | null>(null);
  const inEffect = pinned ?? channel;

  useEffect(() => {
    getUpdateChannel().then(setChannelState);
    getUpdateStatus()
      .then((status) => setPinned(status.pinnedChannel ?? null))
      .catch((error) => console.error("Failed to read the update status:", error));
  }, []);

  const handleToggle = async (checked: boolean) => {
    const newChannel: UpdateChannel = checked ? "beta" : "stable";
    setIsLoading(true);
    try {
      await setUpdateChannel(newChannel);
      setChannelState(newChannel);
    } catch (error) {
      console.error("Failed to change update channel:", error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div id="setting-beta-updates" className="flex items-start justify-between gap-6 py-3.5">
      <div className="min-w-0 space-y-1">
        <Label htmlFor="beta-channel-toggle" className="text-sm font-medium leading-5">
          Beta updates
        </Label>
        <p id="beta-channel-description" className="text-sm leading-5 text-muted-foreground">
          Checks the beta feed instead of stable. Beta builds arrive earlier
          and are tested less.
        </p>
        {pinned === "beta" && (
          <p id="beta-channel-pinned" className="text-sm leading-5 text-muted-foreground">
            This beta build always checks the beta feed, so this stays on until
            you install a release version.
          </p>
        )}
        {inEffect === "beta" && (
          <p className="flex items-center gap-1.5 text-sm text-rust">
            <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>
              You are on the beta feed, so the next update may be less stable
              than the release it replaces.
            </span>
          </p>
        )}
      </div>
      <Switch
        id="beta-channel-toggle"
        className="mt-0.5"
        aria-describedby={
          pinned ? "beta-channel-description beta-channel-pinned" : "beta-channel-description"
        }
        checked={inEffect === "beta"}
        onCheckedChange={handleToggle}
        disabled={disabled || isLoading || pinned !== null}
      />
    </div>
  );
}
