import { pastTabNamesFor } from "../pastTabNames";
import { pinnedAgentTabsOf } from "../sidebarPinnedAgents";
import { useSavedTabTitles } from "../store/savedTabTitles";
import { useTerminalTargets } from "../store/terminalTargets";
import { knownTabTitles, useTerminalTitles } from "../store/terminalTitles";
import type { ProjectInfo, ProjectTab, StatusEntry } from "../types";
import { isPeerName } from "./markers";

// A connected computer's sidebar lists this one's agents by their tabs' names,
// in tab order, with the pinned tabs among them, and only the computer holding
// the tabs knows those. So its project list carries them.

function tabsOf(project: ProjectInfo): ProjectTab[] {
  const open = useTerminalTargets.getState().byProject[project.name];
  const reporting = new Set([...project.statusEntries, ...(project.seenEntries ?? [])].map((e) => e.paneID));
  if (!open) {
    // Terminals kept over a restart report before their project is opened again.
    const kept = Object.entries(knownTabTitles(project.name) ?? {})
      .filter(([id]) => reporting.has(id))
      .map(([id, title]) => ({ id, key: id, title, cli: "", ended: false, pinned: false }));
    const { tabs } = pinnedAgentTabsOf(project.name, undefined);
    return [...kept, ...tabs.map((t) => ({ ...t, pinned: true }))];
  }
  // Plain shells stay out: one takes the name of each command it runs.
  return open
    .filter((t) => t.agent || reporting.has(t.id))
    .map((t) => ({
      id: t.id,
      key: t.historyKey,
      title: t.label,
      cli: t.agent ?? "",
      ended: t.ended === true,
      pinned: t.pinned === true,
    }));
}

// An agent whose terminal ended with lpm has no tab to be listed under, so its
// status carries the name.
function withPastNames(project: ProjectInfo): ProjectInfo {
  const names = pastTabNamesFor(project.name, project.statusEntries, project.seenEntries);
  if (!names) return project;
  const named = (e: StatusEntry) => (!e.paneID && names[e.key] ? { ...e, tab: names[e.key] } : e);
  return {
    ...project,
    statusEntries: project.statusEntries.map(named),
    seenEntries: project.seenEntries?.map(named),
  };
}

/** This computer's project list as a connected one is answered. */
export function withProjectTabs(projects: ProjectInfo[]): ProjectInfo[] {
  return projects.map((p) => ({ ...withPastNames(p), tabs: tabsOf(p) }));
}

/** Keeps the tab names connected computers sent, for every project not open in
 *  this window, which then names its tabs itself. */
export function rememberProjectTabs(projects: ProjectInfo[]): void {
  const openHere = useTerminalTitles.getState().byProject;
  const { remember } = useSavedTabTitles.getState();
  for (const { name, tabs } of projects) {
    if (!tabs || !isPeerName(name) || name in openHere) continue;
    remember(name, Object.fromEntries(tabs.flatMap((t) => (t.id ? [[t.id, t.title]] : []))));
  }
}
