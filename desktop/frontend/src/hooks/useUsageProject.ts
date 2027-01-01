import { useMemo } from "react";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";
import { peerSlugOf } from "../peer/markers";
import { useAppStore } from "../store/app";
import type { ProjectInfo } from "../types";

export interface UsageProject {
  project: ProjectInfo;
  label: string;
}

/** The project on screen, while the Usage window shows the computer it's on
 *  (`host`, null for this one). An SSH project runs on the far side's logins. */
export function useUsageProject(host: string | null): UsageProject | null {
  const selected = useAppStore((s) => s.selected);
  const projects = useAppStore((s) => s.projects);
  return useMemo(() => {
    const project = projects.find((p) => p.name === selected && !p.isRemote);
    if (!project || peerSlugOf(project.name) !== host) return null;
    return { project, label: displayNameForProjectName(project.name, projects) };
  }, [selected, projects, host]);
}
