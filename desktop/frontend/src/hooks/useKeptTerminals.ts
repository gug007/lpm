import { useEffect, useRef } from "react";
import { useShallow } from "zustand/react/shallow";
import { ListProjectTerminals } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { keptTerminalsFrom } from "../openAgents";
import { isPeerName } from "../peer/markers";
import { useKeptTerminalsStore } from "../store/keptTerminals";
import { useTerminalTargets } from "../store/terminalTargets";
import { collectPersistedTabs, countPersistedTabs, getProjectTerminals } from "../terminals";
import type { ProjectInfo } from "../types";

async function look(project: string): Promise<void> {
  const listing = await ListProjectTerminals(project).catch(() => null);
  if (!Array.isArray(listing)) return;
  const saved = collectPersistedTabs(getProjectTerminals(project).panes);
  useKeptTerminalsStore.getState().set(project, keptTerminalsFrom(listing, saved));
}

/** Keeps the running terminals of the projects not open here current, while
 *  something is `wanted` from them: read once for each with saved tabs, then
 *  again whenever its terminals change. */
export function useKeptTerminals(projects: ProjectInfo[], wanted: boolean): void {
  const unopened = useTerminalTargets(
    useShallow((s) =>
      wanted ? projects.filter((p) => !isPeerName(p.name) && !(p.name in s.byProject)).map((p) => p.name) : [],
    ),
  );
  const names = useRef<ReadonlySet<string>>(new Set());

  useEffect(() => {
    if (!wanted) return;
    return EventsOn("terminals-changed", (project: string) => {
      if (names.current.has(project)) void look(project);
    });
  }, [wanted]);

  useEffect(() => {
    const known = names.current;
    names.current = new Set(unopened);
    for (const name of names.current) {
      if (known.has(name)) continue;
      if (countPersistedTabs(getProjectTerminals(name).panes) > 0) void look(name);
    }
  }, [unopened]);
}
