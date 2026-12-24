import { useMemo } from "react";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";
import type { SidebarAgentRow } from "../sidebarAgents";
import { sidebarAsks, type SidebarAsk } from "../sidebarAskDock";
import type { ProjectInfo } from "../types";

/** The questions the project list can scroll out of view. A pinned project's
 *  stay in reach above the list, so they are left out. */
export function useSidebarAsks(
  projects: ProjectInfo[],
  agentsByProject: ReadonlyMap<string, SidebarAgentRow[]>,
  pinned: ReadonlySet<string>,
  onScreen: string | null,
): SidebarAsk[] {
  return useMemo(
    () =>
      sidebarAsks(
        projects.filter((p) => !pinned.has(p.name)),
        (project) => agentsByProject.get(project) ?? [],
        (project) => displayNameForProjectName(project, projects),
        onScreen,
      ),
    [projects, agentsByProject, pinned, onScreen],
  );
}
