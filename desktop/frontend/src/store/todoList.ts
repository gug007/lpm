import { create } from "zustand";
import type { Todo } from "../todos";

// The to-do list as the backend keeps it (todos.rs), on its own so a view can
// read it without loading what fetches and changes it (store/todos.ts).

interface TodosState {
  items: Todo[];
  rev: number;
  // The to-do the To-dos page has open beside the list.
  selected: string | null;
}

export const useTodos = create<TodosState>(() => ({ items: [], rev: -1, selected: null }));
