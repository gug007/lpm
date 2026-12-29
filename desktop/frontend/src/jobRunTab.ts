import { useAppStore } from "./store/app";
import type { SpawnTask } from "./types";

/** Opens the tab a run's conversation goes on in, as the backend names it. */
export function openRunTab(tab: unknown): void {
  const { project, task } = tab as { project: string; task: SpawnTask };
  const store = useAppStore.getState();
  store.selectProject(project);
  store.queueSpawnTask(project, task);
}
