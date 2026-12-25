import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { clockIn, dateIn, hereTime, type HostZone } from "../../../hostZone";
import { clockOf, slotsAhead } from "../../../jobsFirstRun";
import type { JobDraft, JobInfo } from "../../../jobsFormat";
import { draftToSchedule } from "../../../jobsScheduleDraft";

const SHOWN = 4;

// The next few runs the draft would make, so a schedule can be checked against
// a calendar before it's saved. Folded behind its label until asked for. A run
// on a computer whose clock is another (`otherZone`) says both times.
export function NextRunsPreview({
  draft,
  saved,
  otherZone,
}: {
  draft: JobDraft;
  saved?: JobInfo;
  otherZone?: HostZone;
}) {
  const [open, setOpen] = useState(false);
  const { runs, zone } = useMemo(() => {
    const schedule = draftToSchedule(draft);
    return {
      runs: schedule ? slotsAhead(schedule, new Date(), saved, otherZone).slice(0, SHOWN) : [],
      zone: clockOf(schedule, otherZone),
    };
  }, [draft, saved, otherZone]);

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
          {runs.map((run) => {
            const here = hereTime(run.at, run.untilAt, zone);
            return (
              <div
                key={run.at}
                className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-secondary)]/40 px-3 py-1.5 text-[12px] tabular-nums"
              >
                <span className="text-[var(--text-secondary)]">
                  {dateIn(run.at, zone, { weekday: "short", month: "short", day: "numeric" })}
                </span>
                <span className="font-medium text-[var(--text-primary)]">
                  {run.approximate ? "~" : ""}
                  {clockIn(run.at, zone)}
                  {run.untilAt !== undefined ? `–${clockIn(run.untilAt, zone)}` : ""}
                  {here && <span className="font-normal text-[var(--text-muted)]"> ({here} here)</span>}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
