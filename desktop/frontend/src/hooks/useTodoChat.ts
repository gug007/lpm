import { useAppStore } from "../store/app";
import { useTerminalTargets } from "../store/terminalTargets";
import { useTerminalTitles } from "../store/terminalTitles";
import { todoSession, todoTabNow } from "../todoSession";
import { readTodoTabRef, type Todo } from "../todos";

// The chat a to-do's agent worked in: "open" in a tab, or "closed" when it can be
// picked up again in a new one. Null when neither.
export function useTodoChat(todo: Todo): "open" | "closed" | null {
  const project = readTodoTabRef(todo.tab)?.project ?? "";
  const there = useAppStore((s) => s.projects.some((p) => p.name === project));
  const openTabs = useTerminalTitles((s) => s.byProject[project]);
  const targets = useTerminalTargets((s) => s.byProject[project]);
  if (!there) return null;
  if (todoTabNow(todo, openTabs, targets)) return "open";
  return todoSession(todo) ? "closed" : null;
}
