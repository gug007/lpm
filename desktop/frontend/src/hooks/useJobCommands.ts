import { useCallback } from "react";
import { errorText } from "../errorText";
import { toast } from "../notifications/toast";
import { RunJobNow, SetJobEnabled, SkipJobRun, UnskipJobRun } from "../../bridge/commands";
import type { JobInfo } from "../jobsFormat";
import { targetsOfRow } from "../jobsList";
import { peerLacks } from "../peer/lacks";

export { errorText };

/** Runs a job now, and says whether it started; a refusal (job off, waiting on
 * an answer) is told as a toast. */
export async function startJobRun(project: string, id: string): Promise<boolean> {
  try {
    await RunJobNow(project, id);
    return true;
  } catch (err) {
    toast.error(errorText(err));
    return false;
  }
}

export function runJobNow(project: string, id: string): void {
  void startJobRun(project, id);
}

// Leaves out a job's next run in every project it runs in, or puts it back.
async function skipNextRun(job: JobInfo, skip: boolean): Promise<void> {
  const projects = targetsOfRow(job).filter((name) => !job.archivedTargets?.includes(name));
  try {
    await Promise.all(
      projects.map((project) =>
        skip ? SkipJobRun(project, job.id, job.nextFireAt ?? null) : UnskipJobRun(project, job.id),
      ),
    );
  } catch (err) {
    const older = peerLacks(skip ? "skip_job_run" : "unskip_job_run", err);
    toast.error(older ? "Update lpm on that computer to skip one of its runs." : errorText(err));
  }
}

// Automations row buttons, for one job in one project. They fire-and-forget; a
// rejection (invalid job, gone project) must still reach the user instead of
// dying in a void promise.
export function useJobCommands(refetch: () => Promise<void>) {
  const toggleEnabled = useCallback(
    (project: string, id: string, enabled: boolean) => {
      SetJobEnabled(project, id, enabled)
        .catch((err) => toast.error(errorText(err)))
        .finally(() => void refetch());
    },
    [refetch],
  );
  const skipNext = useCallback(
    (job: JobInfo, skip: boolean) => {
      void skipNextRun(job, skip).then(refetch);
    },
    [refetch],
  );
  return { runNow: runJobNow, toggleEnabled, skipNext };
}
