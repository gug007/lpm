import { CircleDashed } from "lucide-react";
import type { PendingDuplicate } from "../types";
import { SpinnerIcon } from "./project-detail/icons";
import { COPY_NAME_CLASS, ROW_BASE_CLASS, ROW_INDENT_CLASS } from "./sidebarRowClass";

interface SidebarPendingCopyRowProps {
  copy: PendingDuplicate;
  parentLabel: string;
  indented: boolean;
}

// A copy on its way, in the shape of the row that will replace it: its name
// stands where it's going to stay.
export function SidebarPendingCopyRow({ copy, parentLabel, indented }: SidebarPendingCopyRowProps) {
  const kind = copy.worktree ? "worktree" : "duplicate";
  const state = copy.making ? (copy.worktree ? "Creating" : "Copying") : "Waiting";
  return (
    <div
      role="status"
      aria-label={`${copy.label}, ${kind} of ${parentLabel}: ${state}`}
      title={copy.making ? `Creating ${kind} of ${parentLabel}…` : "Its turn comes after the copies above"}
      className={`${ROW_BASE_CLASS} ${indented ? ROW_INDENT_CLASS : ""}`}
    >
      <span className="flex h-5 shrink-0 items-center text-[var(--text-muted)]">
        {/* As wide as the status dot, so no name moves. */}
        <span className="flex h-2 w-2 items-center justify-center">
          {copy.making ? <SpinnerIcon /> : <CircleDashed size={10} aria-hidden="true" className="shrink-0" />}
        </span>
      </span>
      <span className={`min-w-0 truncate ${COPY_NAME_CLASS}`}>{copy.label}</span>
      <span className="ml-auto shrink-0 text-[11px] text-[var(--text-muted)]">{state}</span>
    </div>
  );
}
