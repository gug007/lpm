// A job's live runs, one per project. Its row folds them into one; a page is
// about a single project and shows that project's own.
import { targetsOfRow } from "./jobsList";
import { formatRunningFor, type JobInfo, type JobRunKind, type JobRunStep, type JobThread } from "./jobsFormat";

export interface JobLiveRun {
  project: string;
  since?: number;
  // Someone pressed Stop and it hasn't ended yet.
  stopping?: boolean;
  runningStep?: JobRunStep;
  runningIn?: string;
  runningInName?: string;
  takeOverIn?: string;
  // On a reply: the entry it follows, with the message it answers, or the
  // question when it carries an answer to one.
  follows?: number;
  question?: string;
  answerTo?: string;
  // What started it, as its history entry will say.
  startedBy?: string;
  // Worked out from the row of an older lpm, which doesn't say if it's a reply.
  unexplained?: boolean;
}

// A job the way one project's page sees it: `running` and all that goes with it
// are about `run`, the one in that project.
export interface JobHere extends JobInfo {
  run?: JobLiveRun;
}

/** Null when an older lpm runs a shared job and doesn't say where. */
export function liveRunsOf(job: JobInfo): JobLiveRun[] | null {
  if (!job.running) return [];
  if (job.liveRuns) return job.liveRuns;
  const places = targetsOfRow(job);
  if (places.length !== 1) return null;
  return [
    {
      project: places[0],
      since: job.runningSince,
      runningStep: job.runningStep,
      runningIn: job.runningIn,
      runningInName: job.runningInName,
      takeOverIn: job.takeOverIn,
      unexplained: true,
    },
  ];
}

export function jobIn(job: JobInfo, project: string): JobHere {
  const runs = job.running ? liveRunsOf(job) : null;
  if (!runs) return job;
  const run = runs.find((r) => r.project === project);
  return {
    ...job,
    run,
    running: run !== undefined,
    runningSince: run?.since,
    runningStep: run?.runningStep,
    runningIn: run?.runningIn,
    runningInName: run?.runningInName,
    takeOverIn: run?.takeOverIn,
  };
}

/** Every run it has going was asked to stop. */
export function isStopping(job: JobInfo): boolean {
  const runs = liveRunsOf(job);
  return runs !== null && runs.length > 0 && runs.every((run) => run.stopping === true);
}

export interface ReplyUnderWay {
  // Empty when it carries an answer, which its question already shows.
  text: string;
  follows: number;
}

/** The reply `run` is answering, when it belongs to this conversation. */
export function replyInThread(thread: JobThread | undefined, run: JobLiveRun | undefined): ReplyUnderWay | null {
  const follows = run?.follows;
  if (!thread || follows === undefined) return null;
  const ours = thread.root.at === follows || thread.replies.some((r) => r.at === follows);
  return ours ? { text: run?.question ?? "", follows } : null;
}

export function replyLanded(thread: JobThread, reply: ReplyUnderWay): boolean {
  return thread.replies.some((r) => r.follows === reply.follows);
}

function elapsed(since: number | undefined, now: number): string {
  return formatRunningFor(since, now).slice("Running".length);
}

const moreProjects = (n: number) => `${n} more ${n === 1 ? "project" : "projects"}`;

/** What a job's page calls the runs going now: the one here first, and where
 *  else it runs. */
export function liveRunsTitle(
  project: string,
  runs: JobLiveRun[],
  now: number,
  label: (project: string) => string,
): string {
  const here = runs.find((r) => r.project === project);
  const others = runs.filter((r) => r !== here && !r.stopping);
  if (here?.stopping) {
    return others.length > 0 ? `Stopping here, still running in ${moreProjects(others.length)}` : "Stopping…";
  }
  if (here) {
    const where = others.length > 0 ? ` here and in ${moreProjects(others.length)}` : "";
    return `Running${where}${elapsed(here.since, now)}`;
  }
  if (others.length === 0) return "Stopping…";
  const since = Math.min(...others.map((r) => r.since ?? Infinity));
  const where = others.length === 1 ? label(others[0].project) : `${others.length} other projects`;
  return `Running in ${where}${elapsed(Number.isFinite(since) ? since : undefined, now)}`;
}

export interface JobStopChoice {
  label: string;
  // The one project it stops the run in; absent = every project.
  project?: string;
  disabled?: boolean;
}

/** The Stop at the top of a job's page, which reaches every run going. */
export function stopChoice(job: JobInfo, project: string, label: (project: string) => string): JobStopChoice {
  const runs = liveRunsOf(job);
  if (!runs) {
    const count = job.runningCount ?? 1;
    return { label: count > 1 ? `Stop all ${count}` : "Stop" };
  }
  const going = runs.filter((r) => !r.stopping);
  if (going.length === 0) return { label: runs.length > 1 ? `Stop all ${runs.length}` : "Stop", disabled: true };
  if (going.length > 1) return { label: `Stop all ${going.length}` };
  const [only] = going;
  return { label: only.project === project ? "Stop" : `Stop in ${label(only.project)}`, project: only.project };
}

const WORKER: Record<JobRunKind, string> = { prompt: "agent", cmd: "command", action: "action" };

/** What a stop pressed while the project is still being copied comes to. */
export function stoppingNote(job: JobHere): string {
  if (!job.run?.stopping || job.runningStep !== "copy") return "";
  return `It ends as soon as the project is copied. The ${WORKER[job.runKind ?? "prompt"]} won't start.`;
}

/** Every live run of the job this window asked to stop, as its row will say in
 *  a moment. `asked` holds each one's start by `stopKey`. */
export function withStops<T extends JobInfo>(job: T, asked: ReadonlyMap<string, number>): T {
  if (asked.size === 0) return job;
  const runs = liveRunsOf(job);
  if (!runs?.some((r) => asked.get(stopKey(r.project, job.id)) === (r.since ?? 0))) return job;
  return {
    ...job,
    liveRuns: runs.map((r) =>
      asked.get(stopKey(r.project, job.id)) === (r.since ?? 0) ? { ...r, stopping: true } : r,
    ),
  };
}

export const stopKey = (project: string, id: string) => `${project}/${id}`;
