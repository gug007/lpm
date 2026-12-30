import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { JobOccurrence } from "../../../../jobsOccurrences";
import type { BoardCell } from "../../../../scheduleBoard";
import { slotFailed } from "../../../../scheduleOutcome";
import { ContextMenuShell } from "../../../ui/ContextMenuShell";
import { ScheduleMoreRow } from "./ScheduleMoreRow";

interface ScheduleMoreProps {
  cell: BoardCell;
  // The day and hours the list is about.
  title: string;
  now: number;
  scopeLabelFor: (job: JobOccurrence["job"]) => string;
  onOpen: (job: JobOccurrence["job"]) => void;
}

const QUIET = "text-[var(--text-muted)] hover:text-[var(--text-primary)]";

// A failed run or something new may not go unseen because its block didn't fit.
function toneOf(hidden: JobOccurrence[]): string {
  if (hidden.some(slotFailed)) return "bg-[var(--bg-hover)] font-semibold text-[var(--accent-red-text)]";
  if (hidden.some((slot) => slot.unread > 0)) {
    return "bg-[var(--bg-hover)] font-semibold text-[var(--accent-blue-text)]";
  }
  return QUIET;
}

// The runs a busy day part has no room for, one click away: "+2 more" opens
// all of its runs in order.
export function ScheduleMore({ cell, title, now, scopeLabelFor, onOpen }: ScheduleMoreProps) {
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<"pointer" | "keyboard" | null>(null);

  useEffect(() => {
    if (open === "keyboard") list.current?.querySelector("button")?.focus();
  }, [open]);

  const close = () => {
    if (list.current?.contains(document.activeElement)) button.current?.focus();
    setOpen(null);
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open !== null}
        aria-label={`${cell.hidden.length} more, ${title}`}
        onClick={(e) => (open ? close() : setOpen(e.detail === 0 ? "keyboard" : "pointer"))}
        className={`max-w-full self-start truncate rounded px-[5px] py-px text-[10px] transition-colors hover:bg-[var(--bg-active)] ${toneOf(cell.hidden)}`}
      >
        +{cell.hidden.length} more
      </button>
      {open &&
        button.current &&
        createPortal(
          <ContextMenuShell anchor={button.current} minWidth={300} onClose={close}>
            <div className="px-3.5 pb-1 pt-1.5 text-[11px] font-medium text-[var(--text-muted)]">{title}</div>
            <div
              ref={list}
              role="menu"
              aria-label={title}
              className="max-h-[min(420px,60vh)] w-[356px] max-w-[calc(100vw-16px)] overflow-y-auto px-1"
            >
              {[...cell.items, ...cell.hidden].map((occurrence) => (
                <ScheduleMoreRow
                  key={occurrence.key}
                  occurrence={occurrence}
                  scopeLabel={scopeLabelFor(occurrence.job)}
                  now={now}
                  onOpen={() => {
                    setOpen(null);
                    onOpen(occurrence.job);
                  }}
                />
              ))}
            </div>
          </ContextMenuShell>,
          document.body,
        )}
    </>
  );
}
