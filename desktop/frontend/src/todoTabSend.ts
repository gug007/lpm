import { heldFromTab } from "./conversation/heldFromAgent";
import { toast } from "./notifications/toast";
import { sendToTerminal, terminalTarget } from "./store/terminalTargets";
import { findTodo } from "./store/todos";
import { runTodoInTab } from "./todoRun";
import { agentIn, parkTodo, type TodoTab } from "./todoTab";
import type { Todo } from "./todos";

export function sendTodoNow(todo: Todo, tab: TodoTab): Promise<boolean> {
  if (heldFromTab(tab.projectName, tab.terminalId)) return Promise.resolve(false);
  return runTodoInTab(todo, tab.projectName, tab.terminalId, agentIn(tab.terminalId), (text) => {
    if (sendToTerminal(tab.projectName, tab.terminalId, text)) return true;
    toast.error(`${tab.label} isn't accepting input right now.`);
    return false;
  });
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
