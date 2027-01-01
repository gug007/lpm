// To-dos: work written down (or said to Talk) to hand an agent later. The
// backend keeps the list (todos.rs); these are the rules the views share.

import { heldTodo } from "./todoDay";

export type TodoStatus = "todo" | "running" | "review" | "done";

// How a run ended: "stopped" when its tab was closed before the agent was done,
// "error" when the agent hit a problem.
export type TodoEnd = "finished" | "stopped" | "error";

export interface Todo {
  id: string;
  // "" while it waits in the Inbox.
  project: string;
  // The whole prompt; its first line is the title.
  text: string;
  status: TodoStatus;
  agent: string;
  // The tab its agent ran in, or whose prompt box it waits in to be sent.
  tab: string;
  // The chat its agent ran in, "claude/<session id>"; "" while lpm doesn't know.
  session: string;
  ended: TodoEnd;
  createdAt: number;
  updatedAt: number;
  // When its agent's last turn on it began.
  runAt: number;
  // The whole run, with the turns that asked for changes: 0 for one that hasn't run.
  beganAt: number;
  endedAt: number;
  workedMs: number;
  doneAt: number;
  // Its place in To do, lowest first (todos_model.rs).
  rank: number;
  // The day it waits for, "YYYY-MM-DD", or "" for any day.
  nextOn: string;
  // The day it moved to the top of To do, its own having come.
  cameUp: string;
}

export type TodoScope = { kind: "all" } | { kind: "inbox" } | { kind: "project"; name: string };

export const ALL_TODOS: TodoScope = { kind: "all" };

export const INBOX = "Inbox";

export { todoTitle } from "./todoImages";

// A title and the rest put back together as the to-do's text.
export function todoText(title: string, detail: string): string {
  const t = title.trim();
  const d = detail.trim();
  if (!t) return d;
  return d && d !== t ? `${t}\n${d}` : t;
}

function isOpen(todo: Todo): boolean {
  return todo.status !== "done";
}

function inScope(todo: Todo, scope: TodoScope): boolean {
  if (scope.kind === "all") return true;
  if (scope.kind === "inbox") return todo.project === "";
  return todo.project === scope.name;
}

// How many to-dos at the top of To do are up next (todos_model.rs).
export const UP_NEXT = 3;

export type TodoSectionKey = "answer" | "review" | "running" | "next" | "later";

export interface TodoSection {
  key: TodoSectionKey;
  label: string;
  items: Todo[];
}

// To do's order: by place, newest first among a list saved before places.
export const byPlace = (a: Todo, b: Todo) => a.rank - b.rank || b.createdAt - a.createdAt;
const latestChange = (a: Todo, b: Todo) => b.updatedAt - a.updatedAt;

// The to-dos waiting to be done in `scope`, in the order they're to be done.
export function waitingTodos(todos: Todo[], scope: TodoScope): Todo[] {
  return todos.filter((t) => t.status === "todo" && inScope(t, scope)).sort(byPlace);
}

// The waiting ones with a place of their own: those waiting for a day come after
// them, by that day.
export function placedTodos(todos: Todo[], scope: TodoScope): Todo[] {
  return waitingTodos(todos, scope).filter((t) => !heldTodo(t));
}

const NONE_ASKING: ReadonlySet<string> = new Set();

// What needs you first (its agent stopped to ask, `asking`, before one that
// finished), then what's running, then the next few to do and the rest for later;
// empty sections left out.
export function todoSections(todos: Todo[], scope: TodoScope, asking = NONE_ASKING): TodoSection[] {
  const shown = todos.filter((t) => inScope(t, scope));
  const of = (status: TodoStatus) => shown.filter((t) => t.status === status).sort(latestChange);
  const running = of("running");
  const next = placedTodos(todos, scope).slice(0, UP_NEXT);
  const sections: TodoSection[] = [
    { key: "answer", label: "Needs your answer", items: running.filter((t) => asking.has(t.id)) },
    { key: "review", label: "Needs your review", items: of("review") },
    { key: "running", label: "Running", items: running.filter((t) => !asking.has(t.id)) },
    { key: "next", label: "Up next", items: next },
    { key: "later", label: "Later", items: waitingTodos(todos, scope).filter((t) => !next.includes(t)) },
  ];
  return sections.filter((s) => s.items.length > 0);
}

// Where `id` lands when it moves to `index` among `ordered` (a scope's To do):
// just before the to-do it lands on, or just after the last one.
export function moveAnchor(ordered: Todo[], id: string, index: number): { before?: string; after?: string } | null {
  const rest = ordered.filter((t) => t.id !== id);
  if (rest.length === ordered.length || index < 0) return null;
  const at = Math.min(index, rest.length);
  if (ordered.findIndex((t) => t.id === id) === at) return null;
  return at < rest.length ? { before: rest[at].id } : { after: rest[rest.length - 1]?.id };
}

const WEEK = 7 * 24 * 60 * 60 * 1000;

export const doneThisWeek = (todo: Todo, now = Date.now()) => now - todo.doneAt < WEEK;

// Every done one the backend still has (todos_model.rs keeps them 30 days), most
// recent first: the last week's, and those from before it.
export function doneTodos(todos: Todo[], scope: TodoScope, now = Date.now()): { week: Todo[]; earlier: Todo[] } {
  const done = todos.filter((t) => t.status === "done" && inScope(t, scope)).sort((a, b) => b.doneAt - a.doneAt);
  const from = done.findIndex((t) => !doneThisWeek(t, now));
  return from < 0 ? { week: done, earlier: [] } : { week: done.slice(0, from), earlier: done.slice(from) };
}

export function openCount(todos: Todo[], scope: TodoScope = ALL_TODOS): number {
  return todos.filter((t) => isOpen(t) && inScope(t, scope)).length;
}

// The projects with open to-dos, in the order `projectOrder` lists them, and
// any it doesn't (a project since removed) after.
export function todoProjects(todos: Todo[], projectOrder: string[]): string[] {
  const named = new Set(todos.filter((t) => isOpen(t) && t.project !== "").map((t) => t.project));
  const known = projectOrder.filter((p) => named.has(p));
  return [...known, ...[...named].filter((p) => !projectOrder.includes(p)).sort()];
}

// Where a to-do's agent runs: the project it opened in (a copy's, for a run in a
// duplicate) and its tab, kept by the backend as one string.
export function todoTabRef(project: string, tabId: string): string {
  return `${project}|${tabId}`;
}

export function readTodoTabRef(ref: string): { project: string; tab: string } | null {
  const at = ref.lastIndexOf("|");
  if (at <= 0 || at === ref.length - 1) return null;
  return { project: ref.slice(0, at), tab: ref.slice(at + 1) };
}

export function todoHasTab(todo: Todo): boolean {
  return readTodoTabRef(todo.tab) !== null;
}

// The tab a waiting to-do sits in, unsent.
export function waitingTab(todo: Todo): { project: string; tab: string } | null {
  return todo.status === "todo" ? readTodoTabRef(todo.tab) : null;
}

// Whether the tab `ref` names is known to be closed: its project is open in this
// window (`openTabs`, useTerminalTitles' byProject) and doesn't list it.
export function todoTabClosed(ref: string, openTabs: Record<string, Record<string, string>>): boolean {
  const at = readTodoTabRef(ref);
  const tabs = at && openTabs[at.project];
  return !!tabs && !(at.tab in tabs);
}
