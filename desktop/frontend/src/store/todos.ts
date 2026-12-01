import { create } from "zustand";
import { TodoAdd, TodoRemove, TodoUpdate, TodosList } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import type { Todo } from "../todos";
import { useAppStore } from "./app";

// The to-do list as the backend keeps it (todos.rs), mirrored in every window.

interface Snapshot {
  rev: number;
  items: Todo[];
}

export type TodoChange = Partial<Pick<Todo, "project" | "text" | "status" | "agent" | "tab">>;

interface TodosState {
  items: Todo[];
  rev: number;
  // The to-do the To-dos page has open beside the list.
  selected: string | null;
}

export const useTodos = create<TodosState>(() => ({ items: [], rev: -1, selected: null }));

// Snapshots can arrive out of order (the first fetch racing a change event);
// one older than the list already held is dropped.
function applySnapshot(snap: Snapshot | null | undefined) {
  if (!snap || !Array.isArray(snap.items)) return;
  useTodos.setState((s) => (snap.rev <= s.rev ? s : { items: snap.items, rev: snap.rev }));
}

// A change's own answer, shown at once rather than when its event lands.
function applyItem(todo: Todo) {
  useTodos.setState((s) => {
    const at = s.items.findIndex((t) => t.id === todo.id);
    const items = at < 0 ? [...s.items, todo] : s.items.map((t, i) => (i === at ? todo : t));
    return { items };
  });
}

let started = false;

export async function initTodos(): Promise<void> {
  if (started) return;
  started = true;
  EventsOn("todos-changed", (snap: Snapshot) => applySnapshot(snap));
  try {
    applySnapshot((await TodosList()) as Snapshot);
  } catch {
    /* an older backend without to-dos keeps the list empty */
  }
}

export async function addTodo(project: string, text: string): Promise<Todo> {
  const todo = (await TodoAdd(project, text)) as Todo;
  applyItem(todo);
  return todo;
}

export async function updateTodo(id: string, change: TodoChange): Promise<Todo> {
  const todo = (await TodoUpdate(id, change)) as Todo;
  applyItem(todo);
  return todo;
}

export async function removeTodo(id: string): Promise<void> {
  await TodoRemove(id);
  useTodos.setState((s) => ({
    items: s.items.filter((t) => t.id !== id),
    selected: s.selected === id ? null : s.selected,
  }));
}

export function selectTodo(id: string | null): void {
  useTodos.setState({ selected: id });
}

export function findTodo(id: string): Todo | undefined {
  return useTodos.getState().items.find((t) => t.id === id);
}

// Puts the To-dos page on screen, with `id` open beside the list.
export function openTodosView(id: string | null = null): void {
  selectTodo(id);
  useAppStore.getState().setView("todos");
}
