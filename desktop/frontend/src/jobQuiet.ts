// An automation told to stay quiet records nothing when a run finds nothing, so
// its row says when it last looked instead of when it last had something to say.
import type { JobInfo } from "./jobsFormat";
import { relativeAgo } from "./relativeTime";

// Whether it has looked, and found nothing, since the last run it recorded.
export function quietSinceLastRun(job: JobInfo): boolean {
  return !!job.quietAt && job.quietAt > (job.lastRunAt ?? 0);
}

// "checked 20m ago, nothing new", or "ran 3d ago"; empty when it never ran.
export function lastRanPhrase(job: JobInfo): string {
  if (quietSinceLastRun(job)) return `checked ${relativeAgo(job.quietAt!)}, nothing new`;
  return job.lastRunAt ? `ran ${relativeAgo(job.lastRunAt)}` : "";
}
