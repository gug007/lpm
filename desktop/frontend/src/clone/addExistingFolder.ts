import { stripMarker } from "../peer/markers";
import { useAppStore } from "../store/app";

// Adopts the folder a clone would have landed in, on the computer the clone
// dialog is for, and closes the dialog once it's a project.
export async function addExistingFolder(path: string): Promise<void> {
  const store = useAppStore.getState();
  if (store.addProjectTarget) {
    await store.createRemoteProjectFromFolder(stripMarker(path));
    if (!useAppStore.getState().addProjectTarget) useAppStore.setState({ cloneModalOpen: false });
    return;
  }
  const adopted = await store.addLocalFolder(path);
  if (adopted) useAppStore.setState({ selected: adopted.name, view: "projects", cloneModalOpen: false });
}
