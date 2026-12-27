import type { CSSProperties } from "react";
import { useAsksBehindSidebar } from "../hooks/useAsksBehindSidebar";
import { chordLabel } from "../keys";
import { SidebarIcon } from "./icons";
import { Kbd } from "./ui/Kbd";
import { Tooltip } from "./ui/Tooltip";
import { WaitingAgentsList } from "./WaitingAgentsList";

/** Brings the hidden sidebar back, and until then counts the agents that wait
 *  on the user behind it. */
export function ExpandSidebarButton({ onExpand }: { onExpand: () => void }) {
  const asks = useAsksBehindSidebar();
  const waiting = asks.length;
  return (
    <Tooltip
      side="bottom"
      align="start"
      delay={waiting > 0 ? 150 : 500}
      content={
        <span className="flex flex-col gap-1">
          <WaitingAgentsList asks={asks} />
          <span className={`flex items-center gap-2 ${waiting > 0 ? "text-[var(--text-muted)]" : ""}`}>
            Show the sidebar
            <Kbd>{chordLabel({ key: "b", meta: true })}</Kbd>
          </span>
        </span>
      }
    >
      <button
        type="button"
        onClick={onExpand}
        style={{ "--app-draggable": "no-drag" } as CSSProperties}
        aria-label={waiting > 0 ? `Show the sidebar, ${waiting} ${waiting === 1 ? "agent needs" : "agents need"} you` : "Show the sidebar"}
        className="relative flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
      >
        <SidebarIcon />
        {waiting > 0 && (
          <span
            aria-hidden
            data-waiting-count
            className="pointer-events-none absolute -right-[3px] -top-[2px] flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[var(--accent-amber)] px-[3px] text-[9.5px] font-bold leading-none tabular-nums text-black shadow-[0_0_0_2px_var(--bg-primary)]"
          >
            {waiting > 99 ? "99+" : waiting}
          </span>
        )}
      </button>
    </Tooltip>
  );
}
