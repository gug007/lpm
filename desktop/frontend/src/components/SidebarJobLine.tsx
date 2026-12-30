import type { MouseEvent } from "react";
import { AGENT_STATE_TONE } from "../agentStatus";
import { WAITING_LABEL } from "../jobAsk";
import type { JobAtWork } from "../jobsAtWork";
import { MARK_SLOT } from "./AgentStateIcon";
import { BellIcon, ClockIcon } from "./icons";
import { SidebarJobElapsed } from "./SidebarJobElapsed";
import { stopPointer } from "./sidebarRowClass";

const WORKING_TONE = "text-[var(--accent-cyan-text)]";

interface SidebarJobLineProps {
  job: JobAtWork;
  /** The project its tooltip names. */
  where: string;
  lead: string;
  onOpen: () => void;
  onMenu: (at: { x: number; y: number }) => void;
}

/** An automation at work in a project, on a line like an agent's: its name, a
 *  clock and how long it has been going, or an amber bell while it waits on you. */
export function SidebarJobLine({ job, where, lead, onOpen, onMenu }: SidebarJobLineProps) {
  const asks = job.state === "needs-you";
  const tone = asks ? AGENT_STATE_TONE["needs-you"] : job.stopping ? "" : WORKING_TONE;
  const state = asks ? WAITING_LABEL : job.stopping ? "Stopping…" : "Running";
  const onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onMenu({ x: e.clientX, y: e.clientY });
  };
  return (
    <button
      type="button"
      data-job-row={job.key}
      onClick={onOpen}
      onContextMenu={onContextMenu}
      onPointerDown={stopPointer}
      title={`${state} — automation in ${where}`}
      className={`flex w-full select-none items-center gap-2 rounded-md py-1 pr-3 text-left text-[12px] text-[var(--text-muted)] outline-none transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[var(--accent-cyan)]/60 ${lead}`}
    >
      <span className={MARK_SLOT} />
      <span className={`min-w-0 flex-1 truncate ${tone}`}>{job.name}</span>
      <span className={`${MARK_SLOT} flex items-center justify-center ${tone}`}>
        {asks ? <BellIcon /> : <ClockIcon size={12} />}
      </span>
      <span className="min-w-1.5">
        <SidebarJobElapsed since={job.since} />
      </span>
    </button>
  );
}
