import { useRef } from "react";
import { ListChecks } from "lucide-react";
import { useHoverPopup } from "../hooks/useHoverPopup";
import { plural } from "../projectArchive";
import { useAppStore } from "../store/app";
import { useTodosOpen } from "../store/todosOpen";
import type { Todo } from "../todos";
import { SidebarRowCountButton } from "./SidebarRowCountButton";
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
  return (
    <>
      <SidebarRowCountButton
        ref={ref}
        popup={popup}
        Icon={ListChecks}
        iconSize={10}
        count={todos.length}
        ariaLabel={`${plural(todos.length, "to-do")} in ${label}`}
        onClick={() => {
          popup.hide();
          openProjectTodos(project);
        }}
      />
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
