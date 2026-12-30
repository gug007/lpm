import { useMemo } from "react";
import { paneIsBusy } from "../agentStatus";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";
import { originalProjectName } from "../projectOriginal";
import { useAppStore } from "../store/app";
import type { ProjectInfo } from "../types";
import { agentTargets, useTerminalTargets, type TerminalTargetInfo } from "../store/terminalTargets";

export interface MemoryTab {
  project: string;
  // The copy the tab is in, by its name; empty for a tab of the project itself.
  copy: string;
  tab: TerminalTargetInfo;
  // Whether its agent is mid-task, stopped on a question included.
  working: boolean;
}

type Place = Pick<MemoryTab, "copy" | "working">;

function placeOf(project: string, tab: string, projectName: string, projects: ProjectInfo[]): Place | null {
  if (originalProjectName(project, projects) !== originalProjectName(projectName, projects)) return null;
  return {
    copy: project === projectName ? "" : displayNameForProjectName(project, projects),
    working: paneIsBusy(projects.find((p) => p.name === project)?.statusEntries ?? [], tab),
  };
}

/** The open tabs whose agent keeps each memory session, by the session's name:
 *  those of the project and of every copy that shares its memory. */
export function useMemoryTabs(projectName: string): ReadonlyMap<string, MemoryTab[]> {
  const byProject = useTerminalTargets((s) => s.byProject);
  const kept = useMemo(
    () =>
      Object.entries(byProject).flatMap(([project, targets]) =>
        agentTargets(targets).flatMap((tab) => (tab.memory ? [{ project, tab, memory: tab.memory }] : [])),
      ),
    [byProject],
  );
  // As text, since `projects` is new at every change of any agent's status.
  const places = useAppStore((s) =>
    JSON.stringify(kept.map(({ project, tab }) => placeOf(project, tab.id, projectName, s.projects))),
  );
  return useMemo(() => {
    const found = new Map<string, MemoryTab[]>();
    (JSON.parse(places) as (Place | null)[]).forEach((place, i) => {
      if (!place) return;
      const { project, tab, memory } = kept[i];
      found.set(memory, [...(found.get(memory) ?? []), { project, tab, ...place }]);
    });
    return found;
  }, [kept, places]);
}
