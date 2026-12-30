import type { JobHere } from "./jobLiveRuns";
import { runBlocked } from "./jobStanding";
import { isBlockedResult, type JobHistoryEntry, type JobThread } from "./jobsFormat";
import { runTrouble } from "./jobRunOutcome";

// A run that went wrong, or that someone stopped.
function wentWrong(run: JobHistoryEntry): boolean {
  return run.result === "canceled" || runTrouble(run.result, run.verified) !== null;
}

/** Whether `thread` is the job's newest run and can be offered another go. A run
 * turned away while the last one's copy waits isn't a newer run. */
export function offersRunAgain(threads: JobThread[], thread: JobThread): boolean {
  const newest = threads.filter(({ root }) => !root.onAnswer && !isBlockedResult(root.result)).at(-1);
  return newest === thread && wentWrong(thread.root);
}

/** Why it can't start right now, if it can't. */
export function runAgainBlocked(job: JobHere, project: string): string | undefined {
  return job.running ? "It's already running" : runBlocked(job, project);
}
