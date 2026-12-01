import { useRef } from "react";
import { ListChecks } from "lucide-react";
import { useHoverPopup } from "../hooks/useHoverPopup";
import { plural } from "../projectArchive";
import { useAppStore } from "../store/app";
import { useTodosOpen } from "../store/todosOpen";
import type { Todo } from "../todos";
import { SidebarTodosCard } from "./SidebarTodosCard";

// Puts the project on screen with its To-dos tab up.
function openProjectTodos(project: string): void {
  useAppStore.getState().selectProject(project);
  useTodosOpen.getState().request(project);
}

// A project's open to-dos on its sidebar row: how many, listed on hover, and
// a click away from its To-dos tab.
export function SidebarRowTodos({ todos, label }: { todos: Todo[]; label: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const popup = useHoverPopup(ref);
  const project = todos[0]?.project ?? "";
  const count = plural(todos.length, "to-do");
  return (
    <>
      <button
        ref={ref}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          popup.hide();
          openProjectTodos(project);
        }}
        onPointerDown={(e) => e.stopPropagation()}
        {...popup.trigger}
        aria-label={`${count} in ${label}`}
        aria-haspopup="dialog"
        aria-expanded={popup.open}
        className="inline-flex shrink-0 items-center gap-0.5 rounded px-0.5 tabular-nums text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
      >
        <ListChecks size={10} aria-hidden />
        {todos.length}
      </button>
      {popup.open && (
        <SidebarTodosCard
          anchorRef={ref}
          projectLabel={label}
          todos={todos}
          onOpenTab={() => openProjectTodos(project)}
          onPointerEnter={popup.panel.onPointerEnter}
          onPointerLeave={popup.panel.onPointerLeave}
          onClose={popup.hide}
        />
      )}
    </>
  );
}
