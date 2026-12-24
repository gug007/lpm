import { toast } from "./notifications/toast";
import type { SendTargetRow } from "./sendTargets";
import { composerHoldsTodo, deliverPromptDraft } from "./store/composerDrafts";
import { useSendLater } from "./store/sendLater";
import { sendToTerminal, terminalTarget, useTerminalTargets } from "./store/terminalTargets";
import { useTerminalTitles } from "./store/terminalTitles";
import { findTodo, updateTodo } from "./store/todos";
import { todoEditable } from "./todoImages";
import { errorText, lastTodoAgent, markTodoRunning, runTodoInTab } from "./todoRun";
import { readTodoTabRef, todoTabClosed, todoTabRef, waitingTab, type Todo } from "./todos";

// A to-do sent to an agent tab that's already open. It either goes to the agent
// at once, or waits in that tab's prompt box to be read, changed and sent by
// hand. While it waits it stays in To do, with the tab noted on it; the prompt
// in the box remembers which to-do it is, so sending it marks the to-do running.

export type TodoTab = Pick<SendTargetRow, "projectName" | "terminalId" | "historyKey" | "label">;

const agentIn = (terminalId: string, fallback = "") => terminalTarget(terminalId)?.agent || fallback || lastTodoAgent();

export async function parkTodo(todo: Todo, tab: TodoTab): Promise<boolean> {
  try {
    await updateTodo(todo.id, { tab: todoTabRef(tab.projectName, tab.terminalId) });
  } catch (e) {
    toast.error(`Couldn't send the to-do to ${tab.label}: ${errorText(e)}`);
    return false;
  }
  const { text, images } = todoEditable(todo.text);
  const paths = Object.fromEntries(images.map((im) => [im.token, im.path]));
  deliverPromptDraft(tab.terminalId, tab.historyKey, text, paths, { todoId: todo.id });
  return true;
}

export function sendTodoNow(todo: Todo, tab: TodoTab): Promise<boolean> {
  return runTodoInTab(todo, tab.projectName, tab.terminalId, agentIn(tab.terminalId), (text) => {
    if (sendToTerminal(tab.projectName, tab.terminalId, text)) return true;
    toast.error(`${tab.label} isn't accepting input right now.`);
    return false;
  });
}

// Whether a prompt box's prompt still stands for its to-do: one run or ticked
// off elsewhere is no longer the prompt's to start.
export function todoStillWaits(id: string | undefined): id is string {
  return !!id && findTodo(id)?.status === "todo";
}

// Whether a to-do whose prompt comes back to a tab's box can be that prompt
// again: it still waits, and not in another open tab.
export function todoFreeFor(id: string | undefined, terminalId: string): id is string {
  if (!todoStillWaits(id)) return false;
  const at = findTodo(id)?.tab ?? "";
  return !at || readTodoTabRef(at)?.tab === terminalId || todoTabClosed(at, useTerminalTitles.getState().byProject);
}

// The prompt holding a to-do was sent from its tab's prompt box.
export function todoSentIn(id: string, project: string, terminalId: string, agent: string): void {
  if (todoStillWaits(id)) void markTodoRunning(id, project, terminalId, agentIn(terminalId, agent));
}

// The prompt holding a to-do left the box unsent: cleared, closed or detached.
export function todoLeftTab(id: string, terminalId: string): void {
  const todo = findTodo(id);
  if (todo && waitingTab(todo)?.tab === terminalId) void updateTodo(id, { tab: "" }).catch(() => undefined);
}

// The prompt holding a to-do was handed on to another tab, and the to-do with it.
export function todoWentTo(id: string, row: SendTargetRow, mode: "send" | "move"): void {
  if (!todoStillWaits(id)) return;
  if (row.launch) void updateTodo(id, { status: "running", agent: row.launch.agent, tab: "" }).catch(() => undefined);
  else if (mode === "move") void updateTodo(id, { tab: todoTabRef(row.projectName, row.terminalId) }).catch(() => undefined);
  else void markTodoRunning(id, row.projectName, row.terminalId, agentIn(row.terminalId));
}

// The open tab whose prompt box or queue holds a to-do, "" for none: a tab gets
// a new id when the app is restarted, and its prompts come back with it.
export function tabHoldingTodo(id: string): string {
  const queued = useSendLater.getState().items.find((item) => item.todoId === id)?.historyKey;
  for (const [project, tabs] of Object.entries(useTerminalTargets.getState().byProject)) {
    const tab = tabs.find((t) => t.historyKey === queued || composerHoldsTodo(t.id, t.historyKey, id));
    if (tab) return todoTabRef(project, tab.id);
  }
  return "";
}

// A prompt box showing a to-do the list places nowhere (it was ticked off and
// put back) says where it waits again.
export function todoWaitsHere(id: string, project: string, terminalId: string): void {
  const todo = findTodo(id);
  if (todo?.status !== "todo") return;
  const here = todoTabRef(project, terminalId);
  if (todo.tab === here || (todo.tab && !todoTabClosed(todo.tab, useTerminalTitles.getState().byProject))) return;
  void updateTodo(id, { tab: here }).catch(() => undefined);
}

export interface TodoTabRequest {
  id: string;
  project: string;
  tab: string;
  send?: boolean;
}

// A phone or `lpm todo run --tab` asks for it; the backend has checked the
// to-do waits and the tab runs an agent.
export async function runTodoTabRequest(req: TodoTabRequest): Promise<void> {
  const todo = findTodo(req.id);
  const target = terminalTarget(req.tab);
  if (!todo || !target) {
    toast.error("Couldn't send the to-do to that tab: it isn't open in this window.");
    return;
  }
  const tab: TodoTab = { projectName: req.project, terminalId: target.id, historyKey: target.historyKey, label: target.label };
  if (req.send) await sendTodoNow(todo, tab);
  else await parkTodo(todo, tab);
}
