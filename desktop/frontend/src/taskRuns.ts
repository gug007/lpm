import { resolveRunnableAction } from "./actionTree";
import { actionFromConfig } from "./queuedAction";
import { useAppStore } from "./store/app";
import type { ActionInfo, SpawnTask } from "./types";

export type TaskRuns = Pick<ActionInfo, "cmd" | "type"> & { label?: string };

// What a queued task runs in `project`, before it runs. Null for a fork, and for
// an action the project doesn't have.
export async function taskRuns(project: string, task: SpawnTask): Promise<TaskRuns | null> {
  if (task.kind === "fork") return null;
  if (task.kind === "command") return { cmd: task.command, type: "terminal" };
  const listed = useAppStore.getState().projects.find((p) => p.name === project)?.actions ?? [];
  return resolveRunnableAction(listed, task.actionName) ?? (await actionFromConfig(project, task.actionName));
}

export const runsName = (runs: TaskRuns) => (runs.label ? `"${runs.label.replace(/\s+/g, " ")}"` : "the command");
