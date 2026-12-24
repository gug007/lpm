import { quitTabs } from "./sidebarPinnedAgents";
import { detectAICLI } from "./slashCommands";
import type { TerminalTargetInfo } from "./store/terminalTargets";
import type { PersistedTab } from "./terminals";
import type { ProjectInfo } from "./types";

/** A tab whose agent is running, at work or not. */
export interface OpenAgent {
  terminalId: string;
  title: string;
  pinned: boolean;
  /** Has said what it is doing, so with nothing to say it is idle. */
  reports: boolean;
  /** Has something scheduled that closing it would end. */
  scheduled: boolean;
}

/** A running terminal of a project not open in this window. */
export interface KeptTerminal extends Omit<OpenAgent, "scheduled"> {
  /** Runs an agent, as far as its tab says. */
  agent: boolean;
  /** Its agent quit, though its last status may still be listed. */
  ended: boolean;
}

interface ListedTerminal {
  id: string;
  /** Its id when nothing here named it. */
  label: string;
  cli: string;
  pinned?: boolean;
  agentEnded?: boolean;
}

/** The terminals whose agents a project's statuses speak for. */
export const reportingPanes = (project: Pick<ProjectInfo, "statusEntries" | "seenEntries">): Set<string | undefined> =>
  new Set([...(project.statusEntries ?? []), ...(project.seenEntries ?? [])].map((e) => e.paneID));

const savedAgent = (tab: PersistedTab | undefined): boolean =>
  !!tab && !!(detectAICLI(tab.startCmd) ?? detectAICLI(tab.resumeCmd));

/** `list_project_terminals`' answer for a project no view here holds. Its tabs
 *  are named by the window that has them open, else by the ones it saved. */
export function keptTerminalsFrom(listing: readonly ListedTerminal[], saved: readonly PersistedTab[]): KeptTerminal[] {
  const byId = new Map(saved.flatMap((t) => (t.keptId ? [[t.keptId, t] as const] : [])));
  return listing.map((t) => {
    const tab = byId.get(t.id);
    const named = t.label !== t.id ? t.label : "";
    const ended = t.agentEnded === true || tab?.agentEnded === true;
    return {
      terminalId: t.id,
      title: named || tab?.sessionTitle || tab?.label || "",
      pinned: t.pinned === true || tab?.pinned === true,
      agent: !ended && (!!t.cli || savedAgent(tab)),
      ended,
      reports: tab?.agentReports === true,
    };
  });
}

/** Every tab of a project whose agent is running, in tab order: from its open
 *  tabs (`targets`), else those its own computer listed, else its running
 *  terminals (`kept`). An agent typed into a shell counts once it reports. */
export function openAgentsOf(
  project: Pick<ProjectInfo, "statusEntries" | "seenEntries" | "scheduledPanes" | "tabs">,
  targets: readonly TerminalTargetInfo[] | undefined,
  kept: readonly KeptTerminal[] | undefined,
  exited: Record<string, unknown>,
): OpenAgent[] {
  const reporting = reportingPanes(project);
  const heard = new Set(project.tabs?.flatMap((t) => (t.reports ? [t.id] : [])));
  const wakes = new Set(project.scheduledPanes);
  const said = (id: string, reported?: boolean) => ({
    reports: reported === true || reporting.has(id) || heard.has(id),
    scheduled: wakes.has(id),
  });
  if (targets) {
    const quit = quitTabs(project.tabs);
    return targets
      .filter((t) => (t.agent || reporting.has(t.id)) && !t.ended && !quit.has(t.id) && !(t.id in exited))
      .map((t) => ({ terminalId: t.id, title: t.label, pinned: t.pinned === true, ...said(t.id, t.reports) }));
  }
  if (project.tabs) {
    return project.tabs.flatMap((t) =>
      t.id && !t.ended ? [{ terminalId: t.id, title: t.title, pinned: t.pinned, ...said(t.id) }] : [],
    );
  }
  return (kept ?? [])
    .filter((t) => !t.ended && (t.agent || reporting.has(t.terminalId)))
    .map((t) => ({ terminalId: t.terminalId, title: t.title, pinned: t.pinned, ...said(t.terminalId, t.reports) }));
}
