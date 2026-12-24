import { useMemo } from "react";
import type { ProjectInfo } from "../types";
import { useAppStore } from "./app";
import { listedProjects } from "./openedArchive";

/** The projects to offer in a list: one being deleted is out from the start,
 *  while the store keeps it in case it can't be. */
export function shownProjects(projects: ProjectInfo[], removing: ReadonlySet<string>): ProjectInfo[] {
  const listed = listedProjects(projects);
  return removing.size === 0 ? listed : listed.filter((p) => !removing.has(p.name));
}

export function useShownProjects(): ProjectInfo[] {
  const projects = useAppStore((s) => s.projects);
  const removing = useAppStore((s) => s.removingNames);
  return useMemo(() => shownProjects(projects, removing), [projects, removing]);
}
