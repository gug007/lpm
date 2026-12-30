import { displayNameForProjectName } from "./components/ProjectNameDisplay";
import { originalProjectName } from "./projectOriginal";
import { useAppStore } from "./store/app";

// A copy opens the notes of the project it was made from, as the backend does
// (notes_cmds/shared.rs). Going by that name here too, both tabs read one list.
export function useNotesOwner(projectName: string): { owner: string; sharedWith: string } {
  const owner = useAppStore((s) => originalProjectName(projectName, s.projects));
  const sharedWith = useAppStore((s) => (owner === projectName ? "" : displayNameForProjectName(owner, s.projects)));
  return { owner, sharedWith };
}
