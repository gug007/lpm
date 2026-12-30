import type { LpmCommand, LpmCommandLists } from "../../lpmCommands";
import type { ProjectOption } from "../../projectOptions";
import { originalProjectName } from "../../projectOriginal";
import { useAppStore } from "../../store/app";
import { displayNameForProjectName } from "../ProjectNameDisplay";

// Where a skill can be copied: the Global list, or a project's own.
export type CopyPlace = { scope: "global" } | { scope: "project"; project: string };

/** The other projects with a list of their own, in sidebar order: a copy shares
 *  its original's. */
export function copyProjects(from: string): ProjectOption[] {
  const { projects } = useAppStore.getState();
  const own = originalProjectName(from, projects);
  return projects
    .filter((p) => !p.archived && !p.parentName && p.name !== own)
    .map((p) => ({ value: p.name, label: displayNameForProjectName(p.name, projects) }));
}

/** Every name a list already uses, lowercase, those of skills not made in lpm
 *  included. */
export function namesTaken(lists: LpmCommandLists, scope: CopyPlace["scope"]): ReadonlySet<string> {
  const list = scope === "global" ? lists.global : lists.project;
  return new Set([...(list?.commands ?? []), ...(list?.others ?? [])].map((s) => s.name.toLowerCase()));
}

export const countTaken = (skills: LpmCommand[], taken: ReadonlySet<string> | undefined): number =>
  taken ? skills.filter((c) => taken.has(c.name.toLowerCase())).length : 0;

export const hasCopyPlaces = (lists: LpmCommandLists, from: string): boolean =>
  lists.project !== null || copyProjects(from).length > 0;
