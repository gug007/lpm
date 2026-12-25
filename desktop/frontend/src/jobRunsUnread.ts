import type { JobInfo } from "./jobsFormat";

export interface JobRun {
  at: number;
  result?: string;
  verified?: boolean;
  // How many messages the run and its replies hold that nobody has read.
  unread: number;
}

// Outcomes that left something to read, as jobs.rs counts them.
const READABLE = new Set(["completed", "found-work", "error", "timed-out", "context-full"]);

// Every run the job's row knows, each with what it still has to read. Reading
// a run reads everything before it, so on a computer whose lpm doesn't say
// which runs are unread, it's the newest ones.
export function jobRuns(job: JobInfo): JobRun[] {
  const waiting = job.unread ?? 0;
  if (!job.recentRuns) {
    return job.lastRunAt == null ? [] : [{ at: job.lastRunAt, result: job.lastResult, verified: job.lastVerified, unread: waiting }];
  }
  if (waiting === 0 || job.recentRuns.some((run) => run.unread !== undefined)) {
    return job.recentRuns.map((run) => ({ ...run, unread: run.unread ?? 0 }));
  }
  const newest = new Set(
    job.recentRuns
      .filter((run) => READABLE.has(run.result))
      .sort((a, b) => b.at - a.at)
      .slice(0, waiting),
  );
  return job.recentRuns.map((run) => ({ ...run, unread: newest.has(run) ? 1 : 0 }));
}
