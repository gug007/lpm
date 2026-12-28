import type { ProjectInfo } from "./types";
import { ignoredText, onlyHereText, stashText, type UnsavedWork } from "./unsavedWork";
import { count } from "./count";

export interface RemovalGroups {
  // Copies and worktrees: their folder goes with them.
  deleted: ProjectInfo[];
  // Originals: only the lpm entry goes; the folder stays on disk.
  kept: ProjectInfo[];
}

export function partitionRemoval(projects: ProjectInfo[]): RemovalGroups {
  return {
    deleted: projects.filter((p) => p.parentName),
    kept: projects.filter((p) => !p.parentName),
  };
}

/** "Delete" only when a folder goes from disk. */
export const removalVerb = ({ deleted }: RemovalGroups): "Delete" | "Remove" => (deleted.length > 0 ? "Delete" : "Remove");

const removalTotal = ({ deleted, kept }: RemovalGroups) => deleted.length + kept.length;

export function removalTitle(groups: RemovalGroups): string {
  if (removalTotal(groups) === 0) return "Nothing is ticked";
  const projects = count(removalTotal(groups), "project", "projects");
  return groups.deleted.length > 0 ? `Delete ${projects}?` : `Remove ${projects} from lpm?`;
}

export function removalSummary({ deleted, kept }: RemovalGroups): string {
  if (deleted.length === 0) {
    if (kept.length === 0) return "Every project stays as it is.";
    if (kept.length === 1) return "Its folder stays on disk.";
    return kept.length === 2 ? "Both folders stay on disk." : `All ${kept.length} folders stay on disk.`;
  }
  const parts = [`${count(deleted.length, "folder", "folders")} ${deleted.length === 1 ? "is" : "are"} deleted from disk.`];
  if (kept.length > 0) {
    parts.push(
      kept.length === 1
        ? "1 entry leaves lpm and keeps its folder."
        : `${kept.length} entries leave lpm and keep their folders.`,
    );
  }
  return parts.join(" ");
}

export const removalConfirmPhrase = (groups: RemovalGroups) => `${removalVerb(groups).toLowerCase()} ${removalTotal(groups)}`;

// Short labels for a row: what deleting this copy throws away.
export function unsavedWorkPills(work: UnsavedWork): string[] {
  const pills: string[] = [];
  const uncommitted = work.changed + work.untracked;
  if (uncommitted > 0) pills.push(count(uncommitted, "uncommitted file", "uncommitted files"));
  const ignored = ignoredText(work);
  if (ignored) pills.push(ignored);
  const stashes = stashText(work);
  if (stashes) pills.push(stashes);
  const onlyHere = onlyHereText(work);
  if (onlyHere) pills.push(onlyHere);
  if (work.unpushed > 0) {
    pills.push(
      work.base
        ? `${count(work.unpushed, "commit", "commits")} not on ${work.base}`
        : count(work.unpushed, "unpushed commit", "unpushed commits"),
    );
  }
  return pills;
}

// What deleting a folder but not its projects does.
export function folderKeepText(projects: number): string {
  if (projects === 0) return "It's empty. Nothing on disk changes.";
  const moves =
    projects === 1 ? "Its 1 project moves" : `Its ${projects} projects move`;
  return `${moves} out of the folder. Nothing on disk changes.`;
}

export const deleteWithProjectsLabel = (projects: number) =>
  `Delete folder and its ${count(projects, "project", "projects")}…`;
