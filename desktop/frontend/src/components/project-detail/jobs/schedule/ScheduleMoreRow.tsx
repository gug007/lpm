import type { JobOccurrence } from "../../../../jobsOccurrences";
import { jobName } from "../../../../scheduleBoard";
import { slotOutcome, slotTime } from "../../../../scheduleOutcome";
import { SlotUnread } from "./SlotUnread";

interface ScheduleMoreRowProps {
  occurrence: JobOccurrence;
  scopeLabel: string;
  now: number;
  onOpen: () => void;
}

// One run of a day part: when, which automation, where and how it went.
export function ScheduleMoreRow({ occurrence, scopeLabel, now, onOpen }: ScheduleMoreRowProps) {
  const { job, count, unread } = occurrence;
  const { word, dot, failed } = slotOutcome(occurrence, now);
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onOpen}
      className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-[7px] text-left transition-colors hover:bg-[var(--bg-hover)]"
    >
      <span className="min-w-9 shrink-0 text-[12px] font-semibold tabular-nums text-[var(--text-primary)]">
        {slotTime(occurrence)}
      </span>
      <span className="w-4 shrink-0 text-center text-[12px]">{job.emoji}</span>
      <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
        <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">{jobName(job)}</span>
        {scopeLabel && (
          <span className="min-w-0 shrink-[3] truncate text-[11px] text-[var(--text-muted)]">{scopeLabel}</span>
        )}
        {count > 1 && <span className="shrink-0 text-[11px] text-[var(--text-muted)]">× {count}</span>}
      </span>
      <SlotUnread count={unread} />
      <span
        className={`flex shrink-0 items-center gap-1.5 text-[11px] ${
          failed ? "text-[var(--accent-red-text)]" : "text-[var(--text-muted)]"
        }`}
      >
        {dot && <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />}
        {word}
      </span>
    </button>
  );
}
