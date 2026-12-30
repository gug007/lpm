import type { AgentState } from "./agentStatus";
import { projectAgentRows, type SidebarAgentRow } from "./sidebarAgents";
import { useAppStore } from "./store/app";
import { useTerminalTargets } from "./store/terminalTargets";
import { knownTabTitles, useTerminalTitles } from "./store/terminalTitles";
import { updateTodo, useTodos, type TodoChange } from "./store/todos";
import { sessionKey } from "./todoSession";
import { tabHoldingTodo } from "./todoTab";
import { readTodoTabRef, todoTabClosed, type Todo } from "./todos";

// A run whose agent never got a tab (the project couldn't open it) goes back
// to To do after this long, and one whose tab was never seen open, as when its
// chat is coming back in a new one, counts as stopped.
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
  // Whether that tab was seen open in this run.
  sawOpen: boolean;
}

// What a running to-do should become: Needs your review once its agent finished
// its turn, hit a problem or lost its tab, To do when it never started.
export function runVerdict(todo: Todo, seen: RunSighting | null, now: number): TodoChange | null {
  if (todo.status !== "running") return null;
  if (!seen) return now - todo.runAt > NO_TAB_MS ? { status: "todo" } : null;
  const { state, tabOpen, sawWork, sawOpen } = seen;
  if (state === "error") return { status: "review", ended: "error" };
  if (state === "done" || (state === "idle" && sawWork)) return { status: "review", ended: "finished" };
  if (state === null && tabOpen === false && now - todo.runAt > (sawOpen ? CLOSED_GRACE_MS : NO_TAB_MS))
    return { status: "review", ended: "stopped" };
  return null;
}

function sighting(todo: Todo, worked: Set<string>, opened: Set<string>, now: number): RunSighting | null {
  const ref = readTodoTabRef(todo.tab);
  if (!ref) return null;
  const project = useAppStore.getState().projects.find((p) => p.name === ref.project);
  const titles = knownTabTitles(ref.project);
  const row = project ? projectAgentRows(project, now, titles ?? {}).find((r) => r.terminalId === ref.tab) : undefined;
  const state = row ? runState(row, todo.runAt, now, worked.has(todo.id)) : null;
  if (state === "working" || state === "needs-you") worked.add(todo.id);
  const tabOpen = titles ? ref.tab in titles : null;
  if (tabOpen) opened.add(todo.id);
  return { state, tabOpen, sawWork: worked.has(todo.id), sawOpen: opened.has(todo.id) };
}

// The chat in a running to-do's tab, once the to-do doesn't name it yet.
function newSession(todo: Todo): string | null {
  const ref = readTodoTabRef(todo.tab);
  const chat = ref && useTerminalTargets.getState().byProject[ref.project]?.find((t) => t.id === ref.tab)?.chat;
  const session = chat ? sessionKey(chat) : "";
  return session && session !== todo.session ? session : null;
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
  const opened = new Set<string>();
  const asked = new Set<string>();
  const naming = new Set<string>();
  // When each stranded to-do was first seen so, and those being placed anew.
  const stranded = new Map<string, number>();
  const placing = new Set<string>();
  let inputs: unknown[] = [];
  const check = (force = false) => {
    const { items } = useTodos.getState();
    place(items);
    const running = items.filter((t) => t.status === "running");
    const live = new Set(running.map((t) => t.id));
    for (const set of [worked, opened, asked]) for (const id of set) if (!live.has(id)) set.delete(id);
    if (running.length === 0) return;
    const { projects } = useAppStore.getState();
    const titles = useTerminalTitles.getState().byProject;
    const targets = useTerminalTargets.getState().byProject;
    const seen = [items, projects, titles, targets];
    if (!force && seen.every((input, i) => input === inputs[i])) return;
    inputs = seen;
    const now = Date.now();
    for (const todo of running) {
      const verdict = runVerdict(todo, sighting(todo, worked, opened, now), now);
      const session = newSession(todo);
      if (verdict && !asked.has(todo.id)) {
        asked.add(todo.id);
        const change = session && verdict.status === "review" ? { ...verdict, session } : verdict;
        void updateTodo(todo.id, change).catch(() => asked.delete(todo.id));
      } else if (session && !asked.has(todo.id) && !naming.has(todo.id)) {
        naming.add(todo.id);
        void updateTodo(todo.id, { session })
          .catch(() => undefined)
          .finally(() => naming.delete(todo.id));
      }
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
