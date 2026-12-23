import { useCallback, useMemo } from "react";
import { linksIn } from "../aboutLinks";
import { openAgentsOf, type KeptTerminal } from "../openAgents";
import type { RowData, RowStats } from "../sidebarRowDetails";
import { rowDataWants, type SidebarRowLayout } from "../sidebarRowLayout";
import { useBranchPr, type BranchPrEntry } from "../store/branchPr";
import { useEndedTerminals } from "../store/endedTerminals";
import { useKeptTerminalsStore } from "../store/keptTerminals";
import { useOriginStatus, type OriginEntry } from "../store/originStatus";
import { useRowPorts } from "../store/rowPorts";
import { useRowStats } from "../store/rowStats";
import { useTerminalTargets, type TerminalTargetInfo } from "../store/terminalTargets";
import { useTodos } from "../store/todoList";
import { ALL_TODOS, todoSections, type Todo } from "../todos";
import type { ProjectInfo } from "../types";

const NO_STATS: Record<string, RowStats> = {};
const NO_CI: Record<string, BranchPrEntry> = {};
const NO_ORIGIN: Record<string, OriginEntry> = {};
const NO_PORTS: Record<string, number[]> = {};
const NO_TODOS: Todo[] = [];
const NO_TARGETS: Record<string, TerminalTargetInfo[]> = {};
const NO_KEPT: Record<string, KeptTerminal[]> = {};
const NO_ENDED: Record<string, number | null> = {};

const OPEN_BY_PROJECT = new WeakMap<Todo[], Map<string, Todo[]>>();

// Each project's open to-dos, in the order the To-dos page lists them: every
// project's list in that order, split by project. Worked out once per list, as
// every board card asks for its own project's.
function openByProject(items: Todo[]): Map<string, Todo[]> {
  const known = OPEN_BY_PROJECT.get(items);
  if (known) return known;
  const out = new Map<string, Todo[]>();
  for (const todo of todoSections(items, ALL_TODOS).flatMap((s) => s.items)) {
    if (!todo.project) continue;
    const list = out.get(todo.project);
    if (list) list.push(todo);
    else out.set(todo.project, [todo]);
  }
  OPEN_BY_PROJECT.set(items, out);
  return out;
}

// Everything a project row's details read, by project. A store the layout has
// no use for isn't subscribed to, so its updates don't redraw the sidebar.
export function useRowDataOf(layout: SidebarRowLayout): (project: ProjectInfo) => RowData {
  const wants = rowDataWants(layout);
  const stats = useRowStats((s) => (wants.stats ? s.entries : NO_STATS));
  const ci = useBranchPr((s) => (wants.ci ? s.entries : NO_CI));
  const ports = useRowPorts((s) => (wants.ports ? s.byProject : NO_PORTS));
  const origin = useOriginStatus((s) => (wants.origin ? s.entries : NO_ORIGIN));
  const todoItems = useTodos((s) => (wants.todos ? s.items : NO_TODOS));
  const todos = openByProject(todoItems);
  const targets = useTerminalTargets((s) => (wants.agents ? s.byProject : NO_TARGETS));
  const kept = useKeptTerminalsStore((s) => (wants.agents ? s.byProject : NO_KEPT));
  const ended = useEndedTerminals((s) => (wants.agents ? s.ended : NO_ENDED));
  const { links: wantsLinks, agents: wantsAgents } = wants;
  return useCallback(
    (project: ProjectInfo) => ({
      stats: stats[project.root],
      ci: ci[project.root],
      origin: origin[project.root],
      ports: ports[project.name],
      todos: todos.get(project.name),
      links: wantsLinks ? linksIn(project.about) : undefined,
      agents: wantsAgents ? openAgentsOf(project, targets[project.name], kept[project.name], ended) : undefined,
    }),
    [stats, ci, ports, origin, todos, wantsLinks, wantsAgents, targets, kept, ended],
  );
}

// One project's row data, read on its own, so a board card redraws only when
// its own project's details change. A card has no count of open agents.
export function useRowDataFor(project: ProjectInfo | undefined, layout: SidebarRowLayout): RowData {
  const root = project?.root ?? "";
  const name = project?.name ?? "";
  const wants = useMemo(() => rowDataWants(layout), [layout]);
  const stats = useRowStats((s) => (wants.stats ? s.entries[root] : undefined));
  const ci = useBranchPr((s) => (wants.ci ? s.entries[root] : undefined));
  const ports = useRowPorts((s) => (wants.ports ? s.byProject[name] : undefined));
  const origin = useOriginStatus((s) => (wants.origin ? s.entries[root] : undefined));
  const todos = useTodos((s) => (wants.todos ? openByProject(s.items).get(name) : undefined));
  const about = project?.about;
  const links = useMemo(() => (wants.links ? linksIn(about) : undefined), [wants.links, about]);
  return useMemo(() => ({ stats, ci, origin, ports, todos, links }), [stats, ci, origin, ports, todos, links]);
}
