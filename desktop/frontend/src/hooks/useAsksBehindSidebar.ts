import { useMemo } from "react";
import { hiddenKeys, useArchivingAgents } from "../agentArchive";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";
import { sidebarAsks, type SidebarAsk } from "../sidebarAskDock";
import { sidebarAgentRows } from "../sidebarSeenAgents";
import { useAppStore } from "../store/app";
import { useGlobalAgentStatus } from "../store/globalAgentStatus";
import { useSavedTabTitles } from "../store/savedTabTitles";
import { useTerminalTitles } from "../store/terminalTitles";
import { GLOBAL_TERMINALS_KEY, GLOBAL_TERMINALS_LABEL } from "../terminals";
import { useAgentsByProject } from "./useAgentsByProject";

/** Every agent waiting on the user but the ones on screen, longest wait first:
 *  what the sidebar would show were it open, its Terminals row included. */
export function useAsksBehindSidebar(): SidebarAsk[] {
  const projects = useAppStore((s) => s.projects);
  const agentsByProject = useAgentsByProject(projects);
  const terminalEntries = useGlobalAgentStatus((s) => s.entries);
  const terminalSeen = useGlobalAgentStatus((s) => s.seen);
  const liveTitles = useTerminalTitles((s) => s.byProject[GLOBAL_TERMINALS_KEY]);
  const savedTitles = useSavedTabTitles((s) => s.byProject[GLOBAL_TERMINALS_KEY]);
  const onScreen = useTerminalTitles((s) => s.onScreenByProject);
  const archiving = useArchivingAgents((s) => s.hidden);
  return useMemo(() => {
    const terminalAgents = sidebarAgentRows(
      { statusEntries: terminalEntries, seenEntries: terminalSeen },
      Date.now(),
      liveTitles ?? savedTitles,
      hiddenKeys(archiving, GLOBAL_TERMINALS_KEY),
    );
    return sidebarAsks(
      [...projects, { name: GLOBAL_TERMINALS_KEY }],
      (name) => (name === GLOBAL_TERMINALS_KEY ? terminalAgents : agentsByProject.get(name) ?? []),
      (name) => (name === GLOBAL_TERMINALS_KEY ? GLOBAL_TERMINALS_LABEL : displayNameForProjectName(name, projects)),
      null,
    ).filter(({ project, agent }) => agent.terminalId === null || onScreen[project] !== agent.terminalId);
  }, [projects, agentsByProject, terminalEntries, terminalSeen, liveTitles, savedTitles, onScreen, archiving]);
}
