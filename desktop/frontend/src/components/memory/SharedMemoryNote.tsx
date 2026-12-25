import { sharedMemoryNote } from "../../memorySharing";
import { useShownProjects } from "../../store/shownProjects";

// In the dialog that deletes a memory session: who else loses it.
export function SharedMemoryNote({ projectName }: { projectName: string }) {
  const note = sharedMemoryNote(projectName, useShownProjects());
  return note && <p className="mt-2 text-[var(--text-primary)]">{note}</p>;
}
