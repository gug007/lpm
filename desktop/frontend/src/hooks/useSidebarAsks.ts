import { useMemo } from "react";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";
import type { SidebarAgentRow } from "../sidebarAgents";
import { sidebarAsks, sidebarProblems, type SidebarAsk } from "../sidebarAskDock";
import type { ProjectInfo } from "../types";

/** The questions and the problems the project list can scroll out of view. A
 *  pinned project's stay in reach above the list, so they are left out. */
export function useSidebarAsks(
  projects: ProjectInfo[],
  agentsByProject: ReadonlyMap<string, SidebarAgentRow[]>,
  pinned: ReadonlySet<string>,
  onScreen: string | null,
): { asks: SidebarAsk[]; problems: SidebarAsk[] } {
  return useMemo(() => {
    const listed = [
      projects.filter((p) => !pinned.has(p.name)),
      (project: string) => agentsByProject.get(project) ?? [],
      (project: string) => displayNameForProjectName(project, projects),
      onScreen,
    ] as const;
    return { asks: sidebarAsks(...listed), problems: sidebarProblems(...listed) };
  }, [projects, agentsByProject, pinned, onScreen]);
}
