import { useMemo } from "react";
import { hiddenKeys, useArchivingAgents } from "../agentArchive";
import { pastTabNamesFor } from "../pastTabNames";
import { withTabFacts, type SidebarAgentRow } from "../sidebarAgents";
import { pinnedAgentTabsOf } from "../sidebarPinnedAgents";
import { sidebarAgentRows } from "../sidebarSeenAgents";
import { useAgentProblems } from "../store/agentProblems";
import { useSavedTabTitles } from "../store/savedTabTitles";
import { DEFAULT_SHOW_PINNED_AGENT_TABS, useSettingsStore } from "../store/settings";
import { useTabForks } from "../store/tabForks";
import { useTerminalTargets } from "../store/terminalTargets";
import { useTerminalTitles } from "../store/terminalTitles";
import type { ProjectInfo } from "../types";

/** Every project's agent rows as the sidebar lists them, by project name: the
 *  sidebar and the board read the same rows. */
export function useAgentsByProject(projects: readonly ProjectInfo[]): Map<string, SidebarAgentRow[]> {
  // Only a project this window has open publishes its tab names; the rest go by
  // the last ones known.
  const terminalTitles = useTerminalTitles((s) => s.byProject);
  const savedTitles = useSavedTabTitles((s) => s.byProject);
  const forks = useTabForks((s) => s.byProject);
  const problems = useAgentProblems((s) => s.byTerminal);
  const terminalTargets = useTerminalTargets((s) => s.byProject);
  const keepPinned = useSettingsStore((s) => s.showPinnedAgentTabs ?? DEFAULT_SHOW_PINNED_AGENT_TABS);
  const archiving = useArchivingAgents((s) => s.hidden);
  // The clamp inside `projectAgentRows` only reads `now` against timestamps that
  // change with `projects`, so pinning it to this memo costs nothing.
  return useMemo(() => {
    const now = Date.now();
    return new Map(
      projects.map((p) => [
        p.name,
        withTabFacts(
          sidebarAgentRows(
            p,
            now,
            terminalTitles[p.name] ?? savedTitles[p.name],
            hiddenKeys(archiving, p.name),
            terminalTitles[p.name] ? undefined : pastTabNamesFor(p.name, p.statusEntries, p.seenEntries),
            { ...pinnedAgentTabsOf(p.name, terminalTargets[p.name], p.tabs), keep: keepPinned },
          ),
          forks[p.name],
          p.scheduledPanes,
          problems,
        ),
      ]),
    );
  }, [projects, terminalTitles, savedTitles, forks, problems, archiving, terminalTargets, keepPinned]);
}
