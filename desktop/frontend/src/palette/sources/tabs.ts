import { AGENT_STATE_LABEL, providerMeta } from "../../agentStatus";
import { tabHomeName } from "../../components/ProjectNameDisplay";
import { projectAgentRows, withTabFacts } from "../../sidebarAgents";
import type { AgentProblem } from "../../store/agentProblems";
import type { TerminalTargetInfo } from "../../store/terminalTargets";
import type { ProjectInfo, StatusEntry } from "../../types";
import type { PaletteItem } from "../types";
import { agentStateFields } from "./agentState";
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
  // The tab the user is in.
  current?: string | null;
  problems?: Readonly<Record<string, AgentProblem>>;
  machines?: Machines;
}

export interface TabActs {
  reveal: (project: string, terminalId: string) => void;
  openProject: (project: string) => void;
}

// Behind every other tab: going where you already are gets you nothing.
const HERE: Partial<PaletteItem> = { status: "This tab", statusTone: "muted", boost: -1 };

// Every open tab, with what its agent is doing, and the agents of projects
// this window hasn't opened yet, which have no tab here to name. Before
// anything is typed the agents at work, waiting or done show, most urgent first
// and the longest waiting before the rest.
export function tabItems(src: TabSources, acts: TabActs): PaletteItem[] {
  const items: PaletteItem[] = [];
  const statuses = new Map<string, StatusEntry[]>(src.projects.map((p) => [p.name, p.statusEntries ?? []]));
  statuses.set(src.global.key, src.global.entries);
  for (const [project, entries] of statuses) {
    const titles = src.titles[project] ?? {};
    const rows = withTabFacts(
      projectAgentRows({ statusEntries: entries }, src.now, titles),
      undefined,
      undefined,
      src.problems,
    );
    const byTab = new Map(rows.filter((r) => r.terminalId).map((r) => [r.terminalId as string, r]));
    const home = whereDetail(tabHomeName(project, src.projects), project, src.machines ?? {});
    const targets = src.targets[project] ?? [];
    for (const tab of targets) {
      const row = byTab.get(tab.id);
      byTab.delete(tab.id);
      const here = tab.id === src.current;
      const agent = tab.agent ? providerMeta(tab.agent).label : "terminal";
      const said = here && row ? AGENT_STATE_LABEL[row.state] : "";
      const keywords = [agent, row?.provider, said].filter(Boolean).join(" ");
      items.push({
        id: `tab:${project}:${tab.id}`,
        kind: "tab",
        title: titles[tab.id] || tab.label,
        emoji: tab.emoji || undefined,
        detail: home,
        ...agentStateFields(row, src.now),
        ...(tab.ended && !row ? { status: "Agent exited" } : {}),
        ...(here ? HERE : {}),
        keywords,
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
        ...agentStateFields(row, src.now),
        open: row.terminalId
          ? { label: "Show", run: () => acts.reveal(project, row.terminalId as string) }
          : { label: "Open", run: () => acts.openProject(project) },
      });
    }
  }
  return items;
}
