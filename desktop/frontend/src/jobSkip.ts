// What the list says of the one run of an automation left out while it stays on.

import type { JobInfo } from "./jobsFormat";
import { nextRunLabel } from "./jobNextRun";

/** When the run left out would start, while that's still ahead. */
export function skipsAhead(job: JobInfo, now: Date = new Date()): number | undefined {
  return job.skips !== undefined && job.skips * 1000 > now.getTime() ? job.skips : undefined;
}

/** "Skips today 02:00", or "" when its next run isn't left out. */
export function skipsLabel(job: JobInfo, now: Date = new Date()): string {
  const at = skipsAhead(job, now);
  return at === undefined ? "" : `Skips ${nextRunLabel(at, now).replace(/^To/, "to")}`;
}
