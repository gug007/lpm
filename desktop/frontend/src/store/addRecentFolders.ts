import { CreateProject } from "../../bridge/commands";
import { toast } from "../notifications/toast";
import { addedMessage } from "../recentFolders";
import { useAppStore } from "./app";
import { adoptedProject, folderBaseName, type AdoptedProject } from "./adoptProject";

export type AddStep = "busy" | "done" | "failed";

// Adds the folders one after another. The project list is held until the last
// one lands, so the first-run screen stays up and shows each row finish; then
// the first project opens and the rest wait in the sidebar.
export async function addRecentFolders(
  paths: string[],
  onStep: (path: string, step: AddStep) => void,
): Promise<void> {
  const store = useAppStore.getState();
  const release = store.holdProjectsRefresh();
  const added: { adopted: AdoptedProject; requested: string }[] = [];
  try {
    for (const path of paths) {
      onStep(path, "busy");
      const requested = folderBaseName(path);
      try {
        added.push({ adopted: adoptedProject(await CreateProject(requested, path), requested), requested });
        onStep(path, "done");
      } catch (err) {
        onStep(path, "failed");
        toast.error(`Couldn't add ${requested}: ${err}`);
      }
    }
  } finally {
    release();
  }
  if (added.length === 0) return;
  await useAppStore.getState().refreshProjects();

  const note = useAppStore.getState().noteAdoption;
  const opened: string[] = [];
  for (const { adopted, requested } of added) {
    const quiet = added.length > 1 ? { ...adopted, services: [] } : adopted;
    if (!(await note(quiet, requested, ""))) opened.push(adopted.name);
  }
  if (added.length > 1) toast.success(addedMessage(added.map((a) => a.adopted.name)));
  if (opened.length) useAppStore.setState({ selected: opened[0], view: "projects" });
}
