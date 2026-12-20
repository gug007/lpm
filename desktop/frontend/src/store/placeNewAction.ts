import { buildActionsModel } from "../actionsLayoutModel";
import { moveToEnd } from "../components/actionsDndLayout";
import { useAppStore } from "./app";

/** Puts an action the wizard just created last in its row or zone. */
export async function placeNewActionLast(projectName: string, key: string): Promise<void> {
  const app = useAppStore.getState();
  await app.refreshProjects();
  const project = useAppStore.getState().projects.find((p) => p.name === projectName);
  if (!project?.actions) return;
  const before = buildActionsModel(project.actions, project.zones ?? []).layout;
  const next = moveToEnd(before, key);
  if (next) await app.reorderActions(projectName, next, before);
}
