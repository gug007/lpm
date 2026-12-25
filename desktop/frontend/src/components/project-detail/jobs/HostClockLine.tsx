import { useMemo } from "react";
import { hostClockNote, type OtherClock } from "../../../hostClockNote";
import type { JobDraft, JobInfo } from "../../../jobsFormat";
import { draftToSchedule } from "../../../jobsScheduleDraft";

// Whose clock a schedule's times are, once that isn't this computer's.
export function HostClockLine({
  draft,
  clock,
  saved,
}: {
  draft: JobDraft;
  clock: OtherClock | undefined;
  saved?: JobInfo;
}) {
  const note = useMemo(
    () => (clock ? hostClockNote(draftToSchedule(draft), clock, new Date(), saved) : null),
    [draft, clock, saved],
  );
  if (!note) return null;
  return <p className="mt-2 px-1 text-[12px] leading-snug text-[var(--text-muted)]">{note}</p>;
}
