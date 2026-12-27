import { Bell } from "lucide-react";
import type { SidebarAsk } from "../sidebarAskDock";
import { SidebarAgentElapsed } from "./SidebarAgentElapsed";

const LISTED = 4;

/** Who waits on the user and where, longest wait first, for a tooltip. */
export function WaitingAgentsList({ asks }: { asks: readonly SidebarAsk[] }) {
  const more = asks.length - LISTED;
  return (
    <>
      {asks.slice(0, LISTED).map((ask) => (
        <span key={ask.id} className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
          <Bell size={13} aria-hidden className="shrink-0 text-[var(--accent-amber-text)]" />
          <span className="max-w-[260px] truncate">
            {ask.agent.provider} needs you in {ask.label}
          </span>
          <span className="font-normal text-[var(--text-muted)]">
            <SidebarAgentElapsed agent={ask.agent} />
          </span>
        </span>
      ))}
      {more > 0 && <span className="pl-[19px] text-[var(--text-muted)]">and {more} more</span>}
    </>
  );
}
