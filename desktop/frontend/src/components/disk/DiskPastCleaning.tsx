import { useId, useState } from "react";
import { ChevronRight } from "lucide-react";
import { DISK_GROUP_NAMES } from "../../diskGroups";
import { cleanedBy, cleanedWhen, freedIn, type PastCleaning } from "../../diskHistory";
import { formatDisk } from "../../formatDisk";
import { DiskCleanedRow } from "./DiskCleanedRow";

/** One cleanup, which unfolds into what it deleted. */
export function DiskPastCleaning({ past }: { past: PastCleaning }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen(!open)}
        className="flex min-h-7 w-full items-center gap-3 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]"
      >
        <span className="min-w-0 flex-1 truncate font-medium text-[var(--text-primary)]">{cleanedWhen(past, Date.now())}</span>
        <span className="min-w-0 flex-1 truncate text-[var(--text-muted)]">{cleanedBy(past)}</span>
        <span className="w-16 shrink-0 text-right tabular-nums text-[var(--text-secondary)]">{formatDisk(freedIn(past))}</span>
        <ChevronRight
          size={14}
          className={`shrink-0 text-[var(--text-muted)] transition-transform motion-reduce:transition-none ${open ? "rotate-90" : ""}`}
        />
      </button>
      {open && (
        <ul id={listId} className="flex flex-col gap-1.5 pb-2 pl-3 pr-[26px] pt-1">
          {past.cleaned.map((gone, i) => (
            <DiskCleanedRow key={i} name={gone.name} kind={DISK_GROUP_NAMES[gone.group] ?? ""} bytes={gone.freed} />
          ))}
        </ul>
      )}
    </li>
  );
}
