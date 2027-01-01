import { useState } from "react";
import { X } from "lucide-react";
import type { WorkCommand } from "../workSharing";
import { TEXT_ACTION } from "./ui/buttons";

const SHOWN = 5;

// The project's commands that wait for a free computer.
export function WorkSharingWaiting({
  waiting,
  onCancel,
}: {
  waiting: WorkCommand[];
  onCancel: (ids: number[]) => void;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? waiting : waiting.slice(0, SHOWN);
  const more = waiting.length - shown.length;
  const several = waiting.length > 1;
  return (
    <div className="px-3.5 pb-1 text-[12px] leading-[19px]">
      <div className="flex items-center justify-between">
        <h3 className="text-[11px] font-semibold text-[var(--text-muted)]">Waiting</h3>
        <button type="button" onClick={() => onCancel(waiting.map((c) => c.id))} className={`${TEXT_ACTION} -mr-1.5`}>
          {several ? "Cancel all" : "Cancel"}
        </button>
      </div>
      {shown.map((c) => (
        <div key={c.id} className="flex items-center gap-2">
          <span title={c.command} className="min-w-0 flex-1 truncate font-mono text-[11px] text-[var(--text-secondary)]">
            {c.command}
          </span>
          {several && (
            <button
              type="button"
              title={`Cancel ${c.command}`}
              aria-label={`Cancel ${c.command}`}
              onClick={() => onCancel([c.id])}
              className="-mr-[3px] flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <X size={12} />
            </button>
          )}
        </div>
      ))}
      {more > 0 && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
        >
          and {more} more
        </button>
      )}
    </div>
  );
}
