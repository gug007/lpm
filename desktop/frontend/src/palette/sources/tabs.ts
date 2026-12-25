import { AGENT_STATE_LABEL, providerMeta, type AgentState } from "../../agentStatus";
import { tabHomeName } from "../../components/ProjectNameDisplay";
import { projectAgentRows, type SidebarAgentRow } from "../../sidebarAgents";
import type { TerminalTargetInfo } from "../../store/terminalTargets";
import type { ProjectInfo, StatusEntry } from "../../types";
import type { PaletteItem, PaletteTone } from "../types";
import { whereDetail, type Machines } from "./where";

export interface TabSources {
  projects: ProjectInfo[];
  // Every mounted project's tabs (store/terminalTargets.ts).
  targets: Record<string, TerminalTargetInfo[]>;
  // Their names as the tab strips show them (store/terminalTitles.ts).
  titles: Record<string, Record<string, string>>;
  // The Terminals' own agents, filed under GLOBAL_TERMINALS_KEY.
  global: { key: string; entries: StatusEntry[] };
  now: number;
  machines?: Machines;
}

export interface TabActs {
  reveal: (project: string, terminalId: string) => void;
  openProject: (project: string) => void;
}

const TONE: Record<AgentState, PaletteTone | undefined> = {
  "needs-you": "amber",
  error: "red",
  working: "green",
  done: "blue",
  idle: undefined,
};

const URGENCY: Record<AgentState, number> = { "needs-you": 8, error: 6, working: 4, done: 2, idle: 0 };

function stateFields(row: SidebarAgentRow | undefined) {
  if (!row) return {};
  return {
    status: AGENT_STATE_LABEL[row.state],
    tone: TONE[row.state],
    boost: URGENCY[row.state],
    featured: row.state !== "idle",
  };
}

// Every open tab, with what its agent is doing, and the agents of projects
// this window hasn't opened yet, which have no tab here to name. Before
// anything is typed the agents at work, waiting or done show, most urgent first.
export function tabItems(src: TabSources, acts: TabActs): PaletteItem[] {
  const items: PaletteItem[] = [];
  const statuses = new Map<string, StatusEntry[]>(src.projects.map((p) => [p.name, p.statusEntries ?? []]));
  statuses.set(src.global.key, src.global.entries);
  for (const [project, entries] of statuses) {
    const titles = src.titles[project] ?? {};
    const rows = projectAgentRows({ statusEntries: entries }, src.now, titles);
    const byTab = new Map(rows.filter((r) => r.terminalId).map((r) => [r.terminalId as string, r]));
    const home = whereDetail(tabHomeName(project, src.projects), project, src.machines ?? {});
    const targets = src.targets[project] ?? [];
    for (const tab of targets) {
      const row = byTab.get(tab.id);
      byTab.delete(tab.id);
      items.push({
        id: `tab:${project}:${tab.id}`,
        kind: "tab",
        title: titles[tab.id] || tab.label,
        emoji: tab.emoji || undefined,
        detail: home,
        keywords: `${tab.agent ? providerMeta(tab.agent).label : "terminal"} ${row ? row.provider : ""}`,
        ...stateFields(row),
        ...(tab.ended && !row ? { status: "Agent exited" } : {}),
        open: { label: "Show", run: () => acts.reveal(project, tab.id) },
      });
    }
    for (const row of rows) {
      if (row.terminalId && !byTab.has(row.terminalId)) continue;
      items.push({
        id: `agent:${project}:${row.key}`,
        kind: "tab",
        title: row.title,
        detail: home,
        keywords: row.provider,
        ...stateFields(row),
        open: row.terminalId
          ? { label: "Show", run: () => acts.reveal(project, row.terminalId as string) }
          : { label: "Open", run: () => acts.openProject(project) },
      });
    }
  }
  return items;
}
