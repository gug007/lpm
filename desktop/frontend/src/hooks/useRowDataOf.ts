import { useCallback, useMemo } from "react";
import { linksIn } from "../aboutLinks";
import type { RowData, RowStats } from "../sidebarRowDetails";
import { CI_DETAILS, layoutShows, rowStatsWanted, type SidebarRowLayout } from "../sidebarRowLayout";
import { useBranchPr, type BranchPrEntry } from "../store/branchPr";
import { useOriginStatus, type OriginEntry } from "../store/originStatus";
import { useRowPorts } from "../store/rowPorts";
import { useRowStats } from "../store/rowStats";
import { useTodos } from "../store/todoList";
import { ALL_TODOS, todoSections, type Todo } from "../todos";
import type { ProjectInfo } from "../types";

const NO_STATS: Record<string, RowStats> = {};
const NO_CI: Record<string, BranchPrEntry> = {};
const NO_ORIGIN: Record<string, OriginEntry> = {};
const NO_PORTS: Record<string, number[]> = {};
const NO_TODOS: Todo[] = [];

// Each project's open to-dos, in the order the To-dos page lists them: every
// project's list in that order, split by project.
function openByProject(items: Todo[]): Map<string, Todo[]> {
  const out = new Map<string, Todo[]>();
  for (const todo of todoSections(items, ALL_TODOS).flatMap((s) => s.items)) {
    if (!todo.project) continue;
    const list = out.get(todo.project);
    if (list) list.push(todo);
    else out.set(todo.project, [todo]);
  }
  return out;
}

// Everything a project row's details read, by project. A store the layout has
// no use for isn't subscribed to, so its updates don't redraw the sidebar.
export function useRowDataOf(layout: SidebarRowLayout): (project: ProjectInfo) => RowData {
  const wantsStats = rowStatsWanted(layout);
  const wantsCi = layoutShows(layout, ...CI_DETAILS);
  const wantsPorts = layoutShows(layout, "ports");
  const wantsOrigin = layoutShows(layout, "origin", "ahead", "branch", ...CI_DETAILS);
  const stats = useRowStats((s) => (wantsStats ? s.entries : NO_STATS));
  const ci = useBranchPr((s) => (wantsCi ? s.entries : NO_CI));
  const ports = useRowPorts((s) => (wantsPorts ? s.byProject : NO_PORTS));
  const origin = useOriginStatus((s) => (wantsOrigin ? s.entries : NO_ORIGIN));
  const todoItems = useTodos((s) => (layoutShows(layout, "todos") ? s.items : NO_TODOS));
  const todos = useMemo(() => openByProject(todoItems), [todoItems]);
  const wantsLinks = layoutShows(layout, "links");
  return useCallback(
    (project: ProjectInfo) => ({
      stats: stats[project.root],
      ci: ci[project.root],
      origin: origin[project.root],
      ports: ports[project.name],
      todos: todos.get(project.name),
      links: wantsLinks ? linksIn(project.about) : undefined,
    }),
    [stats, ci, ports, origin, todos, wantsLinks],
  );
}
