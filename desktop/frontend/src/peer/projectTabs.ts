import { savedTabSession } from "../boardCardSession";
import { reportingPanes } from "../openAgents";
import { pastTabNamesFor } from "../pastTabNames";
import { pinnedAgentTabsOf } from "../sidebarPinnedAgents";
import { useKeptTerminalsStore } from "../store/keptTerminals";
import { useSavedTabTitles } from "../store/savedTabTitles";
import { useTabForks } from "../store/tabForks";
import { useTerminalTargets } from "../store/terminalTargets";
import { knownTabTitles, useTerminalTitles } from "../store/terminalTitles";
import type { ProjectInfo, ProjectTab, StatusEntry } from "../types";
import { isPeerName } from "./markers";

// A connected computer's sidebar lists this one's agents by their tabs' names,
// in tab order, with the pinned tabs among them, and only the computer holding
// the tabs knows those. So its project list carries them.

function tabsOf(project: ProjectInfo): ProjectTab[] {
  const forks = useTabForks.getState().byProject[project.name];
  return listedTabs(project).map((t) => (t.id && forks?.[t.id] ? { ...t, fork: forks[t.id] } : t));
}

function listedTabs(project: ProjectInfo): ProjectTab[] {
  const open = useTerminalTargets.getState().byProject[project.name];
  const reporting = reportingPanes(project);
  if (!open) {
    // Terminals kept over a restart report before their project is opened again,
    // and an idle agent's is known to run without a report.
    const running = new Map(useKeptTerminalsStore.getState().byProject[project.name]?.map((t) => [t.terminalId, t]));
    const titles = new Map(Object.entries(knownTabTitles(project.name) ?? {}));
    for (const [id, t] of running) if (!titles.has(id)) titles.set(id, t.title);
    const kept = [...titles]
      .filter(([id]) => reporting.has(id) || running.get(id)?.agent)
      .map(([id, title]) => ({
        id,
        key: id,
        title,
        cli: "",
        ended: running.get(id)?.ended === true,
        pinned: running.get(id)?.pinned === true,
        reports: running.get(id)?.reports === true,
        session: savedTabSession(project.name, id),
      }));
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
      reports: t.reports === true,
      session: t.chat ?? null,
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
    useTabForks
      .getState()
      .setProjectForks(name, Object.fromEntries(tabs.flatMap((t) => (t.id && t.fork ? [[t.id, t.fork]] : []))));
  }
}
