import { useMemo } from "react";
import { projectAgentRows } from "../sidebarAgents";
import { useAppStore } from "../store/app";
import { readTodoTabRef, type Todo } from "../todos";

/** Whether a running to-do's agent stopped to ask something. */
export function useTodoNeedsYou(todo: Todo): boolean {
  const at = todo.status === "running" ? readTodoTabRef(todo.tab) : null;
  const project = useAppStore((s) => (at ? s.projects.find((p) => p.name === at.project) : undefined));
  const tab = at?.tab;
  return useMemo(
    () => !!project && projectAgentRows(project, Date.now()).some((row) => row.terminalId === tab && row.state === "needs-you"),
    [project, tab],
  );
}
