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
import { runTrouble, type RunTrouble } from "./jobRunOutcome";
import type { JobInfo } from "./jobsFormat";

export type JobStanding = "cant-run" | "needs-you" | RunTrouble;

export function lastRunTrouble(job: JobInfo): RunTrouble | null {
  return runTrouble(job.lastResult, job.lastVerified);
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

export type JobNext = { kind: "hold"; byCopy?: boolean } | { kind: "run"; when: string } | { kind: "manual" };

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
  const when = nextRunLabel(job.nextFireAt);
  return when ? { kind: "run", when } : null;
}
