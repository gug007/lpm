import type { AgentState } from "./agentStatus";
import { projectAgentRows } from "./sidebarAgents";
import { useAppStore } from "./store/app";
import { knownTabTitles, useTerminalTitles } from "./store/terminalTitles";
import { updateTodo, useTodos } from "./store/todos";
import { readTodoTabRef, type Todo } from "./todos";

// A run whose agent never got a tab (the project couldn't open it) goes back
// to To do after this long.
const NO_TAB_MS = 2 * 60 * 1000;
// A closed tab isn't taken for a finished run until the run is this old: the
// tab list can lag the moment it opened.
const CLOSED_GRACE_MS = 15 * 1000;

export interface RunSighting {
  // The agent's state in the to-do's tab, when it reports one.
  state: AgentState | null;
  // Whether that tab is still open; null when nothing says.
  tabOpen: boolean | null;
  // Whether the agent was seen at work in this run.
  sawWork: boolean;
}

// What a running to-do should become: Needs your review once its agent
// finished its turn (or its tab was closed), To do when it never started.
export function runVerdict(todo: Todo, seen: RunSighting | null, now: number): "review" | "todo" | null {
  if (todo.status !== "running") return null;
  if (!seen) return now - todo.runAt > NO_TAB_MS ? "todo" : null;
  const { state, tabOpen, sawWork } = seen;
  if (state === "done" || state === "error") return "review";
  if (state === "idle" && sawWork) return "review";
  if (state === null && tabOpen === false && now - todo.runAt > CLOSED_GRACE_MS) return "review";
  return null;
}

function sighting(todo: Todo, worked: Set<string>, now: number): RunSighting | null {
  const ref = readTodoTabRef(todo.tab);
  if (!ref) return null;
  const project = useAppStore.getState().projects.find((p) => p.name === ref.project);
  const titles = knownTabTitles(ref.project);
  const row = project ? projectAgentRows(project, now, titles ?? {}).find((r) => r.terminalId === ref.tab) : undefined;
  const state = row?.state ?? null;
  if (state === "working" || state === "needs-you") worked.add(todo.id);
  return { state, tabOpen: titles ? ref.tab in titles : null, sawWork: worked.has(todo.id) };
}

// Follows every running to-do's agent from the stores the sidebar reads. Does
// nothing while no to-do runs, or while what it reads hasn't changed; the
// timer re-reads anyway, since a run's grace periods pass with time alone.
export function watchTodoRuns(): () => void {
  const worked = new Set<string>();
  const asked = new Set<string>();
  let inputs: unknown[] = [];
  const check = (force = false) => {
    const { items } = useTodos.getState();
    const running = items.filter((t) => t.status === "running");
    const live = new Set(running.map((t) => t.id));
    for (const set of [worked, asked]) for (const id of set) if (!live.has(id)) set.delete(id);
    if (running.length === 0) return;
    const { projects } = useAppStore.getState();
    const titles = useTerminalTitles.getState().byProject;
    if (!force && items === inputs[0] && projects === inputs[1] && titles === inputs[2]) return;
    inputs = [items, projects, titles];
    const now = Date.now();
    for (const todo of running) {
      const verdict = runVerdict(todo, sighting(todo, worked, now), now);
      if (!verdict || asked.has(todo.id)) continue;
      asked.add(todo.id);
      void updateTodo(todo.id, { status: verdict }).catch(() => asked.delete(todo.id));
    }
  };
  check();
  const stops = [
    useAppStore.subscribe((s, prev) => s.projects !== prev.projects && check()),
    useTodos.subscribe((s, prev) => s.items !== prev.items && check()),
    useTerminalTitles.subscribe((s, prev) => s.byProject !== prev.byProject && check()),
  ];
  const timer = setInterval(() => check(true), 30 * 1000);
  return () => {
    stops.forEach((stop) => stop());
    clearInterval(timer);
  };
}
