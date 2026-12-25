import { useCallback, useState } from "react";
import { StopJobRun } from "../../bridge/commands";
import { liveRunsOf, stopKey, withStops } from "../jobLiveRuns";
import { targetsOfRow } from "../jobsList";
import type { JobInfo } from "../jobsFormat";
import { toast } from "../notifications/toast";
import { errorText } from "./useJobCommands";

// Stopping an automation's runs. A stop shows the moment it's pressed: the
// job's own computer says so too, but an older lpm there never does.
export function useJobStops() {
  const [asked, setAsked] = useState<ReadonlyMap<string, number>>(new Map());

  // In one project, or in every project the job runs in.
  const stop = useCallback((job: JobInfo, only?: string) => {
    const runs = liveRunsOf(job) ?? [];
    for (const project of only === undefined ? targetsOfRow(job) : [only]) {
      const key = stopKey(project, job.id);
      const run = runs.find((r) => r.project === project);
      if (run) setAsked((prev) => new Map(prev).set(key, run.since ?? 0));
      StopJobRun(project, job.id).catch((err) => {
        setAsked((prev) => {
          const next = new Map(prev);
          next.delete(key);
          return next;
        });
        toast.error(errorText(err));
      });
    }
  }, []);

  const mark = useCallback(<T extends JobInfo>(job: T) => withStops(job, asked), [asked]);
  return { stop, mark };
}
