import { useAppStore } from "../store/app";
import type { SpawnTask } from "../types";

export interface RemoteRunTask {
  project: string;
  task?: SpawnTask | null;
  select?: boolean;
  request?: number;
}

/** Runs a task Rust was given for a project: by the CLI, a phone, or an automation. */
export async function runRemoteTask({ project, task, select, request }: RemoteRunTask): Promise<void> {
  if (!project || !task) return;
  const known = () => useAppStore.getState().projects.some((p) => p.name === project);
  // A copy made a moment ago. A list read before it was there would unmount it,
  // and its task would wait for a click.
  if (!known()) await useAppStore.getState().refreshProjects();
  const store = useAppStore.getState();
  // Shown, its detail mounts and the queued task starts by itself.
  if (select) store.selectProject(project);
  store.queueSpawnTask(project, request !== undefined && task.kind !== "fork" ? { ...task, request } : task);
}
