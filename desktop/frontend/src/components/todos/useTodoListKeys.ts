import type { KeyboardEvent, RefObject } from "react";
import { isImeComposing } from "../../imeComposing";
import { toast } from "../../notifications/toast";
import { isMac } from "../../platform";
import { addTodo, moveTodo, removeTodo } from "../../store/todos";
import { errorText, runTodo, setTodoStatus } from "../../todoRun";
import { moveAnchor, todoTitle, type Todo } from "../../todos";

interface TodoListKeys {
  listRef: RefObject<HTMLElement | null>;
  // Every row the list shows, top to bottom.
  shown: Todo[];
  // The waiting ones that can be moved, in the order they're to be done.
  waiting: Todo[];
  agent: string;
  onOpen: (todo: Todo) => void;
  onNew?: () => void;
  onSearch?: () => void;
  // Lets go of the to-dos picked together; false when none were.
  onClearPicks: () => boolean;
}

const rowsOf = (list: HTMLElement) => [...list.querySelectorAll<HTMLElement>("[data-todo-id]")];
const focusRow = (row: HTMLElement | undefined) => row?.querySelector<HTMLElement>("[data-todo-focus]")?.focus();

// A key that changes the list can take the focused row out of it: once the
// change lands, focus goes back to that row, or the one now in its place —
// unless it has moved on elsewhere meanwhile.
function refocusAfter(list: HTMLElement, done: Promise<unknown>, id: string, index: number): void {
  void done.finally(() =>
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active && active !== document.body && !list.contains(active)) return;
      const rows = rowsOf(list);
      focusRow(rows.find((r) => r.dataset.todoId === id) ?? rows[Math.min(index, rows.length - 1)]);
    }),
  );
}

// Deletes a to-do, with Undo putting it back where it was.
async function deleteTodo(todo: Todo, waiting: Todo[]): Promise<void> {
  const at = waiting.findIndex((t) => t.id === todo.id);
  const next = at >= 0 ? waiting[at + 1] : undefined;
  const prev = at > 0 ? waiting[at - 1] : undefined;
  try {
    await removeTodo(todo.id);
  } catch (e) {
    toast.error(`Couldn't delete the to-do: ${errorText(e)}`);
    return;
  }
  const restore = async () => {
    const back = await addTodo(todo.project, todo.text, todo.nextOn);
    if (todo.status !== "todo") return;
    const anchor = next ? { before: next.id } : prev ? { after: prev.id } : null;
    if (anchor) await moveTodo(back.id, anchor).catch(() => undefined);
  };
  toast(`Deleted “${todoTitle(todo.text)}”`, {
    action: { label: "Undo", onClick: () => void restore().catch((e) => toast.error(`Couldn't put it back: ${errorText(e)}`)) },
  });
}

// The list from the keyboard: ↑↓ moves between to-dos, ⌥↑↓ moves one up or
// down To do, Space ticks it, Return opens it, ⌘↵ runs it, ⌫ deletes it, N
// starts a new one and / searches.
export function useTodoListKeys({ listRef, shown, waiting, agent, onOpen, onNew, onSearch, onClearPicks }: TodoListKeys) {
  return (e: KeyboardEvent<HTMLElement>) => {
    const list = listRef.current;
    const target = e.target as HTMLElement;
    if (!list || e.defaultPrevented || isImeComposing(e)) return;
    if (target.closest("input, textarea, [contenteditable='true'], [role='menu']")) return;
    const rows = rowsOf(list);
    const row = target.closest<HTMLElement>("[data-todo-id]");
    const index = row ? rows.indexOf(row) : -1;
    const todo = row ? shown.find((t) => t.id === row.dataset.todoId) : undefined;
    const mod = isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
    const plain = !e.metaKey && !e.ctrlKey && !e.altKey;
    const take = () => {
      e.preventDefault();
      e.stopPropagation();
    };

    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && plain && !e.shiftKey) {
      take();
      const step = e.key === "ArrowDown" ? 1 : -1;
      focusRow(rows[index < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, index + step))]);
      return;
    }
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && e.altKey && !e.metaKey && !e.ctrlKey) {
      if (todo?.status !== "todo") return;
      take();
      const at = waiting.findIndex((t) => t.id === todo.id);
      const anchor = moveAnchor(waiting, todo.id, at + (e.key === "ArrowDown" ? 1 : -1));
      if (!anchor) return;
      const moved = moveTodo(todo.id, anchor).catch((err) => toast.error(`Couldn't move the to-do: ${errorText(err)}`));
      refocusAfter(list, moved, todo.id, index);
      return;
    }
    if (e.key === " " && plain && todo) {
      take();
      refocusAfter(list, setTodoStatus(todo, todo.status === "done" ? "todo" : "done"), "", index);
      return;
    }
    if (e.key === "Enter" && mod && todo) {
      take();
      if (todo.status === "todo" && todo.project) void runTodo(todo, agent);
      return;
    }
    if (e.key === "Enter" && plain && !e.shiftKey && todo) {
      take();
      onOpen(todo);
      return;
    }
    if ((e.key === "Backspace" || e.key === "Delete") && plain && todo) {
      take();
      refocusAfter(list, deleteTodo(todo, waiting), "", index);
      return;
    }
    if (e.key.toLowerCase() === "n" && plain && !e.shiftKey && onNew) {
      take();
      onNew();
      return;
    }
    if (e.key === "/" && plain && onSearch) {
      take();
      onSearch();
      return;
    }
    if (e.key === "Escape" && onClearPicks()) take();
  };
}
