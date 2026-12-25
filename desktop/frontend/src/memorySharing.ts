import { displayNameForProjectName } from "./components/ProjectNameDisplay";
import type { ProjectInfo } from "./types";

// Copies have no memory of their own: an original and all its copies share one.
// Says who else loses a session deleted from this project's list, or null when
// nobody does.
export function sharedMemoryNote(projectName: string, projects: ProjectInfo[]): string | null {
  const self = projects.find((p) => p.name === projectName);
  if (!self) return null;
  const original = self.parentName || self.name;
  const isCopy = original !== projectName;
  const others = projects
    .filter((p) => p.parentName === original && p.name !== projectName)
    .map((p) => displayNameForProjectName(p.name, projects));
  const named = isCopy ? [displayNameForProjectName(original, projects), ...others] : others;
  if (named.length === 0) return null;
  if (named.length === 1) return `${named[0]} shares this memory, so it goes from there too.`;
  const who =
    named.length === 2
      ? named.join(" and ")
      : isCopy
        ? `${named[0]} and its ${others.length} other copies`
        : `${displayNameForProjectName(original, projects)}'s ${others.length} copies`;
  return `${who} share this memory, so it goes from them too.`;
}
