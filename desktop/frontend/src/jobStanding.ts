// What an automation's row has to say, most pressing first: it can't run, it
// needs you, its last run failed its checks, its last run failed, then whether
// it's on hold or when it runs next. The row, the list's order and its filters
// all read it from here, so they never disagree.
//
// One that can't run says so even with a question open: the answer would have no
// run to carry on (start_followup in jobs.rs), and the question is still there
// once its setup is fixed. In the list, though, the questions come first.

import { askWaitingIn, holdsJob, waitingAsks } from "./jobAsk";
import { nextRunLabel } from "./jobNextRun";
import { quietSinceLastRun } from "./jobQuiet";
import { skipsLabel } from "./jobSkip";
import { runTrouble, type RunTrouble } from "./jobRunOutcome";
import { jobResultTone, type JobInfo } from "./jobsFormat";

export type JobStanding = "cant-run" | "needs-you" | RunTrouble;

// One that has since looked and found nothing works again.
export function lastRunTrouble(job: JobInfo): RunTrouble | null {
  return quietSinceLastRun(job) ? null : runTrouble(job.lastResult, job.lastVerified);
}

export interface FailedStreak {
  count: number;
  // When it last worked: null if it never has, absent when the runs known don't
  // go back that far.
  workedAt?: number | null;
}

// How many of its last runs failed one after another. A skipped run isn't among
// the runs, and one stopped by hand or out of room says neither.
export function failedStreak(job: JobInfo): FailedStreak {
  const runs = [...(job.recentRuns ?? [])].sort((a, b) => b.at - a.at);
  let count = 0;
  for (const run of runs) {
    if (job.quietAt && job.quietAt > run.at) return { count, workedAt: job.quietAt };
    if (runTrouble(run.result, run.verified)) count++;
    else if (run.result !== "canceled" && jobResultTone(run.result) !== "warning") return { count, workedAt: run.at };
  }
  if (job.quietAt) return { count, workedAt: job.quietAt };
  const oldest = runs[runs.length - 1];
  const all = oldest !== undefined && job.runsSince !== undefined && oldest.at > job.runsSince;
  return all ? { count, workedAt: null } : { count };
}

// A failed last run is news on an automation that is on and not doing anything
// else right now; one that's off waits for whoever turns it back on.
export function jobStanding(job: JobInfo): JobStanding | null {
  if (!job.valid) return "cant-run";
  if (waitingAsks(job).length > 0) return "needs-you";
  return job.enabled && !job.running ? lastRunTrouble(job) : null;
}

export function jobNeedsAnswer(job: JobInfo): boolean {
  return jobStanding(job) === "needs-you";
}

export function jobFailed(job: JobInfo): boolean {
  const standing = jobStanding(job);
  return standing !== null && standing !== "needs-you";
}

// Every project it runs in is archived, so its schedule waits for one to come back.
export function jobArchived(job: JobInfo): boolean {
  return (job.targets?.length ?? 0) > 0 && job.archivedTargets?.length === job.targets?.length;
}

// A question holds the runs of the project it was asked in, and so does the copy
// its last run left there; the job's other projects still run. In a project's
// tab only that project counts.
export function jobOnHold(job: JobInfo, project?: string): boolean {
  const holding = waitingAsks(job).filter(holdsJob);
  const copies = job.holds ?? [];
  if (holding.length + copies.length === 0) return false;
  const running = project
    ? [project]
    : (job.targets ?? []).filter((name) => !job.archivedTargets?.includes(name));
  return running.every(
    (name) =>
      holding.some((ask) => (ask.project ?? name) === name) || copies.some((hold) => hold.project === name),
  );
}

/** Why Run now can't start it, in the words its button says. */
export function runBlocked(job: JobInfo, project?: string): string | undefined {
  if (!job.valid) return "Fix its settings first";
  const asked = waitingAsks(job).some((ask) => holdsJob(ask) && (!project || askWaitingIn(ask, project)));
  if (asked) return "Answer or skip its question first";
  if (jobOnHold(job, project)) return "Remove the last run's copy first";
  return job.enabled ? undefined : "Turn it on to run it";
}

export type JobNext = { kind: "hold"; byCopy?: boolean } | { kind: "paused"; until?: number } | { kind: "run"; when: string; skips?: string } | { kind: "manual" };

/** An on-hold job's words where its next run would stand. */
export function holdLabel(next: JobNext & { kind: "hold" }): string {
  return next.byCopy ? "On hold" : "On hold until you answer";
}

// What starts the job next. lpm skips each run that comes due while the job is
// on hold, so its next run would be a false promise.
export function jobNext(job: JobInfo, project?: string): JobNext | null {
  if (!job.valid || !job.enabled) return null;
  if (job.schedule?.mode === "manual") return { kind: "manual" };
  if (jobArchived(job)) return null;
  if (jobOnHold(job, project)) {
    const asked = waitingAsks(job).some((ask) => holdsJob(ask) && (!project || askWaitingIn(ask, project)));
    return asked ? { kind: "hold" } : { kind: "hold", byCopy: true };
  }
  if (job.paused) return { kind: "paused", until: job.paused.until };
  const when = nextRunLabel(job.nextFireAt);
  if (!when) return null;
  const skips = skipsLabel(job);
  return skips ? { kind: "run", when, skips } : { kind: "run", when };
}
