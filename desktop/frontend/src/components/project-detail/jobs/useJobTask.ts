import { jobTask, type JobTask } from "../../../jobTask";
import type { JobInfo } from "../../../jobsFormat";
import { useAppStore } from "../../../store/app";
import { useJobDefaultAgent } from "./useJobDefaultAgent";
import { useJobHost } from "./useJobHost";

/** What `job` does, by the names of the computer and project it runs in. */
export function useJobTask(project: string, job: JobInfo): JobTask | null {
  const actions = useAppStore((s) => s.projects.find((p) => p.name === project)?.actions);
  const machine = useJobHost(true, { project, job }, undefined);
  const byDefault = job.runKind === "prompt" && !job.agent;
  const defaultAgent = useJobDefaultAgent(byDefault, machine, (job.machines ?? []).map((m) => m.id));
  return jobTask(
    job,
    byDefault ? defaultAgent : null,
    (name) => actions?.find((action) => action.name === name)?.label || name,
  );
}
