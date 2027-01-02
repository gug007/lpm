import { useMemo } from "react";
import { useAppStore } from "../store/app";
import { useProjectClaudeTabs } from "../store/projectClaudeTabs";
import { derivePaneStatus } from "./usePaneStatus";

export interface BusyClaudeTabs {
  working: ReadonlySet<string>;
  waiting: ReadonlySet<string>;
}

/** The projects' Claude tabs that are at work or wait for an answer. One of a
 *  project not open in this window goes by what its agent last reported. */
export function useBusyClaudeTabs(projectNames: string[]): BusyClaudeTabs {
  const byProject = useProjectClaudeTabs((s) => s.byProject);
  const projects = useAppStore((s) => s.projects);
  return useMemo(() => {
    const working = new Set<string>();
    const waiting = new Set<string>();
    for (const name of projectNames) {
      const open = byProject[name];
      const reported = open ? null : derivePaneStatus(projects.find((p) => p.name === name)?.statusEntries, 0);
      for (const id of open?.working ?? reported?.running ?? []) working.add(id);
      for (const id of (open ?? reported)?.waiting ?? []) waiting.add(id);
    }
    return { working, waiting };
  }, [projectNames, byProject, projects]);
}
