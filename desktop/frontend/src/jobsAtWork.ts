import { waitingAsks } from "./jobAsk";
import { liveRunsOf } from "./jobLiveRuns";
import type { JobInfo } from "./jobsFormat";
import { stripMarker } from "./peer/markers";

/** An automation at work in a project, as the sidebar lists it under the
 *  project's row. */
export interface JobAtWork {
  key: string;
  jobId: string;
  name: string;
  /** The project the run is the job's own in, which its page and Stop go by. */
  project: string;
  state: "working" | "needs-you";
  /** Seconds: when the run began, or when it asked. */
  since?: number;
  running: boolean;
  stopping: boolean;
  /** The run its page opens at: the one going, or the entry that asked. */
  run?: "live" | number;
}

export type JobsByPlace = Record<string, JobAtWork[]>;

function atWorkIn(job: JobInfo, project: string): JobAtWork | null {
  const run = liveRunsOf(job)?.find((r) => r.project === project);
  const ask = waitingAsks(job).find((a) => a.project === project);
  if (!run && !ask) return null;
  return {
    key: `${project}/${job.id}`,
    jobId: job.id,
    name: job.label || job.id,
    project,
    state: ask ? "needs-you" : "working",
    since: ask ? ask.askedAt : run?.since,
    running: run !== undefined,
    stopping: run?.stopping === true,
    run: ask?.at ?? (run ? "live" : undefined),
  };
}

/** Every automation running or waiting for an answer, by the project it works
 *  in. A run in a copy of its project shows under the copy once `listed` has it. */
export function jobsAtWork(jobs: JobInfo[], listed: (project: string) => boolean): JobsByPlace {
  const places: JobsByPlace = {};
  for (const job of jobs) {
    const runs = liveRunsOf(job) ?? [];
    const projects = new Set([...runs.map((r) => r.project), ...waitingAsks(job).map((a) => a.project ?? "")]);
    for (const project of projects) {
      const at = stripMarker(project) ? atWorkIn(job, project) : null;
      if (!at) continue;
      const copy = runs.find((r) => r.project === project)?.runningIn;
      const place = copy && listed(copy) ? copy : project;
      (places[place] ??= []).push(at);
    }
  }
  for (const list of Object.values(places)) list.sort(byNeedThenAge);
  return places;
}

function byNeedThenAge(a: JobAtWork, b: JobAtWork): number {
  if (a.state !== b.state) return a.state === "needs-you" ? -1 : 1;
  return (a.since ?? 0) - (b.since ?? 0);
}
