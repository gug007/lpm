import { useSecondsClock } from "../hooks/useSecondsClock";
import { shortDuration } from "../jobsFormat";

/** How long since `since`, in seconds. On its own, so a tick draws only this. */
export function SidebarJobElapsed({ since }: { since?: number }) {
  const now = useSecondsClock(since === undefined);
  if (since === undefined) return null;
  return <span className="shrink-0 tabular-nums">{shortDuration(Math.max(0, now - since * 1000))}</span>;
}
