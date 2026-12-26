import { followersOf } from "./claudeProjectPool";
import { displayNameForProjectName } from "./components/ProjectNameDisplay";
import { plural } from "./projectArchive";
import type { ProjectInfo } from "./types";

/** One project by its name, several by how many they are. */
export function projectsText(names: string[], projects: ProjectInfo[]): string {
  return names.length === 1 ? displayNameForProjectName(names[0], projects) : plural(names.length, "project");
}

/** The same, with the copies that change Claude account along with them. */
export function projectsAndFollowersText(names: string[], projects: ProjectInfo[]): string {
  const chosen = projectsText(names, projects);
  const copies = followersOf(names, projects).length;
  if (copies === 0) return chosen;
  const follow = copies === 1 ? "1 copy that follows" : `the ${copies} copies that follow`;
  return `${chosen} and ${follow} ${names.length > 1 ? "them" : "it"}`;
}
