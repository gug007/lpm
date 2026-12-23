import { displayNameForProjectName } from "./components/ProjectNameDisplay";
import { plural } from "./projectArchive";
import type { ProjectInfo } from "./types";

/** One project by its name, several by how many they are. */
export function projectsText(names: string[], projects: ProjectInfo[]): string {
  return names.length === 1 ? displayNameForProjectName(names[0], projects) : plural(names.length, "project");
}
