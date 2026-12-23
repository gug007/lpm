import type { AgentState } from "./agentStatus";
import { projectAgentRows, type SidebarAgentRow } from "./sidebarAgents";
import { useAppStore } from "./store/app";
import { useTerminalTargets } from "./store/terminalTargets";
import { knownTabTitles, useTerminalTitles } from "./store/terminalTitles";
import { updateTodo, useTodos } from "./store/todos";
import { tabHoldingTodo } from "./todoTab";
import { readTodoTabRef, todoTabClosed, type Todo } from "./todos";

// A run whose agent never got a tab (the project couldn't open it) goes back
// to To do after this long.
const NO_TAB_MS = 2 * 60 * 1000;
// A closed tab isn't taken for a finished run until the run is this old, nor
// does a to-do waiting in one let go before: the tab list can lag the moment a
// tab opened, and is empty while its project restores its tabs.
const CLOSED_GRACE_MS = 15 * 1000;
// A turn is the run's own when it began no earlier than this before the run
// did: a to-do sent to a tab is marked running a moment after it's sent.
const TURN_SLACK_MS = 10 * 1000;
// How long the end of a turn that was under way when the to-do was sent waits
// for the agent to start on the to-do, which it took as its next prompt.
const NEXT_TURN_MS = 20 * 1000;

type TabTurn = Pick<SidebarAgentRow, "state" | "since" | "until">;

// What a tab's turn says about a run. A tab that was open before the to-do was
// sent there may still show the turn before it: one that ended earlier isn't
// the run's unless the agent was seen at work since (a paired computer's clock
// can be behind), nor is a problem that was showing already.
export function runState(turn: TabTurn, runAt: number, now: number, sawWork: boolean): AgentState | null {
  const before = turn.since !== null && turn.since < runAt - TURN_SLACK_MS;
  if (turn.state === "error") return before ? null : "error";
  if (turn.state !== "done") return turn.state;
  const until = turn.until ?? now;
  if (until < runAt) return sawWork ? "done" : null;
  return before && now - until < NEXT_TURN_MS ? null : "done";
}

export interface RunSighting {
  // The agent's state in the to-do's tab, when it reports one for this run.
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
  const state = row ? runState(row, todo.runAt, now, worked.has(todo.id)) : null;
  if (state === "working" || state === "needs-you") worked.add(todo.id);
  return { state, tabOpen: titles ? ref.tab in titles : null, sawWork: worked.has(todo.id) };
}

// The to-dos waiting unsent in the prompt box of a tab that is no longer open.
export function strandedTodos(items: Todo[], openTabs: Record<string, Record<string, string>>): Todo[] {
  return items.filter((t) => t.status === "todo" && todoTabClosed(t.tab, openTabs));
}

// Follows every running to-do's agent from the stores the sidebar reads, and the
// waiting ones whose tab is gone: to the tab that came back in its place after a
// restart, or out of a tab that was closed. Runs are looked at only when
// what it reads has changed; the timer re-reads anyway, since grace periods pass
// with time alone.
export function watchTodoRuns(): () => void {
  const worked = new Set<string>();
  const asked = new Set<string>();
  // When each stranded to-do was first seen so, and those being placed anew.
  const stranded = new Map<string, number>();
  const placing = new Set<string>();
  let inputs: unknown[] = [];
  const check = (force = false) => {
    const { items } = useTodos.getState();
    place(items);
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
  const place = (items: Todo[]) => {
    const gone = strandedTodos(items, useTerminalTitles.getState().byProject);
    for (const id of stranded.keys()) if (!gone.some((t) => t.id === id)) stranded.delete(id);
    const now = Date.now();
    for (const { id } of gone) {
      const since = stranded.get(id) ?? now;
      stranded.set(id, since);
      if (placing.has(id)) continue;
      const tab = tabHoldingTodo(id);
      if (!tab && now - since < CLOSED_GRACE_MS) continue;
      placing.add(id);
      void updateTodo(id, { tab })
        .catch(() => undefined)
        .finally(() => placing.delete(id));
    }
  };
  check();
  const stops = [
    useAppStore.subscribe((s, prev) => s.projects !== prev.projects && check()),
    useTodos.subscribe((s, prev) => s.items !== prev.items && check()),
    useTerminalTitles.subscribe((s, prev) => s.byProject !== prev.byProject && check()),
    useTerminalTargets.subscribe((s, prev) => s.byProject !== prev.byProject && check()),
  ];
  const timer = setInterval(() => check(true), 30 * 1000);
  return () => {
    stops.forEach((stop) => stop());
    clearInterval(timer);
  };
}
