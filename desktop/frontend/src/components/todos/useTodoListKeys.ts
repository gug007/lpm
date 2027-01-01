import type { KeyboardEvent, RefObject } from "react";
import { isImeComposing } from "../../imeComposing";
import { toast } from "../../notifications/toast";
import { isMac } from "../../platform";
import { moveTodo } from "../../store/todos";
import { deleteTodo } from "../../todoDelete";
import { errorText, runTodoAsUsual, setTodoStatus } from "../../todoRun";
import { moveAnchor, type Todo } from "../../todos";
import { focusRow, refocusAfter, rowOf, rowsOf } from "./todoRows";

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

// The list from the keyboard: ↑↓ moves between to-dos, ⌥↑↓ moves one up or
// down To do, Space ticks it, Return opens it, ⌘↵ runs it, ⌫ deletes it, N
// starts a new one and / searches.
export function useTodoListKeys({ listRef, shown, waiting, agent, onOpen, onNew, onSearch, onClearPicks }: TodoListKeys) {
  return (e: KeyboardEvent<HTMLElement>) => {
    const list = listRef.current;
    const target = e.target as HTMLElement;
    if (!list || e.defaultPrevented || isImeComposing(e)) return;
    if (target.closest("input, textarea, [contenteditable='true'], [role='menu'], [role='dialog']")) return;
    const rows = rowsOf(list);
    const row = rowOf(target);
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
      if (todo.status === "todo" && todo.project) void runTodoAsUsual(todo, agent);
      return;
    }
    if (e.key === "Enter" && plain && !e.shiftKey && todo) {
      take();
      onOpen(todo);
      return;
    }
    if ((e.key === "Backspace" || e.key === "Delete") && plain && todo) {
      take();
      refocusAfter(list, deleteTodo(todo), "", index);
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
