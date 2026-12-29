/** The project each copy (a duplicate or a worktree) was made from, by name. */
export type Copies = Record<string, string>;

/** The row that adds up every project no longer in lpm. */
export const REMOVED_PROJECTS = "Removed projects";

// How agent_usage_removed.rs keys the usage of a project that was removed.
const REMOVED_PREFIX = `${REMOVED_PROJECTS}/`;

/** A removed project's name, or null for one that is still in lpm. */
export function removedName(project: string): string | null {
  return project.startsWith(REMOVED_PREFIX) ? project.slice(REMOVED_PREFIX.length) : null;
}

/** The row a project's usage is added to: a copy's is its original's. */
export function groupOf(project: string, copies: Copies = {}): string {
  return removedName(project) === null ? (copies[project] ?? project) : REMOVED_PROJECTS;
}

/** Whether `project` counts toward `key`: a row, or one copy on its own. */
export function countsToward(key: string, project: string, copies: Copies = {}): boolean {
  return project === key || groupOf(project, copies) === key;
}

/** How many projects these are: a copy is part of its original. */
export function countProjects(projects: string[], copies: Copies = {}): number {
  return new Set(projects.map((project) => copies[project] ?? project)).size;
}
