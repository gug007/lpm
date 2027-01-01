import type { JobMemory } from "../../../jobMemory";
import { relativeAgo } from "../../../relativeTime";
import { openMemorySession } from "../../../store/memoryOpen";
import { BrainIcon } from "../../icons";

// Under an automation's task: its runs build on what earlier ones wrote down,
// when that was last saved, and the way to read or correct it.
export function JobMemoryLine({ memory: { session, savedAt, holder } }: { memory: JobMemory }) {
  return (
    <div className="flex min-h-[38px] items-center gap-[7px] border-t border-[var(--border)] py-1 pl-3 pr-2 text-[12px] text-[var(--text-muted)]">
      <span className="flex shrink-0 text-[var(--accent-cyan-text)]">
        <BrainIcon size={13} />
      </span>
      <span className="min-w-0 truncate">
        <span className="text-[var(--text-secondary)]">Remembers earlier runs</span>
        {savedAt === null ? " · nothing saved yet" : ` · saved ${relativeAgo(savedAt)}`}
      </span>
      {holder && (
        <button
          type="button"
          onClick={() => openMemorySession(holder, session)}
          className="ml-auto shrink-0 rounded-md px-2 py-1 font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          Open memory
        </button>
      )}
    </div>
  );
}
