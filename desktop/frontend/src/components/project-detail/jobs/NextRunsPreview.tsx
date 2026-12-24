import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { slotsAhead } from "../../../jobsFirstRun";
import type { JobDraft, JobInfo } from "../../../jobsFormat";
import { draftToSchedule } from "../../../jobsScheduleDraft";
import { formatClock } from "../../../scheduleBoard";

const SHOWN = 4;

// The next few runs the draft would make, so a schedule can be checked against
// a calendar before it's saved. Folded behind its label until asked for.
export function NextRunsPreview({ draft, saved }: { draft: JobDraft; saved?: JobInfo }) {
  const [open, setOpen] = useState(false);
  const runs = useMemo(() => {
    const schedule = draftToSchedule(draft);
    return schedule ? slotsAhead(schedule, new Date(), saved).slice(0, SHOWN) : [];
  }, [draft, saved]);

  if (runs.length === 0) return null;

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex items-center gap-1 px-1 text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)] transition-colors hover:text-[var(--text-secondary)]"
      >
        <ChevronRight
          size={12}
          className={`transition-transform ${open ? "rotate-90" : ""}`}
        />
        Next runs
      </button>
      {open && (
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          {runs.map((run) => (
            <div
              key={run.at}
              className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-secondary)]/40 px-3 py-1.5 text-[12px] tabular-nums"
            >
              <span className="text-[var(--text-secondary)]">
                {new Date(run.at * 1000).toLocaleDateString(undefined, {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                })}
              </span>
              <span className="font-medium text-[var(--text-primary)]">
                {run.approximate ? "~" : ""}
                {formatClock(run.at)}
                {run.untilAt !== undefined
                  ? `–${formatClock(run.untilAt)}`
                  : ""}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
