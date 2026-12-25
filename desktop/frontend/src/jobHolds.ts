import type { JobInfo } from "./jobsFormat";
import { clockLabel, dayOffset } from "./sendLater/time";

// The copy an automation's last run left in a project: nothing runs there again
// until it's removed.
export interface JobCopyHold {
  project: string;
  copy: string;
  copyName: string;
  // When the run that made it ended.
  since?: number;
}

export function copyHoldIn(job: JobInfo, project: string): JobCopyHold | undefined {
  if (!job.valid || !job.enabled) return undefined;
  return job.holds?.find((hold) => hold.project === project);
}

const weekday = new Intl.DateTimeFormat(undefined, { weekday: "long" });
const date = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

/** "On hold since yesterday", "since 10:32", "since Monday", "since Dec 3". */
export function holdSinceText(since: number | undefined, now: number = Date.now()): string {
  if (!since) return "On hold";
  const at = since * 1000;
  const ago = -dayOffset(at, now);
  if (ago <= 0) return `On hold since ${clockLabel(at)}`;
  if (ago === 1) return "On hold since yesterday";
  return `On hold since ${ago < 7 ? weekday.format(at) : date.format(at)}`;
}
