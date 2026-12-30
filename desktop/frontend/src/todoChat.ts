import { heldFromTab } from "./conversation/heldFromAgent";
import { errorText } from "./errorText";
import { toast } from "./notifications/toast";
import { useAppStore } from "./store/app";
import { sendToTerminal, terminalTarget, useTerminalTargets } from "./store/terminalTargets";
import { useTerminalTitles } from "./store/terminalTitles";
import { findTodo, updateTodo, type TodoChange } from "./store/todos";
import { todoSession, todoTabNow, type TodoSession } from "./todoSession";
import { readTodoTabRef, todoTabRef, todoTitle, type Todo } from "./todos";

// The open tab with its chat. Which tabs a project not open in this window has
// isn't known, so a chat that can be picked up again counts as closed there.
function tabNow(todo: Todo): { project: string; tab: string } | null {
  const project = readTodoTabRef(todo.tab)?.project ?? "";
  const openTabs = useTerminalTitles.getState().byProject[project];
  const tab = todoTabNow(todo, openTabs, useTerminalTargets.getState().byProject[project]);
  return tab && !openTabs && todoSession(todo) ? null : tab;
}

// Picks its chat up again in a new tab: on screen, or behind it with `prompt` as
// the next thing the agent is asked.
function bringBack(todo: Todo, project: string, session: TodoSession, prompt?: string): void {
  useAppStore.getState().triggerRemoteAction(project, null, undefined, undefined, {
    resume: { ...session, title: todoTitle(todo.text), todoId: todo.id, prompt },
    focus: prompt === undefined,
  });
}

// Puts its chat on screen: in the tab that holds it, else in a new one.
export function openTodoChat(todo: Todo): void {
  const ref = readTodoTabRef(todo.tab);
  const session = todoSession(todo);
  const tab = tabNow(todo);
  if (tab) useAppStore.getState().focusProjectTerminal(tab.project, tab.tab);
  else if (ref && session) bringBack(todo, ref.project, session);
}

// The tab its chat came back in, "" when none could open. `asked`: it came back
// to go on with the run.
export async function todoReopened(id: string, project: string, tab: string, asked: boolean): Promise<void> {
  const change: TodoChange | null = tab
    ? { tab: todoTabRef(project, tab) }
    : asked && findTodo(id)?.status === "running"
      ? { status: "review", ended: "stopped" }
      : null;
  if (change) await updateTodo(id, change).catch(() => undefined);
}

// Asks the agent that finished a to-do to change something, in the same chat.
// The to-do keeps its own words, and runs until that turn ends.
export async function askTodoAgain(todo: Todo, text: string): Promise<boolean> {
  const session = todoSession(todo);
  const ref = readTodoTabRef(todo.tab);
  const at = tabNow(todo);
  // Its agent quit and left the tab a shell.
  const tab = at && session && terminalTarget(at.tab)?.ended ? null : at;
  if (tab) {
    if (heldFromTab(tab.project, tab.tab)) return false;
    if (!sendToTerminal(tab.project, tab.tab, text)) {
      toast.error(`${terminalTarget(tab.tab)?.label ?? "Its tab"} isn't accepting input right now.`);
      return false;
    }
  } else if (!ref || !session) return false;
  try {
    const change: TodoChange = { status: "running", goesOn: true };
    if (tab) change.tab = todoTabRef(tab.project, tab.tab);
    await updateTodo(todo.id, change);
  } catch (e) {
    toast.error(`Couldn't mark the to-do as running: ${errorText(e)}`);
    return !!tab;
  }
  if (!tab && ref && session) bringBack(todo, ref.project, session, text);
  return true;
}
