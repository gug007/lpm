// To-dos: work written down (or said to Talk) to hand an agent later. The
// backend keeps the list (todos.rs); these are the rules the views share.

export type TodoStatus = "todo" | "running" | "review" | "done";

export interface Todo {
  id: string;
  // "" while it waits in the Inbox.
  project: string;
  // The whole prompt; its first line is the title.
  text: string;
  status: TodoStatus;
  agent: string;
  // The tab its agent runs in, while it runs.
  tab: string;
  createdAt: number;
  updatedAt: number;
  runAt: number;
  doneAt: number;
}

export type TodoScope = { kind: "all" } | { kind: "inbox" } | { kind: "project"; name: string };

export const ALL_TODOS: TodoScope = { kind: "all" };

export const INBOX = "Inbox";

export function todoTitle(text: string): string {
  return text.split("\n", 1)[0].trim();
}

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

interface TodoSection {
  status: Exclude<TodoStatus, "done">;
  label: string;
  items: Todo[];
}

const SECTIONS: { status: TodoSection["status"]; label: string }[] = [
  { status: "review", label: "Needs your review" },
  { status: "running", label: "Running" },
  { status: "todo", label: "To do" },
];

const newestFirst = (a: Todo, b: Todo) => b.createdAt - a.createdAt;
const latestChange = (a: Todo, b: Todo) => b.updatedAt - a.updatedAt;

// What needs you first, then what's running, then what's left; empty
// sections left out.
export function todoSections(todos: Todo[], scope: TodoScope): TodoSection[] {
  const shown = todos.filter((t) => inScope(t, scope));
  return SECTIONS.map(({ status, label }) => ({
    status,
    label,
    items: shown.filter((t) => t.status === status).sort(status === "todo" ? newestFirst : latestChange),
  })).filter((s) => s.items.length > 0);
}

// Done in the last week, most recent first.
export function recentlyDone(todos: Todo[], scope: TodoScope, now = Date.now()): Todo[] {
  const week = 7 * 24 * 60 * 60 * 1000;
  return todos
    .filter((t) => t.status === "done" && inScope(t, scope) && now - t.doneAt < week)
    .sort((a, b) => b.doneAt - a.doneAt);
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
