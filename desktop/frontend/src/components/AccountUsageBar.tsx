import type { AccountUsage } from "../sidebarUsage";
import { UsageLanes } from "./UsageLanes";

/** An account's two limits on one track, as its sidebar row draws them. */
export function AccountUsageBar({ usage, className = "" }: { usage: AccountUsage; className?: string }) {
  return (
    <span className={`block w-full ${className}`} title={usage.summary}>
      <UsageLanes upper={usage} pace={usage.pace} lower={usage.lane} dim={usage.stale} />
    </span>
  );
}
