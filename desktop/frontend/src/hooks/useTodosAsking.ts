import { useMemo } from "react";
import { agentStateOf } from "../agentStatus";
import { useAppStore } from "../store/app";
import { readTodoTabRef, type Todo } from "../todos";
import type { ProjectInfo } from "../types";

function asks(todo: Todo, projects: readonly ProjectInfo[]): boolean {
  const at = todo.status === "running" ? readTodoTabRef(todo.tab) : null;
  if (!at) return false;
  const entries = projects.find((p) => p.name === at.project)?.statusEntries;
  return !!entries?.some((e) => e.paneID === at.tab && agentStateOf(e.value) === "needs-you");
}

/** The ids of the running to-dos whose agent stopped to ask something. */
export function useTodosAsking(todos: Todo[]): ReadonlySet<string> {
  const running = useMemo(() => todos.filter((t) => t.status === "running"), [todos]);
  const ids = useAppStore((s) =>
    running
      .filter((t) => asks(t, s.projects))
      .map((t) => t.id)
      .join("\n"),
  );
  return useMemo(() => new Set(ids ? ids.split("\n") : []), [ids]);
}

/** Whether a running to-do's agent stopped to ask something. */
export function useTodoNeedsYou(todo: Todo): boolean {
  return useAppStore((s) => asks(todo, s.projects));
}
