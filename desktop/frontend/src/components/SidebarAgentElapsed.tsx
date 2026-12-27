import { useSecondsClock } from "../hooks/useSecondsClock";
import { shortDuration } from "../jobsFormat";
import type { SidebarAgentRow } from "../sidebarAgents";

/** How long a task took, or has been taking, or how long a paused one has waited
 *  since its turn stopped. Subscribes to the shared clock on its own so a tick
 *  re-renders this label alone — and not at all once the turn has ended and the
 *  reading stops moving. */
export function SidebarAgentElapsed({ agent }: { agent: SidebarAgentRow }) {
  const since = agent.pause?.since ?? agent.since;
  const now = useSecondsClock(agent.until !== undefined || since === null);
  if (since === null) return null;
  return (
    <span className="shrink-0 tabular-nums">
      {shortDuration((agent.until ?? now) - since)}
    </span>
  );
}
